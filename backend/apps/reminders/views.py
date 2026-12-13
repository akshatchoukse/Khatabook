from rest_framework.decorators import api_view

from apps.reminders.eligibility import eligible_customers, reminder_settings
from utils.db import serialize
from utils.responses import ok


@api_view(["GET"])
def eligible(request):
    bid = request.user.business_id
    settings = reminder_settings(bid)
    customers = eligible_customers(bid, settings)
    return ok({
        "customers": serialize(customers),
        "total_customers": len(customers),
        "total_outstanding_paise": sum(c["balance_paise"] for c in customers),
        "default_channel": settings.get("default_channel", "WHATSAPP"),
        "default_template_id": str(settings["default_template_id"]) if settings.get("default_template_id") else None,
        "min_outstanding_paise": settings.get("min_outstanding_paise", 100),
    })
