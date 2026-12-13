from pymongo.errors import DuplicateKeyError
from rest_framework.decorators import api_view

from apps.audit.service import audit
from apps.customers.repository import ACTIVE, ARCHIVED, SORTS, get_customer, list_filter, public
from apps.customers.serializers import CustomerSerializer, CustomerUpdateSerializer
from config.mongo import get_db
from utils.db import now, oid, serialize
from utils.errors import ApiError
from utils.pagination import page_meta, page_params
from utils.responses import ok

DUPLICATE = ApiError("A customer with this mobile number already exists.", "duplicate_mobile", 409,
                     {"mobile_number": ["Already used by another active customer."]})


@api_view(["GET", "POST"])
def customers(request):
    bid = request.user.business_id
    db = get_db()
    if request.method == "GET":
        q = list_filter(bid, request.query_params)
        page, size = page_params(request)
        sort = SORTS.get(request.query_params.get("sort", "recent"), SORTS["recent"])
        total = db.customers.count_documents(q)
        docs = db.customers.find(q, {"business_id": 0, "name_lower": 0}).sort(sort).skip((page - 1) * size).limit(size)
        return ok(serialize(list(docs)), meta=page_meta(page, size, total))

    s = CustomerSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    ts = now()
    doc = {
        **d,
        "business_id": bid,
        "name_lower": d["name"].lower(),
        "balance_paise": d["opening_balance_paise"],
        "total_credit_paise": 0,
        "total_debit_paise": 0,
        "status": ACTIVE,
        "created_at": ts,
        "updated_at": ts,
    }
    try:
        doc["_id"] = db.customers.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise DUPLICATE
    audit(request, "customer.create", "customer", doc["_id"])
    return ok(serialize(public(doc)), status=201)


@api_view(["GET", "PATCH"])
def customer_detail(request, customer_id):
    bid = request.user.business_id
    cid = oid(customer_id, "customer id")
    current = get_customer(bid, cid)
    if request.method == "GET":
        return ok(serialize(public(current)))

    s = CustomerUpdateSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    changes = dict(s.validated_data)
    if not changes:
        return ok(serialize(public(current)))
    update: dict = {"$set": {**changes, "updated_at": now()}}
    if "name" in changes:
        update["$set"]["name_lower"] = changes["name"].lower()
    query = {"_id": cid, "business_id": bid}
    if "opening_balance_paise" in changes:
        delta = changes["opening_balance_paise"] - current["opening_balance_paise"]
        if delta:
            update["$inc"] = {"balance_paise": delta}
        # Optimistic concurrency: only apply if opening balance hasn't changed meanwhile.
        query["opening_balance_paise"] = current["opening_balance_paise"]
    try:
        doc = get_db().customers.find_one_and_update(query, update, return_document=True)
    except DuplicateKeyError:
        raise DUPLICATE
    if not doc:
        raise ApiError("Customer was changed by another request. Please retry.", "conflict", 409)
    audit(request, "customer.update", "customer", cid, {"fields": sorted(changes)})
    return ok(serialize(public(doc)))


def _set_status(request, customer_id, status):
    bid = request.user.business_id
    cid = oid(customer_id, "customer id")
    get_customer(bid, cid)
    try:
        doc = get_db().customers.find_one_and_update(
            {"_id": cid, "business_id": bid},
            {"$set": {"status": status, "updated_at": now()}},
            return_document=True,
        )
    except DuplicateKeyError:
        raise ApiError("Another active customer already uses this mobile number.", "duplicate_mobile", 409)
    audit(request, f"customer.{status.lower()}", "customer", cid)
    return ok(serialize(public(doc)))


@api_view(["POST"])
def archive(request, customer_id):
    return _set_status(request, customer_id, ARCHIVED)


@api_view(["POST"])
def restore(request, customer_id):
    return _set_status(request, customer_id, ACTIVE)
