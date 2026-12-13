from rest_framework import serializers

from utils.money import MAX_AMOUNT_PAISE
from utils.timez import today_ist

TYPES = ("CREDIT", "DEBIT")
METHODS = ("CASH", "UPI", "BANK_TRANSFER", "OTHER")


class TransactionSerializer(serializers.Serializer):
    customer_id = serializers.RegexField(r"^[0-9a-fA-F]{24}$", error_messages={"invalid": "Invalid customer."})
    type = serializers.ChoiceField(TYPES)
    amount_paise = serializers.IntegerField(min_value=1, max_value=MAX_AMOUNT_PAISE)
    description = serializers.CharField(required=False, allow_blank=True, default="", max_length=200)
    transaction_date = serializers.DateField(required=False)
    payment_method = serializers.ChoiceField(METHODS, required=False, default="CASH")
    reference_number = serializers.CharField(required=False, allow_blank=True, default="", max_length=60)

    def validate_transaction_date(self, value):
        if value > today_ist():
            raise serializers.ValidationError("Date cannot be in the future.")
        return value


class ReverseSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=200)
