"""Helpers shared by repositories."""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId

from config.mongo import get_client, supports_transactions
from utils.errors import ApiError

_txn_supported: bool | None = None


def now() -> datetime:
    return datetime.now(timezone.utc)


def oid(value, field: str = "id") -> ObjectId:
    """Parse an id coming from the client. Rejects anything that is not a
    plain 24-hex string, which also blocks operator injection like {"$ne": 1}."""
    if isinstance(value, ObjectId):
        return value
    if not isinstance(value, str):
        raise ApiError(f"Invalid {field}.", "invalid_id", 400)
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise ApiError(f"Invalid {field}.", "invalid_id", 400)


def serialize(doc):
    """Recursively convert ObjectId / datetime for JSON."""
    if isinstance(doc, list):
        return [serialize(d) for d in doc]
    if isinstance(doc, dict):
        out = {}
        for k, v in doc.items():
            key = "id" if k == "_id" else k
            out[key] = serialize(v)
        return out
    if isinstance(doc, ObjectId):
        return str(doc)
    if isinstance(doc, datetime):
        if doc.tzinfo is None:
            doc = doc.replace(tzinfo=timezone.utc)
        return doc.isoformat()
    return doc


@contextmanager
def transaction():
    """Yield a client session inside a multi-document transaction when the
    deployment supports it (Atlas does); otherwise yield None."""
    global _txn_supported
    if _txn_supported is None:
        _txn_supported = supports_transactions()
    if not _txn_supported:
        yield None
        return
    with get_client().start_session() as session:
        with session.start_transaction():
            yield session


def disable_transactions_for_tests() -> None:
    global _txn_supported
    _txn_supported = False
