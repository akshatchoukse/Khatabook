"""All balance-changing writes go through here: one multi-document transaction
inserts the ledger entry and $inc's the customer's cached totals together."""
from datetime import datetime, time

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from apps.customers.repository import ACTIVE
from config.mongo import get_db
from utils.db import now, transaction
from utils.errors import ApiError
from utils.timez import IST, today_ist


def _entry_datetime(d):
    """Today's entries keep the real time; back-dated ones sit at noon IST of that day."""
    if d is None or d == today_ist():
        return now()
    return datetime.combine(d, time(12, 0), tzinfo=IST)


def signed(doc: dict) -> int:
    return doc["amount_paise"] if doc["type"] == "CREDIT" else -doc["amount_paise"]


def _customer_inc(kind: str, amount: int, sign: int = 1) -> dict:
    """Increment set for a CREDIT/DEBIT of `amount`; sign=-1 undoes it."""
    a = amount * sign
    if kind == "CREDIT":
        return {"balance_paise": a, "total_credit_paise": a}
    return {"balance_paise": -a, "total_debit_paise": a}


def create_transaction(user, data: dict, idempotency_key: str | None) -> tuple[dict, bool]:
    """Returns (transaction, created)."""
    db = get_db()
    bid = user.business_id
    cid = ObjectId(data["customer_id"])
    if idempotency_key:
        existing = db.transactions.find_one({"business_id": bid, "idempotency_key": idempotency_key})
        if existing:
            return _replay(existing, cid, data)
    ts = now()
    doc = {
        "business_id": bid,
        "customer_id": cid,
        "type": data["type"],
        "amount_paise": data["amount_paise"],
        "description": data.get("description", ""),
        "transaction_date": _entry_datetime(data.get("transaction_date")),
        "payment_method": data.get("payment_method", "CASH"),
        "reference_number": data.get("reference_number", ""),
        "idempotency_key": idempotency_key,
        "is_reversal": False,
        "reverses_transaction_id": None,
        "reversed_by": None,
        "created_at": ts,
        "created_by": user.id,
    }
    set_fields = {"updated_at": ts}
    max_fields = {"last_transaction_at": doc["transaction_date"]}
    if doc["type"] == "DEBIT":
        max_fields["last_payment_at"] = doc["transaction_date"]
    try:
        with transaction() as session:
            res = db.customers.update_one(
                {"_id": cid, "business_id": bid, "status": ACTIVE},
                {"$inc": _customer_inc(doc["type"], doc["amount_paise"]), "$set": set_fields, "$max": max_fields},
                session=session,
            )
            if res.matched_count != 1:
                raise ApiError("Customer not found or archived.", "customer_unavailable", 404)
            doc["_id"] = db.transactions.insert_one(doc, session=session).inserted_id
    except DuplicateKeyError:
        # A concurrent request with the same key won the race; the transaction rolled back.
        existing = db.transactions.find_one({"business_id": bid, "idempotency_key": idempotency_key})
        if existing:
            return _replay(existing, cid, data)
        raise
    return doc, True


def _replay(existing: dict, cid, data) -> tuple[dict, bool]:
    if (existing["customer_id"] != cid or existing["type"] != data["type"]
            or existing["amount_paise"] != data["amount_paise"]):
        raise ApiError("This request key was already used for a different entry.", "idempotency_conflict", 409)
    return existing, False


def reverse_transaction(user, txn_id: ObjectId, reason: str) -> dict:
    db = get_db()
    bid = user.business_id
    original = db.transactions.find_one({"_id": txn_id, "business_id": bid})
    if not original:
        raise ApiError("Entry not found.", "not_found", 404)
    if original.get("is_reversal"):
        raise ApiError("A correction entry cannot be reversed.", "invalid_reversal", 400)
    if original.get("reversed_by"):
        raise ApiError("This entry has already been reversed.", "already_reversed", 409)
    ts = now()
    new_id = ObjectId()
    opposite = "DEBIT" if original["type"] == "CREDIT" else "CREDIT"
    label = "Udhaar" if original["type"] == "CREDIT" else "Payment"
    reversal = {
        "_id": new_id,
        "business_id": bid,
        "customer_id": original["customer_id"],
        "type": opposite,
        "amount_paise": original["amount_paise"],
        "description": f"Reversal of {label}" + (f": {reason}" if reason else ""),
        "transaction_date": ts,
        "payment_method": original["payment_method"],
        "reference_number": "",
        "idempotency_key": None,
        "is_reversal": True,
        "reverses_transaction_id": original["_id"],
        "reversed_by": None,
        "created_at": ts,
        "created_by": user.id,
    }
    with transaction() as session:
        claimed = db.transactions.update_one(
            {"_id": original["_id"], "business_id": bid, "reversed_by": None},
            {"$set": {"reversed_by": new_id, "reversed_at": ts}},
            session=session,
        )
        if claimed.modified_count != 1:
            raise ApiError("This entry has already been reversed.", "already_reversed", 409)
        db.transactions.insert_one(reversal, session=session)
        # Undo the original's effect on balance and on its own total.
        db.customers.update_one(
            {"_id": original["customer_id"], "business_id": bid},
            {"$inc": _customer_inc(original["type"], original["amount_paise"], sign=-1),
             "$set": {"updated_at": ts}},
            session=session,
        )
    return reversal


def recompute_customer(business_id, customer_id) -> dict:
    """Source-of-truth balance from the ledger (used by tests and for repair)."""
    db = get_db()
    cust = db.customers.find_one({"_id": customer_id, "business_id": business_id})
    credit = debit = 0
    for t in db.transactions.find({"business_id": business_id, "customer_id": customer_id}):
        if t.get("is_reversal"):
            continue
        if t.get("reversed_by"):
            continue
        if t["type"] == "CREDIT":
            credit += t["amount_paise"]
        else:
            debit += t["amount_paise"]
    return {"balance_paise": cust["opening_balance_paise"] + credit - debit,
            "total_credit_paise": credit, "total_debit_paise": debit}


