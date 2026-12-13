"""Standard response envelope and error handling."""
import logging

from rest_framework import status as http
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler

from utils.errors import ApiError  # noqa: F401  (re-export)

log = logging.getLogger(__name__)


def ok(data=None, status: int = http.HTTP_200_OK, meta: dict | None = None) -> Response:
    body = {"success": True, "data": data}
    if meta is not None:
        body["meta"] = meta
    return Response(body, status=status)


def exception_handler(exc, context):
    response = drf_handler(exc, context)
    if response is None:
        log.exception("Unhandled error", exc_info=exc)
        return Response(
            {"success": False, "error": {"code": "server_error", "message": "Something went wrong."}},
            status=500,
        )
    if isinstance(exc, ApiError):
        error = {"code": exc.code, "message": str(exc.detail), "details": exc.details}
    elif isinstance(exc, ValidationError):
        error = {"code": "validation_error", "message": "Please check the highlighted fields.",
                 "details": response.data}
    else:
        detail = response.data.get("detail") if isinstance(response.data, dict) else response.data
        error = {"code": getattr(exc, "default_code", "error"), "message": str(detail)}
    response.data = {"success": False, "error": error}
    return response
