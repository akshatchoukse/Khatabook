import re

from rest_framework.decorators import api_view

from apps.audit.service import audit
from apps.transactions.serializers import ReverseSerializer, TransactionSerializer
from apps.transactions.service import create_transaction, reverse_transaction
from config.mongo import get_db
from utils.db import oid, serialize
from utils.errors import ApiError
from utils.responses import ok

_KEY = re.compile(r"^[A-Za-z0-9_\-]{8,100}$")


def _strip(doc):
    doc = dict(doc)
    doc.pop("business_id", None)
    doc.pop("idempotency_key", None)
    return serialize(doc)


@api_view(["POST"])
def transactions(request):
    key = request.headers.get("Idempotency-Key")
    if key is not None and not _KEY.match(key):
        raise ApiError("Invalid Idempotency-Key header.", "invalid_idempotency_key", 400)
    s = TransactionSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    doc, created = create_transaction(request.user, s.validated_data, key)
    if created:
        audit(request, f"transaction.{doc['type'].lower()}", "transaction", doc["_id"],
              {"amount_paise": doc["amount_paise"], "customer_id": str(doc["customer_id"])})
    customer = get_db().customers.find_one({"_id": doc["customer_id"]}, {"balance_paise": 1})
    return ok({"transaction": _strip(doc), "balance_paise": customer["balance_paise"], "replayed": not created},
              status=201 if created else 200)


@api_view(["POST"])
def reverse(request, transaction_id):
    s = ReverseSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    doc = reverse_transaction(request.user, oid(transaction_id, "transaction id"), s.validated_data["reason"])
    audit(request, "transaction.reverse", "transaction", doc["reverses_transaction_id"])
    customer = get_db().customers.find_one({"_id": doc["customer_id"]}, {"balance_paise": 1})
    return ok({"transaction": _strip(doc), "balance_paise": customer["balance_paise"]}, status=201)
