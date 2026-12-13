from apps.customers.repository import ACTIVE
from config.mongo import get_db
from utils.phone import normalize_indian_mobile


def reminder_settings(bid) -> dict:
    return get_db().business_settings.find_one({"business_id": bid}) or {}


def eligible_query(bid, settings: dict) -> dict:
    min_paise = max(int(settings.get("min_outstanding_paise") or 1), 1)
    q = {"business_id": bid, "status": ACTIVE, "reminder_enabled": True, "balance_paise": {"$gte": min_paise}}
    excluded = settings.get("excluded_customer_ids") or []
    if excluded:
        q["_id"] = {"$nin": excluded}
    return q


def eligible_customers(bid, settings: dict | None = None, only_ids=None) -> list[dict]:
    settings = settings if settings is not None else reminder_settings(bid)
    q = eligible_query(bid, settings)
    if only_ids is not None:
        q["_id"] = {**q.get("_id", {}), "$in": list(only_ids)}
    docs = get_db().customers.find(q, {"business_id": 0, "name_lower": 0}).sort("balance_paise", -1)
    # Mobile numbers are validated on write, but re-check so a bad legacy row is never messaged.
    return [d for d in docs if normalize_indian_mobile(d.get("mobile_number", ""))]


def sent_today(bid) -> dict:
    """customer_id -> time the owner confirmed a reminder today (India date).
    Only MARKED_SENT_BY_OWNER counts; opened or skipped messages do not."""
    from utils.timez import ist_day_start, today_ist

    rows = get_db().message_logs.aggregate([
        {"$match": {"business_id": bid, "status": "MARKED_SENT_BY_OWNER",
                    "owner_confirmed_at": {"$gte": ist_day_start(today_ist())}}},
        {"$group": {"_id": "$customer_id", "at": {"$max": "$owner_confirmed_at"}}},
    ])
    return {r["_id"]: r["at"] for r in rows}


def today_status(bid, settings: dict | None = None) -> dict:
    customers = eligible_customers(bid, settings)
    sent = sent_today(bid)
    done = sum(1 for c in customers if c["_id"] in sent)
    return {"eligible": len(customers), "sent": done, "remaining": len(customers) - done}
