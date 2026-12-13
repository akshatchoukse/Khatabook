DEFAULT_TEMPLATES = [
    {
        "name": "Hindi reminder",
        "language": "hi",
        "body": (
            "Namaste {{customer_name}} ji,\n"
            "Aapka total pending udhaar ₹{{outstanding_amount}} hai.\n"
            "Kripya apna pending payment clear kar dein.\n"
            "Agar aap payment already kar chuke hain toh is message ko ignore karein.\n"
            "Dhanyavaad!\n{{business_name}}"
        ),
        "is_default": True,
    },
    {
        "name": "English reminder",
        "language": "en",
        "body": (
            "Hello {{customer_name}},\n"
            "Your outstanding balance with {{business_name}} is ₹{{outstanding_amount}}.\n"
            "Please clear your pending payment at your convenience.\n"
            "If you have already made the payment, kindly ignore this reminder.\n"
            "Thank you."
        ),
        "is_default": False,
    },
]
