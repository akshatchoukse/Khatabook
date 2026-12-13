from pymongo.errors import DuplicateKeyError
from rest_framework import serializers
from rest_framework.decorators import api_view

from apps.audit.service import audit
from apps.messages.render import VARIABLES, render, validate_template
from config.mongo import get_db
from utils.db import now, oid, serialize
from utils.errors import ApiError
from utils.responses import ok


class TemplateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=60, trim_whitespace=True)
    language = serializers.ChoiceField(("hi", "en"), default="en")
    body = serializers.CharField(max_length=1000, trim_whitespace=False)


def _out(doc, default_id):
    d = serialize({k: v for k, v in doc.items() if k != "business_id"})
    d["is_default"] = doc["_id"] == default_id
    return d


def _default_id(bid):
    s = get_db().business_settings.find_one({"business_id": bid}, {"default_template_id": 1})
    return s.get("default_template_id") if s else None


@api_view(["GET", "POST"])
def templates(request):
    bid = request.user.business_id
    db = get_db()
    if request.method == "GET":
        default = _default_id(bid)
        docs = db.message_templates.find({"business_id": bid}).sort("created_at", 1)
        return ok({"templates": [_out(d, default) for d in docs], "variables": list(VARIABLES)})
    s = TemplateSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    ts = now()
    doc = {"business_id": bid, "name": d["name"], "language": d["language"], "body": validate_template(d["body"]),
           "created_at": ts, "updated_at": ts}
    try:
        doc["_id"] = db.message_templates.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise ApiError("A template with this name already exists.", "duplicate_name", 409)
    audit(request, "template.create", "template", doc["_id"])
    return ok(_out(doc, _default_id(bid)), status=201)


@api_view(["PATCH", "DELETE"])
def template_detail(request, template_id):
    bid = request.user.business_id
    tid = oid(template_id, "template id")
    db = get_db()
    if not db.message_templates.find_one({"_id": tid, "business_id": bid}):
        raise ApiError("Template not found.", "not_found", 404)
    if request.method == "DELETE":
        if _default_id(bid) == tid:
            raise ApiError("Choose another default template before deleting this one.", "is_default", 400)
        if db.message_templates.count_documents({"business_id": bid}) <= 1:
            raise ApiError("Keep at least one template.", "last_template", 400)
        db.message_templates.delete_one({"_id": tid, "business_id": bid})
        audit(request, "template.delete", "template", tid)
        return ok({"deleted": True})
    s = TemplateSerializer(data=request.data, partial=True)
    s.is_valid(raise_exception=True)
    changes = dict(s.validated_data)
    if "body" in changes:
        changes["body"] = validate_template(changes["body"])
    try:
        doc = db.message_templates.find_one_and_update(
            {"_id": tid, "business_id": bid}, {"$set": {**changes, "updated_at": now()}}, return_document=True)
    except DuplicateKeyError:
        raise ApiError("A template with this name already exists.", "duplicate_name", 409)
    audit(request, "template.update", "template", tid)
    return ok(_out(doc, _default_id(bid)))


@api_view(["POST"])
def set_default(request, template_id):
    bid = request.user.business_id
    tid = oid(template_id, "template id")
    db = get_db()
    if not db.message_templates.find_one({"_id": tid, "business_id": bid}):
        raise ApiError("Template not found.", "not_found", 404)
    db.business_settings.update_one({"business_id": bid},
                                    {"$set": {"default_template_id": tid, "updated_at": now()}})
    return ok({"default_template_id": str(tid)})


@api_view(["POST"])
def preview(request):
    body = validate_template(str(request.data.get("body", "")))
    business = get_db().businesses.find_one({"_id": request.user.business_id})
    sample = {"title": "Mr.", "name": "Ramesh Kumar", "balance_paise": 450000}
    return ok({"message": render(body, customer=sample, business=business,
                                 due_date=str(request.data.get("due_date", "") or "15-01-2027")[:20])})
