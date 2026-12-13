from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError
from django.conf import settings
from pymongo.errors import DuplicateKeyError
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.throttling import SimpleRateThrottle

from apps.audit.service import audit
from apps.authentication import tokens
from apps.authentication.serializers import ChangePasswordSerializer, LoginSerializer, RegisterSerializer
from apps.businesses.service import create_business
from config.mongo import get_db
from utils.db import now, serialize, transaction
from utils.responses import ApiError, ok

hasher = PasswordHasher()
# Pre-computed hash so unknown numbers take as long as wrong passwords.
_DUMMY_HASH = hasher.hash("timing-equaliser-123")


class AuthThrottle(SimpleRateThrottle):
    scope = "auth"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def public(view):
    view = authentication_classes([])(view)
    view = permission_classes([AllowAny])(view)
    view = throttle_classes([] if settings.TESTING else [AuthThrottle])(view)
    return view


def _require_ajax_header(request):
    # Cookie-authenticated endpoints need a header a cross-site form can't send (CSRF guard).
    if request.headers.get("X-Requested-With") != "XMLHttpRequest":
        raise ApiError("Missing request header.", "csrf_failed", 403)


def _user_payload(user: dict) -> dict:
    business = get_db().businesses.find_one({"_id": user["business_id"]})
    return {
        "user": {"id": str(user["_id"]), "name": user["name"], "mobile_number": user["mobile_number"]},
        "business": serialize(business) if business else None,
    }


def _with_tokens(user: dict, status: int = 200, refresh_raw: str | None = None):
    data = _user_payload(user)
    data["access_token"] = tokens.issue_access(user)
    data["expires_in"] = settings.JWT_ACCESS_MINUTES * 60
    response = ok(data, status=status)
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        refresh_raw or tokens.issue_refresh(user["_id"]),
        max_age=int(timedelta(days=settings.JWT_REFRESH_DAYS).total_seconds()),
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/api/v1/auth/",
    )
    return response


def _clear_refresh_cookie(response):
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/api/v1/auth/",
                           samesite=settings.COOKIE_SAMESITE)
    return response


def _as_actor(request, user_id, business_id):
    request.user = type("Actor", (), {"id": user_id, "business_id": business_id})()


@api_view(["POST"])
@public
def register(request):
    s = RegisterSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    db = get_db()
    if db.users.find_one({"mobile_number": d["mobile_number"]}):
        raise ApiError("This mobile number is already registered. Please log in.", "mobile_taken", 409,
                       {"mobile_number": ["Already registered."]})
    ts = now()
    try:
        with transaction() as session:
            user_id = db.users.insert_one(
                {"name": d["name"], "mobile_number": d["mobile_number"],
                 "password_hash": hasher.hash(d["password"]), "business_id": None,
                 "is_active": True, "token_version": 0, "created_at": ts, "updated_at": ts},
                session=session,
            ).inserted_id
            business_id = create_business(user_id, d["business_name"], d["name"], d["mobile_number"],
                                          session=session)
            db.users.update_one({"_id": user_id}, {"$set": {"business_id": business_id}}, session=session)
    except DuplicateKeyError:
        raise ApiError("This mobile number is already registered. Please log in.", "mobile_taken", 409)
    _as_actor(request, user_id, business_id)
    audit(request, "auth.register", "user", user_id)
    return _with_tokens(db.users.find_one({"_id": user_id}), status=201)


@api_view(["POST"])
@public
def login(request):
    s = LoginSerializer(data=request.data)
    if not s.is_valid():
        raise ApiError("Incorrect mobile number or password.", "invalid_credentials", 401)
    user = get_db().users.find_one({"mobile_number": s.validated_data["mobile_number"], "is_active": True})
    password = s.validated_data["password"]
    try:
        hasher.verify(user["password_hash"] if user else _DUMMY_HASH, password)
        if not user:
            raise VerifyMismatchError()
    except (VerifyMismatchError, VerificationError):
        raise ApiError("Incorrect mobile number or password.", "invalid_credentials", 401)
    if hasher.check_needs_rehash(user["password_hash"]):
        get_db().users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hasher.hash(password)}})
    _as_actor(request, user["_id"], user["business_id"])
    audit(request, "auth.login", "user", user["_id"])
    return _with_tokens(user)


@api_view(["POST"])
@public
def refresh(request):
    _require_ajax_header(request)
    rotated = tokens.rotate_refresh(request.COOKIES.get(settings.REFRESH_COOKIE_NAME, ""))
    user = get_db().users.find_one({"_id": rotated[0], "is_active": True}) if rotated else None
    if not user:
        response = ok(None)
        response.status_code = 401
        response.data = {"success": False, "error": {"code": "session_expired",
                                                     "message": "Session expired. Please log in again."}}
        return _clear_refresh_cookie(response)
    return _with_tokens(user, refresh_raw=rotated[1])


@api_view(["POST"])
@public
def logout(request):
    _require_ajax_header(request)
    tokens.revoke_refresh(request.COOKIES.get(settings.REFRESH_COOKIE_NAME, ""))
    return _clear_refresh_cookie(ok({"logged_out": True}))


@api_view(["GET"])
def me(request):
    return ok(_user_payload(get_db().users.find_one({"_id": request.user.id})))


@api_view(["POST"])
@throttle_classes([] if settings.TESTING else [AuthThrottle])
def change_password(request):
    s = ChangePasswordSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    db = get_db()
    user = db.users.find_one({"_id": request.user.id})
    try:
        hasher.verify(user["password_hash"], s.validated_data["current_password"])
    except (VerifyMismatchError, VerificationError):
        raise ApiError("Current password is incorrect.", "invalid_password", 400,
                       {"current_password": ["Incorrect password."]})
    db.users.update_one({"_id": user["_id"]},
                        {"$set": {"password_hash": hasher.hash(s.validated_data["new_password"]),
                                  "updated_at": now()},
                         "$inc": {"token_version": 1}})
    tokens.revoke_all_for_user(user["_id"])
    audit(request, "auth.change_password", "user", user["_id"])
    # Keep this device signed in with fresh tokens.
    return _with_tokens(db.users.find_one({"_id": user["_id"]}))
