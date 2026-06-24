import os
import sys

_here = os.path.dirname(os.path.abspath(__file__))
_parent = os.path.dirname(_here)
if _parent not in sys.path:
    sys.path.insert(0, _parent)

from instaxbot.instaxbot_integration import InstaxBotSDK


def main():
    api_key = os.getenv("ADMIN_API_KEY", "")
    sdk = InstaxBotSDK(admin_api_key=api_key)

    print("=" * 60)
    print("InstaxBot RAG Pipeline - Example Usage")
    print("=" * 60)

    test_key_id = "demo_shop_1"

    sample_content = """
Welcome to Our Organic Store!

We sell high-quality organic products:
1. Organic Coconut Oil - Rs. 350 for 500ml. Cold-pressed and chemical-free.
2. Organic Henna Powder - Rs. 180 for 200g. Natural hair color.
3. Organic Indigo Powder - Rs. 220 for 200g. Natural hair darkener.
4. Organic Amla Powder - Rs. 150 for 200g. Hair growth booster.
5. Organic Curry Leaf Powder - Rs. 120 for 100g. Natural hair conditioner.

Shipping: Free delivery for orders above Rs. 500. Delivery takes 3-5 business days.
Payment: UPI, Credit/Debit cards, Net Banking, and Cash on Delivery.
Contact: Call us at +91-9876543210 or visit our store.
"""

    print("\n1. Ingesting sample knowledge base...")
    result = sdk.ingest(
        tenant_id="demo",
        key_id=test_key_id,
        file_content=sample_content,
        filename="products.txt",
    )
    print(f"   Ingested: {result}")

    queries = [
        "What products do you sell?",
        "Tell me about coconut oil",
        "How much is henna powder?",
        "How do I place an order?",
        "What about delivery?",
    ]

    history = []
    for q in queries:
        print(f"\n2. Query: \"{q}\"")
        resp = sdk.query(
            message=q,
            sender_id="test_user_123",
            instagram_username="@demo_shop",
            key_id=test_key_id,
            conversation_history=history,
        )
        print(f"   Answer: {resp.answer}")
        print(f"   Intent: {resp.intent}")
        print(f"   RAG: {resp.rag_used}")
        history.append({"role": "user", "content": q})
        history.append({"role": "assistant", "content": resp.answer})

    print("\n3. Listing customers...")
    customers = sdk.list_customers()
    print(f"   FAISS namespaces: {customers}")

    print("\n4. Cleaning up...")
    sdk.delete_customer(test_key_id)
    print(f"   Deleted {test_key_id}")

    print("\n" + "=" * 60)
    print("Example complete!")
    print("=" * 60)


if __name__ == "__main__":
    main()
