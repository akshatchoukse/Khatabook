import pathlib
import re

from config.mongo import get_db


def _setup(api, make_customer, add_txn, mongo_db):
    due = make_customer(name="Due Wala", mobile_number="9811111111")
    add_txn(due["id"], "CREDIT", 450000)
    zero = make_customer(name="Zero")
    negative = make_customer(name="Advance")
    add_txn(negative["id"], "DEBIT", 1000)
    off = make_customer(name="Off", reminder_enabled=False)
    add_txn(off["id"], "CREDIT", 5000)
    bad = make_customer(name="Bad Number")
    add_txn(bad["id"], "CREDIT", 5000)
    mongo_db.customers.update_one({"name": "Bad Number"}, {"$set": {"mobile_number": "12345"}})
    return due, zero, negative, off, bad


def test_eligibility_filters(api, owner, make_customer, add_txn, mongo_db):
    due, *_ = _setup(api, make_customer, add_txn, mongo_db)
    data = api.get("/api/v1/reminders/eligible/").json()["data"]
    assert [c["name"] for c in data["customers"]] == ["Due Wala"]
    assert data["total_outstanding_paise"] == 450000


def test_session_renders_personalised_messages_and_enforces_eligibility(api, owner, make_customer, add_txn,
                                                                         mongo_db):
    due, zero, negative, off, bad = _setup(api, make_customer, add_txn, mongo_db)
    res = api.post("/api/v1/message-sessions/", {
        "customer_ids": [due["id"], zero["id"], negative["id"], off["id"], bad["id"]], "channel": "WHATSAPP",
    }, format="json")
    assert res.status_code == 201, res.content
    s = res.json()["data"]
    assert s["total_customers"] == 1 and s["excluded_count"] == 4
    log = s["logs"][0]
    assert log["status"] == "PENDING" and log["mobile_number"] == "9811111111"
    text = log["message_content"]
    assert re.match(r"^Good (morning|afternoon|evening|night) Due Wala,", text), text
    assert "Your pending amount is ₹4,500." in text and " ji" not in text
    # only one open run at a time
    again = api.post("/api/v1/message-sessions/", {"customer_ids": [due["id"]], "channel": "SMS"}, format="json")
    assert again.status_code == 409


def _start(api, make_customer, add_txn, n=3):
    ids = []
    for _ in range(n):
        c = make_customer()
        add_txn(c["id"], "CREDIT", 1000)
        ids.append(c["id"])
    return api.post("/api/v1/message-sessions/", {"customer_ids": ids, "channel": "SMS"}, format="json").json()["data"]


def test_opening_does_not_mark_sent_and_confirmation_does(api, owner, make_customer, add_txn):
    s = _start(api, make_customer, add_txn)
    lid = s["logs"][0]["id"]
    r = api.patch(f"/api/v1/message-logs/{lid}/", {"status": "OPENED"}, format="json").json()["data"]
    assert r["log"]["status"] == "OPENED" and r["session"]["marked_sent_count"] == 0
    r = api.patch(f"/api/v1/message-logs/{lid}/", {"status": "MARKED_SENT_BY_OWNER"}, format="json").json()["data"]
    assert r["log"]["status"] == "MARKED_SENT_BY_OWNER" and r["log"]["owner_confirmed_at"]
    assert r["session"]["marked_sent_count"] == 1 and r["session"]["processed_count"] == 1
    # final states are locked
    assert api.patch(f"/api/v1/message-logs/{lid}/", {"status": "SKIPPED"}, format="json").status_code == 409


def test_pause_resume_stop_preserves_progress(api, owner, make_customer, add_txn):
    s = _start(api, make_customer, add_txn)
    sid, logs = s["id"], s["logs"]
    api.patch(f"/api/v1/message-logs/{logs[0]['id']}/", {"status": "MARKED_SENT_BY_OWNER"}, format="json")
    api.patch(f"/api/v1/message-logs/{logs[1]['id']}/", {"status": "SKIPPED"}, format="json")
    assert api.post(f"/api/v1/message-sessions/{sid}/pause/").json()["data"]["session_status"] == "PAUSED"
    assert api.patch(f"/api/v1/message-logs/{logs[2]['id']}/", {"status": "OPENED"},
                     format="json").status_code == 409
    assert api.post(f"/api/v1/message-sessions/{sid}/resume/").status_code == 200
    stopped = api.post(f"/api/v1/message-sessions/{sid}/stop/").json()["data"]
    assert stopped["session_status"] == "STOPPED"
    assert stopped["marked_sent_count"] == 1 and stopped["skipped_count"] == 1
    assert [l["status"] for l in stopped["logs"]] == ["MARKED_SENT_BY_OWNER", "SKIPPED", "PENDING"]
    assert api.get("/api/v1/message-sessions/active/").json()["data"] is None


def test_session_completes_when_all_processed(api, owner, make_customer, add_txn):
    s = _start(api, make_customer, add_txn, n=2)
    for l in s["logs"]:
        r = api.patch(f"/api/v1/message-logs/{l['id']}/", {"status": "MARKED_SENT_BY_OWNER"}, format="json")
    assert r.json()["data"]["session"]["session_status"] == "COMPLETED"


def test_edit_message_before_sending(api, owner, make_customer, add_txn):
    s = _start(api, make_customer, add_txn, n=1)
    lid = s["logs"][0]["id"]
    r = api.patch(f"/api/v1/message-logs/{lid}/", {"message_content": "Custom text"}, format="json")
    assert r.json()["data"]["log"]["message_content"] == "Custom text"


