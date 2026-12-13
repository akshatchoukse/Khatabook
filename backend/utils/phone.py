import re

_digits = re.compile(r"\D+")


def normalize_indian_mobile(value) -> str | None:
    """Return a 10-digit Indian mobile number or None if invalid.
    Accepts +91 / 91 / 0 prefixes, spaces, dashes and brackets."""
    if not isinstance(value, str):
        return None
    digits = _digits.sub("", value)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10 and digits[0] in "6789":
        return digits
    return None


def whatsapp_number(mobile10: str) -> str:
    return "91" + mobile10
