from typing import Optional

from instaxbot.config import DEEPSEEK_API_KEY, DEEPSEEK_API_URL, DEEPSEEK_MODEL


_INTENTS = [
    "product_list",
    "product_inquiry",
    "booking_inquiry",
    "order_management",
    "shipping_delivery",
    "payment_billing",
    "company_info",
    "general_ecommerce",
]


def classify(message: str) -> str:
    if not message or not message.strip():
        return "general_ecommerce"

    low = message.lower().strip()

    keyword_map = {
        "product_list": [
            "what do you sell", "products", "catalog", "what products",
            "what all", "list", "show me what", "items", " offerings",
            "range", "collections", "what do you have",
        ],
        "product_inquiry": [
            "price", "cost", "how much", "available", "stock",
            "do you have", "is it", "tell me about", "what is",
        ],
        "booking_inquiry": [
            "book", "order", "place", "buy", "purchase", "want to",
            "i need", "how to order", "how do i get", "can i get",
        ],
        "order_management": [
            "my order", "order status", "track", "where is my",
            "order id", "order number", "status of", "cancel",
        ],
        "shipping_delivery": [
            "shipping", "delivery", "ship", "courier", "dispatch",
            "how long", "when will", "delivered", "estimated",
        ],
        "payment_billing": [
            "payment", "pay", "bill", "invoice", "paid", "refund",
            "money", "online payment", "cash", "upi", "card",
        ],
        "company_info": [
            "who are you", "about", "company", "business", "your shop",
            "your store", "where are you", "address", "contact",
            "what is this", "tell me about yourself",
        ],
    }

    for intent, keywords in keyword_map.items():
        for kw in keywords:
            if kw in low:
                return intent

    return _llm_fallback(message)


def _llm_fallback(message: str) -> str:
    if not DEEPSEEK_API_KEY:
        return "general_ecommerce"
    try:
        import requests
        resp = requests.post(
            f"{DEEPSEEK_API_URL}/chat/completions",
            json={
                "model": DEEPSEEK_MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are an intent classifier for a business WhatsApp chatbot.\n"
                            f"Classify this message into ONE of: {' | '.join(_INTENTS)}\n"
                            'Reply with ONLY the intent label.'
                        ),
                    },
                    {"role": "user", "content": message},
                ],
                "max_tokens": 20,
                "temperature": 0,
            },
            headers={
                "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
                "Content-Type": "application/json",
            },
            timeout=10,
        )
        text = resp.json()["choices"][0]["message"]["content"].strip().lower()
        if text in _INTENTS:
            return text
    except Exception:
        pass
    return "general_ecommerce"
