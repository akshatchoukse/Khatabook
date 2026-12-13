from apps.messages.defaults import DEFAULT_TEMPLATES
from config.mongo import get_db
from utils.db import now


def create_business(owner_user_id, name: str, owner_name: str, mobile: str = "", session=None):
    db = get_db()
    ts = now()
    business_id = db.businesses.insert_one(
        {
            "name": name,
            "owner_name": owner_name,
            "mobile_number": mobile,
            "address": "",
            "logo_url": "",
            "owner_user_id": owner_user_id,
            "created_at": ts,
            "updated_at": ts,
        },
        session=session,
    ).inserted_id
    template_ids = db.message_templates.insert_many(
        [{**t, "business_id": business_id, "created_at": ts, "updated_at": ts} for t in DEFAULT_TEMPLATES],
        session=session,
    ).inserted_ids
    db.business_settings.insert_one(
        {
            "business_id": business_id,
            "default_channel": "WHATSAPP",
            "default_template_id": template_ids[0],
            "min_outstanding_paise": 100,
            "excluded_customer_ids": [],
            "currency": "INR",
            "timezone": "Asia/Kolkata",
            "date_format": "DD-MM-YYYY",
            "theme": "light",
            "created_at": ts,
            "updated_at": ts,
        },
        session=session,
    )
    return business_id
