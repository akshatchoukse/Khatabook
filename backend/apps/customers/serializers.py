from rest_framework import serializers

from apps.authentication.serializers import MobileField
from utils.money import MAX_AMOUNT_PAISE

CHANNELS = ("WHATSAPP", "SMS")


class OptionalMobileField(MobileField):
    def to_internal_value(self, data):
        if data in ("", None):
            return ""
        return super().to_internal_value(data)


class CustomerSerializer(serializers.Serializer):
    title = serializers.ChoiceField(("", "Mr.", "Mrs.", "Ms."), required=False, default="")
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    mobile_number = MobileField()
    alternate_mobile = OptionalMobileField(required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="", max_length=254)
    address = serializers.CharField(required=False, allow_blank=True, default="", max_length=300)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)
    # Positive = customer owes the shop; negative = advance / shop owes customer.
    opening_balance_paise = serializers.IntegerField(required=False, default=0,
                                                     min_value=-MAX_AMOUNT_PAISE, max_value=MAX_AMOUNT_PAISE)
    reminder_enabled = serializers.BooleanField(required=False, default=True)
    preferred_channel = serializers.ChoiceField(CHANNELS, required=False, default="WHATSAPP")


class CustomerUpdateSerializer(CustomerSerializer):
    """All fields optional for PATCH; defaults must not overwrite stored values."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, partial=True, **kwargs)
        for f in self.fields.values():
            f.required = False
            f.default = serializers.empty
