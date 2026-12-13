import re

from utils.errors import ApiError
from utils.money import format_inr

VARIABLES = ("customer_name", "outstanding_amount", "business_name", "business_mobile", "due_date")
_TOKEN = re.compile(r"\{\{\s*([a-zA-Z_]+)\s*\}\}")
MAX_LEN = 1000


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


def render(body: str, *, customer: dict, business: dict, due_date: str = "") -> str:
    values = {
        "customer_name": customer["name"],
        "outstanding_amount": format_inr(customer["balance_paise"]),
        "business_name": business.get("name", ""),
        "business_mobile": business.get("mobile_number", ""),
        "due_date": due_date,
    }
    return _TOKEN.sub(lambda m: values.get(m.group(1), ""), body)
