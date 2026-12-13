from rest_framework import serializers

from utils.phone import normalize_indian_mobile


def validate_strong_password(value: str) -> str:
    if value.isdigit() or value.isalpha():
        raise serializers.ValidationError("Use a mix of letters and numbers.")
    return value


class MobileField(serializers.CharField):
    def __init__(self, **kwargs):
        kwargs.setdefault("max_length", 20)
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        normalized = normalize_indian_mobile(value)
        if not normalized:
            raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
        return normalized


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    business_name = serializers.CharField(max_length=120, trim_whitespace=True)
    mobile_number = MobileField()
    password = serializers.CharField(min_length=8, max_length=128, write_only=True)

    def validate_password(self, value):
        return validate_strong_password(value)


class LoginSerializer(serializers.Serializer):
    mobile_number = MobileField()
    password = serializers.CharField(max_length=128)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(max_length=128)
    new_password = serializers.CharField(min_length=8, max_length=128)

    def validate_new_password(self, value):
        return validate_strong_password(value)
