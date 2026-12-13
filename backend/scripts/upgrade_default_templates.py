"""One-off: move untouched default templates to the greeting/title English message
and make the English one the default. Templates the owner edited are left alone.

Run from backend/:  python scripts/upgrade_default_templates.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from apps.messages.defaults import DEFAULT_TEMPLATES, LEGACY_BODIES  # noqa: E402
from config.mongo import get_db  # noqa: E402
from utils.db import now  # noqa: E402

db = get_db()
new_bodies = {t["name"]: t["body"] for t in DEFAULT_TEMPLATES}
updated = defaulted = 0
for name, old in LEGACY_BODIES.items():
    res = db.message_templates.update_many({"name": name, "body": old},
                                           {"$set": {"body": new_bodies[name], "updated_at": now()}})
    updated += res.modified_count
for settings in db.business_settings.find({}):
    hindi = db.message_templates.find_one({"business_id": settings["business_id"], "name": "Hindi reminder"})
    english = db.message_templates.find_one({"business_id": settings["business_id"], "name": "English reminder",
                                             "body": new_bodies["English reminder"]})
    # Only switch businesses still on the original Hindi default.
    if english and hindi and settings.get("default_template_id") == hindi["_id"]:
        db.business_settings.update_one({"_id": settings["_id"]},
                                        {"$set": {"default_template_id": english["_id"], "updated_at": now()}})
        defaulted += 1
print(f"templates updated: {updated}, default switched to English: {defaulted}")
