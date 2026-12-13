import threading

from bson import ObjectId

from apps.transactions.service import recompute_customer


def test_customer_crud_and_duplicate_mobile(api, owner, make_customer):
    c = make_customer(name="Ravi", mobile_number="98111 22333", opening_balance_paise=100000)
    assert c["mobile_number"] == "9811122333" and c["balance_paise"] == 100000
    dup = api.post("/api/v1/customers/", {"name": "Other", "mobile_number": "+919811122333"}, format="json")
    assert dup.status_code == 409
    upd = api.patch(f"/api/v1/customers/{c['id']}/", {"notes": "Regular", "opening_balance_paise": 150000},
                    format="json").json()["data"]
    assert upd["notes"] == "Regular" and upd["balance_paise"] == 150000 and upd["name"] == "Ravi"
    assert api.post(f"/api/v1/customers/{c['id']}/archive/").status_code == 200
    # archived mobile number can be reused by a new active customer
    assert api.post("/api/v1/customers/", {"name": "New", "mobile_number": "9811122333"},
                    format="json").status_code == 201
    # and the old one can't be restored while the number is taken
    assert api.post(f"/api/v1/customers/{c['id']}/restore/").status_code == 409


def test_invalid_inputs(api, owner, make_customer):
    assert api.post("/api/v1/customers/", {"name": "X", "mobile_number": "12345"}, format="json").status_code == 400
    assert api.get("/api/v1/customers/not-an-id/").status_code == 400
    # operator injection in search is treated as text
    assert api.get("/api/v1/customers/", {"search": '{"$ne": null}'}).status_code == 200
    c = make_customer()
    for amt in (0, -500, "12.5"):
        res = api.post("/api/v1/transactions/", {"customer_id": c["id"], "type": "CREDIT", "amount_paise": amt},
                       format="json")
        assert res.status_code == 400


def test_spec_example_balance(api, owner, make_customer, add_txn, mongo_db):
    c = make_customer(opening_balance_paise=100000)
    assert add_txn(c["id"], "CREDIT", 300000).status_code == 201
    assert add_txn(c["id"], "CREDIT", 200000).status_code == 201
    r = add_txn(c["id"], "DEBIT", 150000)
    assert r.status_code == 201 and r.json()["data"]["balance_paise"] == 450000
    cust = api.get(f"/api/v1/customers/{c['id']}/").json()["data"]
    assert (cust["total_credit_paise"], cust["total_debit_paise"], cust["balance_paise"]) == (500000, 150000, 450000)
    bid = mongo_db.customers.find_one()["business_id"]
    assert recompute_customer(bid, ObjectId(c["id"]))["balance_paise"] == 450000


def test_credit_increases_debit_decreases(api, owner, make_customer, add_txn):
    c = make_customer()
    assert add_txn(c["id"], "CREDIT", 5000).json()["data"]["balance_paise"] == 5000
    assert add_txn(c["id"], "DEBIT", 7000).json()["data"]["balance_paise"] == -2000


def test_idempotency_prevents_duplicates(api, owner, make_customer, add_txn, mongo_db):
    c = make_customer()
    first = add_txn(c["id"], "CREDIT", 5000, key="same-key-123")
    again = add_txn(c["id"], "CREDIT", 5000, key="same-key-123")
    assert first.status_code == 201 and again.status_code == 200
    assert again.json()["data"]["replayed"] is True
    assert mongo_db.transactions.count_documents({}) == 1
    assert api.get(f"/api/v1/customers/{c['id']}/").json()["data"]["balance_paise"] == 5000
    assert add_txn(c["id"], "CREDIT", 9999, key="same-key-123").status_code == 409


def test_concurrent_transactions_are_all_counted(api, owner, make_customer, mongo_db):
    from rest_framework.test import APIClient
    c = make_customer()
    token = owner["access_token"]
    errors = []

    def worker(i):
        cl = APIClient()
        cl.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        r = cl.post("/api/v1/transactions/", {"customer_id": c["id"], "type": "CREDIT", "amount_paise": 100},
                    format="json", HTTP_IDEMPOTENCY_KEY=f"concurrent-{i:04d}")
        if r.status_code != 201:
            errors.append(r.status_code)

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(20)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert not errors
    assert api.get(f"/api/v1/customers/{c['id']}/").json()["data"]["balance_paise"] == 2000


