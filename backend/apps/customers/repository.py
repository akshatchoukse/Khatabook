import re

from bson import ObjectId

from config.mongo import get_db
from utils.errors import ApiError

ACTIVE = "ACTIVE"
ARCHIVED = "ARCHIVED"

PUBLIC_FIELDS = {
    "business_id": 0,
    "name_lower": 0,
}


def get_customer(business_id: ObjectId, customer_id: ObjectId, session=None) -> dict:
    doc = get_db().customers.find_one({"_id": customer_id, "business_id": business_id}, session=session)
    if not doc:
        raise ApiError("Customer not found.", "not_found", 404)
    return doc


def public(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k not in PUBLIC_FIELDS}


def list_filter(business_id: ObjectId, params) -> dict:
    q: dict = {"business_id": business_id}
    status = params.get("status", ACTIVE)
    if status in (ACTIVE, ARCHIVED):
        q["status"] = status
    balance = params.get("balance")
    if balance == "to_get":
        q["balance_paise"] = {"$gt": 0}
    elif balance == "to_give":
        q["balance_paise"] = {"$lt": 0}
    elif balance == "settled":
        q["balance_paise"] = 0
    elif balance == "outstanding":
        q["balance_paise"] = {"$ne": 0}
    search = (params.get("search") or "").strip()[:50]
    if search:
        digits = re.sub(r"\D", "", search)
        ors: list = [{"name_lower": {"$regex": re.escape(search.lower())}}]
        if len(digits) >= 3:
            ors.append({"mobile_number": {"$regex": re.escape(digits[-10:])}})
        q["$or"] = ors
    return q


SORTS = {
    "balance_desc": [("balance_paise", -1), ("_id", -1)],
    "balance_asc": [("balance_paise", 1), ("_id", -1)],
    "name": [("name_lower", 1), ("_id", 1)],
    "recent": [("last_transaction_at", -1), ("updated_at", -1)],
    "newest": [("created_at", -1)],
}
