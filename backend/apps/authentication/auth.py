"""JWT authentication + owner permission for DRF, backed by MongoDB users."""
from __future__ import annotations

from dataclasses import dataclass

import jwt
from bson import ObjectId
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from apps.authentication import tokens
from config.mongo import get_db


@dataclass
class AuthUser:
    id: ObjectId
    business_id: ObjectId
    mobile_number: str
    name: str
    is_authenticated: bool = True

    @property
    def pk(self):
        return str(self.id)


class JWTAuthentication(BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        header = request.headers.get("Authorization", "")
        if not header.startswith(self.keyword + " "):
            return None
        raw = header[len(self.keyword) + 1 :].strip()
        try:
            payload = tokens.decode_access(raw)
        except jwt.ExpiredSignatureError:
            raise AuthenticationFailed("Session expired. Please log in again.", code="token_expired")
        except jwt.InvalidTokenError:
            raise AuthenticationFailed("Invalid token.", code="invalid_token")
        try:
            user_id = ObjectId(payload["sub"])
        except Exception:
            raise AuthenticationFailed("Invalid token.", code="invalid_token")
        user = get_db().users.find_one({"_id": user_id, "is_active": True})
        if not user or user.get("token_version", 0) != payload.get("ver", 0):
            raise AuthenticationFailed("Invalid token.", code="invalid_token")
        return (
            AuthUser(id=user["_id"], business_id=user["business_id"], mobile_number=user["mobile_number"],
                     name=user.get("name", "")),
            payload,
        )

    def authenticate_header(self, request):
        return self.keyword


class IsOwner(BasePermission):
    """Authenticated owner with a business. All views scope by request.user.business_id."""

    def has_permission(self, request, view):
        user = request.user
        return bool(user and getattr(user, "is_authenticated", False) and user.business_id)
