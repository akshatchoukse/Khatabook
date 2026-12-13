from rest_framework.decorators import api_view

from apps.reminders.eligibility import eligible_customers, reminder_settings, sent_today
from utils.db import serialize
from utils.responses import ok


@api_view(["GET"])
def eligible(request):
    bid = request.user.business_id
    settings = reminder_settings(bid)
    customers = eligible_customers(bid, settings)
    sent = sent_today(bid)
    for c in customers:
        c["sent_today"] = c["_id"] in sent
        c["sent_today_at"] = sent.get(c["_id"])
    sent_count = sum(1 for c in customers if c["sent_today"])
    return ok({
        "customers": serialize(customers),
        "total_customers": len(customers),
        "total_outstanding_paise": sum(c["balance_paise"] for c in customers),
        "sent_today_count": sent_count,
        "remaining_today_count": len(customers) - sent_count,
        "default_channel": settings.get("default_channel", "WHATSAPP"),
        "default_template_id": str(settings["default_template_id"]) if settings.get("default_template_id") else None,
        "min_outstanding_paise": settings.get("min_outstanding_paise", 100),
    })
