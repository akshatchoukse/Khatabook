"""Manual bulk-reminder sessions.

Nothing here sends a message. The server prepares personalised text per customer;
the owner's browser opens sms:/wa.me links and the owner confirms each one.
Status only becomes MARKED_SENT_BY_OWNER on that explicit confirmation."""
from bson import ObjectId
from rest_framework import serializers
from rest_framework.decorators import api_view

from apps.audit.service import audit
from apps.messages.render import render, uses, validate_template
from apps.reminders.eligibility import eligible_customers, reminder_settings
from config.mongo import get_db
from utils.db import now, oid, serialize, transaction
from utils.errors import ApiError
from utils.phone import normalize_indian_mobile
from utils.responses import ok

PENDING, OPENED, SENT, SKIPPED, FAILED = "PENDING", "OPENED", "MARKED_SENT_BY_OWNER", "SKIPPED", "FAILED_TO_OPEN"
FINAL = {SENT, SKIPPED}
TRANSITIONS = {
    PENDING: {OPENED, SENT, SKIPPED, FAILED},
    OPENED: {OPENED, SENT, SKIPPED, FAILED},
    FAILED: {OPENED, SKIPPED, SENT},
    SENT: set(),
    SKIPPED: set(),
}
OPEN_STATES = ("ACTIVE", "PAUSED")


class StartSerializer(serializers.Serializer):
    customer_ids = serializers.ListField(
        child=serializers.RegexField(r"^[0-9a-fA-F]{24}$"), min_length=1, max_length=1000)
    channel = serializers.ChoiceField(("WHATSAPP", "SMS"))
    template_id = serializers.RegexField(r"^[0-9a-fA-F]{24}$", required=False)
    custom_body = serializers.CharField(required=False, allow_blank=True, max_length=1000, trim_whitespace=False)
    due_date = serializers.CharField(required=False, allow_blank=True, max_length=20, default="")


class LogUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField((OPENED, SENT, SKIPPED, FAILED), required=False)
    message_content = serializers.CharField(required=False, max_length=1000, trim_whitespace=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Nothing to update.")
        return attrs


def _session_payload(bid, session_doc) -> dict:
    logs = list(get_db().message_logs.aggregate([
        {"$match": {"business_id": bid, "session_id": session_doc["_id"]}},
        {"$sort": {"position": 1}},
        {"$project": {"business_id": 0}},
    ]))
    s = {k: v for k, v in session_doc.items() if k != "business_id"}
    return serialize({**s, "logs": logs})


def _get_session(bid, sid) -> dict:
    doc = get_db().message_sessions.find_one({"_id": sid, "business_id": bid})
    if not doc:
        raise ApiError("Reminder session not found.", "not_found", 404)
    return doc


def _refresh_counts(bid, sid, session=None) -> dict:
    db = get_db()
    counts = {r["_id"]: r["n"] for r in db.message_logs.aggregate(
        [{"$match": {"business_id": bid, "session_id": sid}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}],
        session=session)}
    sent, skipped = counts.get(SENT, 0), counts.get(SKIPPED, 0)
    doc = db.message_sessions.find_one({"_id": sid}, session=session)
    update = {"processed_count": sent + skipped, "marked_sent_count": sent, "skipped_count": skipped,
              "failed_count": counts.get(FAILED, 0), "updated_at": now()}
    if sent + skipped >= doc["total_customers"] and doc["session_status"] in OPEN_STATES:
        update["session_status"] = "COMPLETED"
        update["completed_at"] = now()
    return db.message_sessions.find_one_and_update({"_id": sid}, {"$set": update}, return_document=True,
                                                   session=session)


@api_view(["GET", "POST"])
def sessions(request):
    bid = request.user.business_id
    db = get_db()
    if request.method == "GET":
        docs = db.message_sessions.find({"business_id": bid}, {"business_id": 0, "selected_customer_ids": 0}) \
            .sort("created_at", -1).limit(20)
        return ok(serialize(list(docs)))

    s = StartSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    open_session = db.message_sessions.find_one({"business_id": bid, "session_status": {"$in": OPEN_STATES}})
    if open_session:
        raise ApiError("Finish or stop the reminder run already in progress first.", "session_open", 409,
                       {"session_id": str(open_session["_id"])})

    settings = reminder_settings(bid)
    business = db.businesses.find_one({"_id": bid})
    if d.get("custom_body"):
        body, template_id = validate_template(d["custom_body"]), None
    else:
        template_id = oid(d.get("template_id") or settings.get("default_template_id"), "template id")
        tpl = db.message_templates.find_one({"_id": template_id, "business_id": bid})
        if not tpl:
            raise ApiError("Template not found.", "not_found", 404)
        body = validate_template(tpl["body"])
    if uses(body, "due_date") and not d["due_date"].strip():
        raise ApiError("This message uses {{due_date}}. Please enter a due date.", "due_date_required", 400,
                       {"due_date": ["Required for this template."]})

    requested = list(dict.fromkeys(ObjectId(x) for x in d["customer_ids"]))
    # Eligibility is enforced on the server, regardless of what the browser sent.
    customers = eligible_customers(bid, settings, only_ids=requested)
    if not customers:
        raise ApiError("None of the selected customers are eligible for a reminder.", "no_eligible", 400)
    order = {cid: i for i, cid in enumerate(requested)}
    customers.sort(key=lambda c: order[c["_id"]])

    ts = now()
    sid = ObjectId()
    session_doc = {
        "_id": sid, "business_id": bid, "channel": d["channel"], "template_id": template_id,
        "selected_customer_ids": [c["_id"] for c in customers], "total_customers": len(customers),
        "processed_count": 0, "marked_sent_count": 0, "skipped_count": 0, "failed_count": 0,
        "session_status": "ACTIVE", "created_by": request.user.id, "created_at": ts, "updated_at": ts,
    }
    logs = [{
        "business_id": bid, "session_id": sid, "customer_id": c["_id"], "customer_name": c["name"],
        "mobile_number": normalize_indian_mobile(c["mobile_number"]), "channel": d["channel"],
        "message_content": render(body, customer=c, business=business, due_date=d["due_date"].strip()),
        "outstanding_amount_paise": c["balance_paise"], "status": PENDING, "position": i,
        "created_at": ts, "updated_at": ts, "opened_at": None, "owner_confirmed_at": None,
    } for i, c in enumerate(customers)]
    with transaction() as txn:
        db.message_sessions.insert_one(session_doc, session=txn)
        db.message_logs.insert_many(logs, session=txn)
    audit(request, "reminder.session_start", "message_session", sid,
          {"channel": d["channel"], "count": len(customers)})
    payload = _session_payload(bid, session_doc)
    payload["excluded_count"] = len(requested) - len(customers)
    return ok(payload, status=201)


@api_view(["GET"])
def active_session(request):
    bid = request.user.business_id
    doc = get_db().message_sessions.find_one({"business_id": bid, "session_status": {"$in": OPEN_STATES}},
                                             sort=[("created_at", -1)])
    return ok(_session_payload(bid, doc) if doc else None)


@api_view(["GET"])
def session_detail(request, session_id):
    bid = request.user.business_id
    return ok(_session_payload(bid, _get_session(bid, oid(session_id, "session id"))))


def _transition(request, session_id, allowed_from: tuple, to: str):
    bid = request.user.business_id
    sid = oid(session_id, "session id")
    _get_session(bid, sid)
    extra = {"stopped_at": now()} if to == "STOPPED" else {}
    doc = get_db().message_sessions.find_one_and_update(
        {"_id": sid, "business_id": bid, "session_status": {"$in": allowed_from}},
        {"$set": {"session_status": to, "updated_at": now(), **extra}}, return_document=True)
    if not doc:
        raise ApiError(f"Cannot change this run to {to.lower()}.", "invalid_state", 409)
    audit(request, f"reminder.session_{to.lower()}", "message_session", sid)
    return ok(_session_payload(bid, doc))


@api_view(["POST"])
def pause(request, session_id):
    return _transition(request, session_id, ("ACTIVE",), "PAUSED")


@api_view(["POST"])
def resume(request, session_id):
    return _transition(request, session_id, ("PAUSED",), "ACTIVE")


@api_view(["POST"])
def stop(request, session_id):
    # Stopping keeps every log and count exactly as it was.
    return _transition(request, session_id, OPEN_STATES, "STOPPED")


@api_view(["PATCH"])
def update_log(request, log_id):
    bid = request.user.business_id
    lid = oid(log_id, "message id")
    s = LogUpdateSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    db = get_db()
    log = db.message_logs.find_one({"_id": lid, "business_id": bid})
    if not log:
        raise ApiError("Message not found.", "not_found", 404)
    sess = _get_session(bid, log["session_id"])
    if sess["session_status"] != "ACTIVE":
        raise ApiError("This reminder run is not active. Resume it first.", "session_not_active", 409)

    update: dict = {"updated_at": now()}
    if "message_content" in d:
        if log["status"] in FINAL:
            raise ApiError("This message is already finished.", "invalid_state", 409)
        text = d["message_content"].strip()
        if not text:
            raise ApiError("Message cannot be empty.", "invalid_message", 400)
        update["message_content"] = text
    if "status" in d:
        new = d["status"]
        if new not in TRANSITIONS[log["status"]]:
            raise ApiError(f"Cannot change status from {log['status']} to {new}.", "invalid_transition", 409)
        update["status"] = new
        if new == OPENED:
            update["opened_at"] = now()
        if new == SENT:
            update["owner_confirmed_at"] = now()
    with transaction() as txn:
        res = db.message_logs.update_one({"_id": lid, "business_id": bid, "status": log["status"]},
                                         {"$set": update}, session=txn)
        if res.modified_count != 1:
            raise ApiError("This message was updated elsewhere. Refresh and try again.", "conflict", 409)
        sess = _refresh_counts(bid, log["session_id"], session=txn)
    if update.get("status") in FINAL:
        audit(request, "reminder.mark", "message_log", lid, {"status": update["status"]})
    return ok({"log": serialize({**{k: v for k, v in log.items() if k != "business_id"}, **update}),
               "session": serialize({k: v for k, v in sess.items()
                                     if k not in ("business_id", "selected_customer_ids")})})