def test_templates_validation_and_due_date(api, owner, make_customer, add_txn):
    bad = api.post("/api/v1/templates/", {"name": "Bad", "body": "Hi {{phone}}"}, format="json")
    assert bad.status_code == 400
    t = api.post("/api/v1/templates/", {"name": "Due", "language": "en",
                                        "body": "Hi {{customer_name}}, pay ₹{{outstanding_amount}} by {{due_date}}"},
                 format="json").json()["data"]
    c = make_customer(name="Asha")
    add_txn(c["id"], "CREDIT", 123456)
    base = {"customer_ids": [c["id"]], "channel": "SMS", "template_id": t["id"]}
    assert api.post("/api/v1/message-sessions/", base, format="json").status_code == 400
    s = api.post("/api/v1/message-sessions/", {**base, "due_date": "20-12-2026"}, format="json").json()["data"]
    assert s["logs"][0]["message_content"] == "Hi Asha, pay ₹1,234.56 by 20-12-2026"
    prev = api.post("/api/v1/templates/preview/", {"body": "{{customer_name}} {{business_name}}"}, format="json")
    assert prev.json()["data"]["message"] == "Ramesh Kumar Sharma Kirana"


def test_greeting_and_title_rendering():
    from datetime import datetime

    from apps.messages.render import greeting, render
    from utils.timez import IST
    at = lambda h: datetime(2026, 12, 13, h, 0, tzinfo=IST)  # noqa: E731
    assert [greeting(at(h)) for h in (6, 13, 18, 23, 2)] == [
        "Good morning", "Good afternoon", "Good evening", "Good night", "Good night"]
    body = "{{greeting}} {{title}} {{customer_name}},\nPay ₹{{outstanding_amount}}"
    biz = {"name": "Shop", "mobile_number": "9876543210"}
    assert render("{{business_mobile}}", customer={"name": "x", "balance_paise": 0}, business=biz) == "+91 98765 43210"
    assert render(body, customer={"title": "Mrs.", "name": "Asha", "balance_paise": 12345}, business=biz,
                  now=at(9)) == "Good morning Mrs. Asha,\nPay ₹123.45"
    assert render(body, customer={"name": "Ravi", "balance_paise": 100}, business=biz,
                  now=at(15)) == "Good afternoon Ravi,\nPay ₹1"


def test_customer_title_saved(api, owner, make_customer):
    c = make_customer(title="Mr.")
    assert c["title"] == "Mr."
    assert api.post("/api/v1/customers/", {"name": "X", "mobile_number": "9000000088", "title": "Dr."},
                    format="json").status_code == 400


def test_other_business_cannot_touch_sessions(api, owner, make_customer, add_txn, register):
    from rest_framework.test import APIClient
    s = _start(api, make_customer, add_txn, n=1)
    other = APIClient(HTTP_X_REQUESTED_WITH="XMLHttpRequest")
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {register(other, mobile='9123456780')['access_token']}")
    assert other.get(f"/api/v1/message-sessions/{s['id']}/").status_code == 404
    assert other.patch(f"/api/v1/message-logs/{s['logs'][0]['id']}/", {"status": "SKIPPED"},
                       format="json").status_code == 404


def test_no_scheduler_or_messaging_worker_exists():
    root = pathlib.Path(__file__).resolve().parents[1]
    reqs = (root / "requirements.txt").read_text().lower()
    for banned in ("celery", "redis", "twilio", "apscheduler", "django-q", "huey", "msg91", "gupshup"):
        assert banned not in reqs
    code = "\n".join(p.read_text(encoding="utf-8") for p in (root / "apps").rglob("*.py"))
    assert not re.search(r"import (celery|redis|apscheduler|twilio|schedule)\b", code)
    assert not (root / "Dockerfile").exists()
    assert get_db is not None


def test_daily_sent_tick(api, owner, make_customer, add_txn, mongo_db):
    from datetime import timedelta
    s = _start(api, make_customer, add_txn, n=3)
    a, b, _ = s["logs"]
    api.patch(f"/api/v1/message-logs/{a['id']}/", {"status": "OPENED"}, format="json")
    api.patch(f"/api/v1/message-logs/{a['id']}/", {"status": "MARKED_SENT_BY_OWNER"}, format="json")
    api.patch(f"/api/v1/message-logs/{b['id']}/", {"status": "SKIPPED"}, format="json")  # skipped is not "sent"
    data = api.get("/api/v1/reminders/eligible/").json()["data"]
    ticks = {c["id"]: c["sent_today"] for c in data["customers"]}
    assert ticks == {a["customer_id"]: True, b["customer_id"]: False, s["logs"][2]["customer_id"]: False}
    assert (data["sent_today_count"], data["remaining_today_count"]) == (1, 2)
    assert api.get("/api/v1/dashboard/summary/").json()["data"]["reminders_today"] == \
        {"eligible": 3, "sent": 1, "remaining": 2}
    # a confirmation from yesterday does not count for today
    mongo_db.message_logs.update_many({}, {"$set": {"owner_confirmed_at": __import__("utils.db").db.now() - timedelta(days=2)}})
    assert api.get("/api/v1/reminders/eligible/").json()["data"]["sent_today_count"] == 0
