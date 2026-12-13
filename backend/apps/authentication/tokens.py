"""Access tokens (JWT, short-lived) and rotating refresh tokens (opaque, stored hashed)."""
from __future__ import annotations

import hashlib
import secrets
from datetime import timedelta

import jwt
from django.conf import settings

from config.mongo import get_db
from utils.db import now

ALGO = "HS256"


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def issue_access(user: dict) -> str:
    issued = now()
    payload = {
        "sub": str(user["_id"]),
        "bid": str(user["business_id"]),
        "ver": user.get("token_version", 0),
        "type": "access",
        "iat": issued,
        "exp": issued + timedelta(minutes=settings.JWT_ACCESS_MINUTES),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=ALGO)


def decode_access(token: str) -> dict:
    payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[ALGO])
    if payload.get("type") != "access":
        raise jwt.InvalidTokenError("wrong token type")
    return payload


def issue_refresh(user_id, family_id: str | None = None) -> str:
    """Refresh token format: '<jti>.<secret>'. Only a hash of the secret is stored."""
    jti = secrets.token_urlsafe(16)
    secret = secrets.token_urlsafe(32)
    get_db().refresh_tokens.insert_one(
        {
            "jti": jti,
            "user_id": user_id,
            "family_id": family_id or secrets.token_urlsafe(12),
            "token_hash": _hash(secret),
            "created_at": now(),
            "expires_at": now() + timedelta(days=settings.JWT_REFRESH_DAYS),
            "revoked_at": None,
        }
    )
    return f"{jti}.{secret}"


def rotate_refresh(raw: str):
    """Validate and rotate. Returns (user_id, new_raw) or None.
    Reuse of an already-rotated token revokes the whole family."""
    if not raw or "." not in raw:
        return None
    jti, secret = raw.split(".", 1)
    db = get_db()
    doc = db.refresh_tokens.find_one({"jti": jti})
    if not doc or not secrets.compare_digest(doc["token_hash"], _hash(secret)):
        return None
    expires = doc["expires_at"]
    if expires.tzinfo is None:
        from datetime import timezone

        expires = expires.replace(tzinfo=timezone.utc)
    if doc.get("revoked_at") is not None:
        db.refresh_tokens.update_many(
            {"family_id": doc["family_id"], "revoked_at": None}, {"$set": {"revoked_at": now()}}
        )
        return None
    if expires < now():
        return None
    claimed = db.refresh_tokens.update_one(
        {"_id": doc["_id"], "revoked_at": None}, {"$set": {"revoked_at": now()}}
    )
    if claimed.modified_count != 1:
        return None
    return doc["user_id"], issue_refresh(doc["user_id"], doc["family_id"])


def revoke_refresh(raw: str) -> None:
    if raw and "." in raw:
        get_db().refresh_tokens.update_one(
            {"jti": raw.split(".", 1)[0], "revoked_at": None}, {"$set": {"revoked_at": now()}}
        )


def revoke_all_for_user(user_id) -> None:
    get_db().refresh_tokens.update_many(
        {"user_id": user_id, "revoked_at": None}, {"$set": {"revoked_at": now()}}
    )


