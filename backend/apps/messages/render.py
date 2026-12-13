import re
from datetime import datetime

from utils.errors import ApiError
from utils.money import format_inr
from utils.timez import IST

VARIABLES = ("greeting", "title", "customer_name", "outstanding_amount", "business_name", "business_mobile",
             "due_date")
_TOKEN = re.compile(r"\{\{\s*([a-zA-Z_]+)\s*\}\}")
_SPACES = re.compile(r"[ \t]{2,}")
MAX_LEN = 1000
TITLES = ("", "Mr.", "Mrs.", "Ms.")


def validate_template(body: str) -> str:
    body = (body or "").strip()
    if not body:
        raise ApiError("Message cannot be empty.", "invalid_template", 400, {"body": ["Required."]})
    if len(body) > MAX_LEN:
        raise ApiError(f"Message must be under {MAX_LEN} characters.", "invalid_template", 400)
    unknown = sorted({m for m in _TOKEN.findall(body) if m not in VARIABLES})
    if unknown:
        raise ApiError(f"Unknown variable: {', '.join('{{' + u + '}}' for u in unknown)}", "invalid_template", 400,
                       {"body": [f"Allowed: {', '.join(VARIABLES)}"]})
    if body.count("{{") != body.count("}}"):
        raise ApiError("A {{variable}} is not closed properly.", "invalid_template", 400)
    return body


def uses(body: str, var: str) -> bool:
    return var in _TOKEN.findall(body)


def greeting(now: datetime | None = None) -> str:
    """Time-of-day greeting in India time."""
    hour = (now or datetime.now(IST)).astimezone(IST).hour
    if 5 <= hour < 12:
        return "Good morning"
    if 12 <= hour < 17:
        return "Good afternoon"
    if 17 <= hour < 21:
        return "Good evening"
    return "Good night"


def _pretty_mobile(m: str) -> str:
    return f"+91 {m[:5]} {m[5:]}" if len(m) == 10 and m.isdigit() else m


def render(body: str, *, customer: dict, business: dict, due_date: str = "", now: datetime | None = None) -> str:
    values = {
        "greeting": greeting(now),
        "title": customer.get("title", ""),
        "customer_name": customer["name"],
        "outstanding_amount": format_inr(customer["balance_paise"]),
        "business_name": business.get("name", ""),
        "business_mobile": _pretty_mobile(business.get("mobile_number", "")),
        "due_date": due_date,
    }
    text = _TOKEN.sub(lambda m: values.get(m.group(1), ""), body)
    # An empty {{title}} must not leave "Hello  Ravi" or a trailing space behind.
    return "\n".join(_SPACES.sub(" ", line).strip() for line in text.split("\n"))
