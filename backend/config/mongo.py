"""Single PyMongo access point. Every repository gets collections from here."""
from __future__ import annotations

import threading

from django.conf import settings
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

_lock = threading.Lock()
_client: MongoClient | None = None
_db: Database | None = None
_indexes_ready = False


def get_client() -> MongoClient:
    global _client
    if _client is None:
        with _lock:
            if _client is None:
                if not settings.MONGODB_URI:
                    raise RuntimeError("MONGODB_URI is not configured")
                _client = MongoClient(
                    settings.MONGODB_URI,
                    tz_aware=True,
                    serverSelectionTimeoutMS=10000,
                    appname="digital-khata",
                )
    return _client


def set_test_database(db: Database) -> None:
    """Used by the test-suite to inject an isolated database."""
    global _db, _indexes_ready
    _db = db
    _indexes_ready = False


def get_db() -> Database:
    global _db
    if _db is None:
        _db = get_client()[settings.MONGODB_DATABASE]
    ensure_indexes(_db)
    return _db


def supports_transactions() -> bool:
    try:
        hello = get_client().admin.command("hello")
        return bool(hello.get("setName") or hello.get("msg") == "isdbgrid")
    except Exception:
        return False


def ensure_indexes(db: Database) -> None:
    global _indexes_ready
    if _indexes_ready:
        return
    with _lock:
        if _indexes_ready:
            return
        db.users.create_index("mobile_number", unique=True)
        db.refresh_tokens.create_index("jti", unique=True)
        db.refresh_tokens.create_index("expires_at", expireAfterSeconds=0)
        db.businesses.create_index("owner_user_id")
        db.business_settings.create_index("business_id", unique=True)
        db.customers.create_index(
            [("business_id", ASCENDING), ("mobile_number", ASCENDING)],
            unique=True,
            partialFilterExpression={"status": "ACTIVE"},
            name="uniq_active_mobile",
        )
        db.customers.create_index(
            [("business_id", ASCENDING), ("status", ASCENDING), ("balance_paise", DESCENDING)]
        )
        db.customers.create_index([("business_id", ASCENDING), ("name_lower", ASCENDING)])
        db.transactions.create_index(
            [("business_id", ASCENDING), ("customer_id", ASCENDING), ("transaction_date", ASCENDING)]
        )
        db.transactions.create_index([("business_id", ASCENDING), ("type", ASCENDING)])
        db.transactions.create_index(
            [("business_id", ASCENDING), ("idempotency_key", ASCENDING)],
            unique=True,
            partialFilterExpression={"idempotency_key": {"$type": "string"}},
            name="uniq_idempotency",
        )
        db.message_templates.create_index(
            [("business_id", ASCENDING), ("name", ASCENDING)], unique=True
        )
        db.message_sessions.create_index([("business_id", ASCENDING), ("created_at", DESCENDING)])
        db.message_logs.create_index(
            [("business_id", ASCENDING), ("customer_id", ASCENDING), ("created_at", DESCENDING)]
        )
        db.message_logs.create_index([("business_id", ASCENDING), ("session_id", ASCENDING)])
        db.audit_logs.create_index([("business_id", ASCENDING), ("created_at", DESCENDING)])
        _indexes_ready = True
