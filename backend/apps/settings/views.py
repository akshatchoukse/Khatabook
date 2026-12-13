from bson import ObjectId
from rest_framework import serializers
from rest_framework.decorators import api_view

from apps.audit.service import audit
from apps.authentication.serializers import MobileField
from config.mongo import get_db
from utils.db import now, oid, serialize
from utils.errors import ApiError
from utils.money import MAX_AMOUNT_PAISE
from utils.responses import ok


class SettingsSerializer(serializers.Serializer):
    default_channel = serializers.ChoiceField(("WHATSAPP", "SMS"), required=False)
    default_template_id = serializers.RegexField(r"^[0-9a-fA-F]{24}$", required=False)
    min_outstanding_paise = serializers.IntegerField(required=False, min_value=1, max_value=MAX_AMOUNT_PAISE)
    excluded_customer_ids = serializers.ListField(child=serializers.RegexField(r"^[0-9a-fA-F]{24}$"),
                                                  required=False, max_length=5000)
    theme = serializers.ChoiceField(("light", "dark"), required=False)


class BusinessSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120, required=False)
    owner_name = serializers.CharField(max_length=100, required=False)
    mobile_number = MobileField(required=False)
    address = serializers.CharField(max_length=300, required=False, allow_blank=True)


def _settings_out(doc):
    return serialize({k: v for k, v in doc.items() if k != "business_id"})


@api_view(["GET", "PATCH"])
def app_settings(request):
    bid = request.user.business_id
    db = get_db()
    if request.method == "GET":
        return ok(_settings_out(db.business_settings.find_one({"business_id": bid})))
    s = SettingsSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    changes = dict(s.validated_data)
    if "default_template_id" in changes:
        tid = oid(changes["default_template_id"])
        if not db.message_templates.find_one({"_id": tid, "business_id": bid}):
            raise ApiError("Template not found.", "not_found", 404)
        changes["default_template_id"] = tid
    if "excluded_customer_ids" in changes:
        ids = [ObjectId(x) for x in dict.fromkeys(changes["excluded_customer_ids"])]
        # Only keep ids that belong to this business.
        changes["excluded_customer_ids"] = [d["_id"] for d in db.customers.find(
            {"_id": {"$in": ids}, "business_id": bid}, {"_id": 1})]
    doc = db.business_settings.find_one_and_update({"business_id": bid},
                                                   {"$set": {**changes, "updated_at": now()}},
                                                   return_document=True)
    audit(request, "settings.update", "business_settings", doc["_id"], {"fields": sorted(changes)})
    return ok(_settings_out(doc))


@api_view(["GET", "PATCH"])
def business(request):
    bid = request.user.business_id
    db = get_db()
    if request.method == "PATCH":
        s = BusinessSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data:
            db.businesses.update_one({"_id": bid}, {"$set": {**s.validated_data, "updated_at": now()}})
            audit(request, "business.update", "business", bid)
    doc = db.businesses.find_one({"_id": bid}, {"owner_user_id": 0})
    return ok(serialize(doc))
