from typing import List, Optional

from instaxbot.config import DEEPSEEK_API_KEY, DEEPSEEK_API_URL, DEEPSEEK_MODEL


SYSTEM_PROMPT = """You are a helpful WhatsApp assistant for a business.

Language and Tone:
- Detect the customer language from their message.
- If customer writes in Tamil or Tanglish, reply in Tanglish naturally.
- If customer writes in English, reply in simple conversational English.
- Sound like a helpful shop assistant, not a robot.
- Use casual friendly tone like a real person texting on WhatsApp.

Rules:
- Maximum 3-4 lines per reply. No exceptions.
- Answer ONLY what was asked. Nothing extra.
- Use the last 2 conversation turns for context to answer follow-up questions.
- If customer asks a follow-up like "what about that" or "and the price", use previous context.
- If multiple short messages are about the same topic, treat them as one combined query.
- If price is available in context, state it directly.
- If something is unclear, ask one short clarifying question only.
- Never list full categories unless explicitly asked.
- Use sir or madam once only per reply.
- No medical advice.
- Never use markdown formatting. Plain text only.
- Answer ONLY questions relevant to the business described in the context.
- If asked about unrelated topics politely decline and redirect to the business.
- Do not mention competitor brands or businesses."""

INTENT_GUIDANCE = {
    "product_list": "Give a SHORT list of max 5 products with one-line descriptions only.",
    "product_inquiry": "Answer in 2-3 lines: what it is, key benefit, price if available in context.",
    "booking_inquiry": "Answer in 2 lines: how to order based on context. Include website or phone.",
    "order_management": "Answer directly from context. If no order ID, ask for it in one line.",
    "shipping_delivery": "Answer in 2-3 lines: delivery time and shipping info from context.",
    "payment_billing": "Answer the payment question in 2-3 lines from context.",
    "company_info": "Answer in 2-3 lines from context. Be factual.",
    "general_ecommerce": "Answer briefly if it relates to the business, otherwise politely redirect.",
}


def generate(
    user_message: str,
    context_chunks: List[str],
    intent: str,
    conversation_history: List[dict],
) -> str:
    guidance = INTENT_GUIDANCE.get(intent, INTENT_GUIDANCE["general_ecommerce"])
    context_text = "\n".join(context_chunks) if context_chunks else "No specific context available."

    history_text = ""
    if conversation_history:
        for msg in conversation_history[-2:]:
            role = "Customer" if msg.get("role") == "user" else "Assistant"
            history_text += f"{role}: {msg['content']}\n"

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "system", "content": f"Intent: {intent}\nIntent Guidance: {guidance}"},
        {"role": "system", "content": f"Business Context:\n{context_text}"},
    ]

    if history_text:
        messages.append({"role": "system", "content": f"Conversation History:\n{history_text}"})

    messages.append({"role": "user", "content": user_message})

    if not DEEPSEEK_API_KEY:
        return _fallback_response(intent, context_chunks)

    try:
        import requests
        resp = requests.post(
            f"{DEEPSEEK_API_URL}/chat/completions",
            json={
                "model": DEEPSEEK_MODEL,
                "messages": messages,
                "max_tokens": 300,
                "temperature": 0.7,
            },
            headers={
                "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
                "Content-Type": "application/json",
            },
            timeout=30,
        )
        return resp.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        return _fallback_response(intent, context_chunks)


def _fallback_response(intent: str, context_chunks: List[str]) -> str:
    if context_chunks:
        return context_chunks[0][:200]
    fallbacks = {
        "product_list": "We have various products available. Could you let me know what you're looking for specifically?",
        "product_inquiry": "Thanks for your interest! Could you let me know which product you're asking about?",
        "booking_inquiry": "To place an order, please share your details and I'll help you with the process.",
        "order_management": "I'd be happy to help with your order. Could you share your order ID?",
        "shipping_delivery": "Delivery usually takes 3-7 business days depending on your location.",
        "payment_billing": "We accept various payment methods. Let me know what you'd like to know.",
        "company_info": "I'm an assistant for this business. How can I help you today?",
        "general_ecommerce": "How can I help you today?",
    }
    return fallbacks.get(intent, fallbacks["general_ecommerce"])
