ENGLISH_BODY = (
    "{{greeting}} {{title}} {{customer_name}},\n\n"
    "This is a gentle reminder from {{business_name}}. "
    "Your pending amount is ₹{{outstanding_amount}}.\n\n"
    "Kindly make the payment at your earliest convenience. "
    "If you have already paid, please ignore this message.\n\n"
    "Thank you!\n"
    "{{business_name}}\n"
    "{{business_mobile}}"
)

HINDI_BODY = (
    "{{greeting}} {{title}} {{customer_name}},\n\n"
    "{{business_name}} ki taraf se yaad dilana chahte hain ki aapka pending amount ₹{{outstanding_amount}} hai.\n\n"
    "Kripya jaldi payment kar dein. Agar aap payment kar chuke hain toh is message ko ignore karein.\n\n"
    "Dhanyavaad!\n"
    "{{business_name}}\n"
    "{{business_mobile}}"
)

DEFAULT_TEMPLATES = [
    {"name": "English reminder", "language": "en", "body": ENGLISH_BODY, "is_default": True},
    {"name": "Hindi reminder", "language": "hi", "body": HINDI_BODY, "is_default": False},
]

# Bodies shipped before the greeting/title update; used to upgrade untouched templates.
LEGACY_BODIES = {
    "Hindi reminder": (
        "Namaste {{customer_name}} ji,\n"
        "Aapka total pending udhaar ₹{{outstanding_amount}} hai.\n"
        "Kripya apna pending payment clear kar dein.\n"
        "Agar aap payment already kar chuke hain toh is message ko ignore karein.\n"
        "Dhanyavaad!\n{{business_name}}"
    ),
    "English reminder": (
        "Hello {{customer_name}},\n"
        "Your outstanding balance with {{business_name}} is ₹{{outstanding_amount}}.\n"
        "Please clear your pending payment at your convenience.\n"
        "If you have already made the payment, kindly ignore this reminder.\n"
        "Thank you."
    ),
}
