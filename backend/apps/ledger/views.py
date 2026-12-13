from datetime import date

from rest_framework.decorators import api_view

from apps.customers.repository import get_customer, public
from apps.transactions.service import signed
from config.mongo import get_db
from utils.db import oid, serialize
from utils.errors import ApiError
from utils.responses import ok
from utils.timez import ist_day_end, ist_day_start


def _parse(value, name):
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ApiError(f"Invalid {name} date.", "invalid_date", 400)


@api_view(["GET"])
def ledger(request, customer_id):
    bid = request.user.business_id
    cid = oid(customer_id, "customer id")
    customer = get_customer(bid, cid)
    start = _parse(request.query_params.get("from"), "from")
    end = _parse(request.query_params.get("to"), "to")
    if start and end and start > end:
        raise ApiError("'From' date must be before 'To' date.", "invalid_range", 400)

    txns = list(get_db().transactions.find({"business_id": bid, "customer_id": cid},
                                           {"business_id": 0, "idempotency_key": 0})
                .sort([("transaction_date", 1), ("created_at", 1)]))
    lo = ist_day_start(start) if start else None
    hi = ist_day_end(end) if end else None

    running = customer["opening_balance_paise"]
    balance_before = running
    entries = []
    range_credit = range_debit = 0
    for t in txns:
        running += signed(t)
        when = t["transaction_date"]
        if lo and when < lo:
            balance_before = running
            continue
        if hi and when >= hi:
            continue
        if t["type"] == "CREDIT":
            range_credit += t["amount_paise"]
        else:
            range_debit += t["amount_paise"]
        entries.append({**t, "balance_paise": running})

    entries.reverse()  # newest first
    return ok({
        "customer": serialize(public(customer)),
        "opening_balance_paise": customer["opening_balance_paise"],
        "balance_before_range_paise": balance_before,
        "range_credit_paise": range_credit,
        "range_debit_paise": range_debit,
        "entries": serialize(entries),
    })