def test_reversal_keeps_history(api, owner, make_customer, add_txn, mongo_db):
    c = make_customer()
    t = add_txn(c["id"], "CREDIT", 10000).json()["data"]["transaction"]
    add_txn(c["id"], "CREDIT", 3000)
    r = api.post(f"/api/v1/transactions/{t['id']}/reverse/", {"reason": "wrong amount"}, format="json")
    assert r.status_code == 201 and r.json()["data"]["balance_paise"] == 3000
    assert api.post(f"/api/v1/transactions/{t['id']}/reverse/").status_code == 409
    assert mongo_db.transactions.count_documents({}) == 3  # nothing deleted
    cust = api.get(f"/api/v1/customers/{c['id']}/").json()["data"]
    assert cust["total_credit_paise"] == 3000
    bid = mongo_db.customers.find_one()["business_id"]
    assert recompute_customer(bid, ObjectId(c["id"]))["balance_paise"] == 3000


def test_archived_customer_rejects_transactions(api, owner, make_customer, add_txn):
    c = make_customer()
    api.post(f"/api/v1/customers/{c['id']}/archive/")
    assert add_txn(c["id"], "CREDIT", 100).status_code == 404


def test_ledger_running_balance_and_range(api, owner, make_customer, add_txn):
    c = make_customer(opening_balance_paise=1000)
    add_txn(c["id"], "CREDIT", 5000, transaction_date="2026-01-05")
    add_txn(c["id"], "DEBIT", 2000, transaction_date="2026-02-10")
    add_txn(c["id"], "CREDIT", 700)
    full = api.get(f"/api/v1/ledger/{c['id']}/").json()["data"]
    assert [e["balance_paise"] for e in full["entries"]] == [4700, 4000, 6000]
    ranged = api.get(f"/api/v1/ledger/{c['id']}/", {"from": "2026-02-01", "to": "2026-02-28"}).json()["data"]
    assert ranged["balance_before_range_paise"] == 6000
    assert len(ranged["entries"]) == 1 and ranged["range_debit_paise"] == 2000
    assert add_txn(c["id"], "CREDIT", 1, transaction_date="2099-01-01").status_code == 400


def test_dashboard_to_get_and_to_give(api, owner, make_customer, add_txn):
    a, b, z = make_customer(), make_customer(), make_customer()
    add_txn(a["id"], "CREDIT", 8000)
    add_txn(b["id"], "DEBIT", 1500)  # advance: shop owes customer
    add_txn(z["id"], "CREDIT", 500)
    add_txn(z["id"], "DEBIT", 500)
    d = api.get("/api/v1/dashboard/summary/").json()["data"]
    assert d["to_get_paise"] == 8000 and d["to_give_paise"] == 1500
    assert d["to_get_count"] == 1 and d["to_give_count"] == 1 and d["total_customers"] == 3
    assert d["today_credit_paise"] == 8500 and d["today_collection_paise"] == 2000


def test_customer_filters_and_search(api, owner, make_customer, add_txn):
    a = make_customer(name="Sunita Devi", mobile_number="9988776655")
    b = make_customer(name="Mohan")
    add_txn(a["id"], "CREDIT", 900)
    add_txn(b["id"], "DEBIT", 100)
    get = lambda **p: api.get("/api/v1/customers/", p).json()  # noqa: E731
    assert [c["name"] for c in get(search="sunita")["data"]] == ["Sunita Devi"]
    assert [c["name"] for c in get(search="87766")["data"]] == ["Sunita Devi"]
    assert [c["name"] for c in get(balance="to_give")["data"]] == ["Mohan"]
    assert [c["name"] for c in get(sort="balance_desc")["data"]] == ["Sunita Devi", "Mohan"]
    assert get(page_size=1)["meta"]["total_pages"] == 2


def test_business_isolation(api, owner, make_customer, add_txn, register):
    from rest_framework.test import APIClient
    mine = make_customer()
    other = APIClient(HTTP_X_REQUESTED_WITH="XMLHttpRequest")
    data = register(other, mobile="9123456780", business="Other Shop")
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access_token']}")
    assert other.get(f"/api/v1/customers/{mine['id']}/").status_code == 404
    assert other.get(f"/api/v1/ledger/{mine['id']}/").status_code == 404
    assert other.patch(f"/api/v1/customers/{mine['id']}/", {"name": "hack"}, format="json").status_code == 404
    assert other.post("/api/v1/transactions/", {"customer_id": mine["id"], "type": "CREDIT", "amount_paise": 1},
                      format="json").status_code == 404
    assert other.get("/api/v1/customers/").json()["meta"]["total"] == 0
    # business_id in the body is ignored
    res = other.post("/api/v1/customers/", {"name": "X", "mobile_number": "9000000099",
                                            "business_id": owner["business"]["id"]}, format="json")
    assert res.status_code == 201
    assert api.get("/api/v1/customers/").json()["meta"]["total"] == 1
