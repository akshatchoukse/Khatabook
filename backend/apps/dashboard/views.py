from rest_framework.decorators import api_view

from apps.customers.repository import ACTIVE
from apps.reminders.eligibility import today_status
from config.mongo import get_db
from utils.db import serialize
from utils.responses import ok
from utils.timez import ist_day_end, ist_day_start, today_ist


@api_view(["GET"])
def summary(request):
    bid = request.user.business_id
    db = get_db()
    agg = list(db.customers.aggregate([
        {"$match": {"business_id": bid, "status": ACTIVE}},
        {"$group": {
            "_id": None,
            "customers": {"$sum": 1},
            "to_get": {"$sum": {"$cond": [{"$gt": ["$balance_paise", 0]}, "$balance_paise", 0]}},
            "to_give": {"$sum": {"$cond": [{"$lt": ["$balance_paise", 0]}, {"$multiply": ["$balance_paise", -1]}, 0]}},
            "to_get_count": {"$sum": {"$cond": [{"$gt": ["$balance_paise", 0]}, 1, 0]}},
            "to_give_count": {"$sum": {"$cond": [{"$lt": ["$balance_paise", 0]}, 1, 0]}},
        }},
    ]))
    c = agg[0] if agg else {}
    today = today_ist()
    day = list(db.transactions.aggregate([
        {"$match": {"business_id": bid, "is_reversal": False, "reversed_by": None,
                    "transaction_date": {"$gte": ist_day_start(today), "$lt": ist_day_end(today)}}},
        {"$group": {"_id": "$type", "total": {"$sum": "$amount_paise"}}},
    ]))
    by_type = {d["_id"]: d["total"] for d in day}
    recent = list(db.transactions.aggregate([
        {"$match": {"business_id": bid}},
        {"$sort": {"created_at": -1}},
        {"$limit": 6},
        {"$lookup": {"from": "customers", "localField": "customer_id", "foreignField": "_id", "as": "c"}},
        {"$project": {"type": 1, "amount_paise": 1, "description": 1, "transaction_date": 1, "is_reversal": 1,
                      "customer_id": 1, "customer_name": {"$first": "$c.name"}}},
    ]))
    return ok({
        "to_get_paise": c.get("to_get", 0),
        "to_give_paise": c.get("to_give", 0),
        "to_get_count": c.get("to_get_count", 0),
        "to_give_count": c.get("to_give_count", 0),
        "total_customers": c.get("customers", 0),
        "today_credit_paise": by_type.get("CREDIT", 0),
        "today_collection_paise": by_type.get("DEBIT", 0),
        "recent_transactions": serialize(recent),
        "reminders_today": today_status(bid),
    })
