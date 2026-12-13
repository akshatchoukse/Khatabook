import os

os.environ["TESTING"] = "True"
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ["JWT_SECRET_KEY"] = "test-jwt-secret"

import mongomock  # noqa: E402
import pytest  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from config import mongo  # noqa: E402
from utils import db as dbutils  # noqa: E402


@pytest.fixture(autouse=True)
def mongo_db():
    client = mongomock.MongoClient(tz_aware=True)
    database = client["test_khata"]
    mongo.set_test_database(database)
    dbutils.disable_transactions_for_tests()
    yield database


def _register(client, mobile="9876543210", business="Sharma Kirana"):
    res = client.post("/api/v1/auth/register/", {
        "name": "Ramesh", "mobile_number": mobile, "password": "secret123", "business_name": business,
    }, format="json")
    assert res.status_code == 201, res.content
    return res.json()["data"]


@pytest.fixture
def api():
    return APIClient(HTTP_X_REQUESTED_WITH="XMLHttpRequest")


@pytest.fixture
def owner(api):
    data = _register(api)
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access_token']}")
    return data


@pytest.fixture
def register():
    return _register


@pytest.fixture
def make_customer(api):
    counter = {"n": 0}

    def make(**overrides):
        counter["n"] += 1
        body = {"name": f"Customer {counter['n']}", "mobile_number": f"90000000{counter['n']:02d}", **overrides}
        res = api.post("/api/v1/customers/", body, format="json")
        assert res.status_code == 201, res.content
        return res.json()["data"]

    return make


@pytest.fixture
def add_txn(api):
    import uuid

    def add(customer_id, type_, amount, key=None, **extra):
        return api.post("/api/v1/transactions/", {"customer_id": customer_id, "type": type_,
                                                  "amount_paise": amount, **extra},
                        format="json", HTTP_IDEMPOTENCY_KEY=key or uuid.uuid4().hex)

    return add
