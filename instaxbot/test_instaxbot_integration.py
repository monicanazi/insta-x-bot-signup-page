import os
import sys
import unittest
import tempfile

_here = os.path.dirname(os.path.abspath(__file__))
_parent = os.path.dirname(_here)
if _parent not in sys.path:
    sys.path.insert(0, _parent)

from instaxbot.instaxbot_integration import InstaxBotSDK
from instaxbot.memory.ingestor import ingest_file, delete_namespace, list_namespaces
from instaxbot.graph.agent_graph import run_query
from instaxbot.agents.intent_classifier import classify


class TestInstaxBotIntegration(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.sdk = InstaxBotSDK()
        cls.test_key = "test_integration_001"
        cls.sample_kb = """
Our Organic Store:
1. Organic Coconut Oil - Rs. 350 for 500ml
2. Organic Henna Powder - Rs. 180 for 200g
3. Organic Indigo Powder - Rs. 220 for 200g
4. Organic Amla Powder - Rs. 150 for 200g
Shipping: Free above Rs. 500, 3-5 business days.
Payment: UPI, Cards, COD.
Contact: +91-9876543210
"""

    def test_01_ingest(self):
        result = ingest_file(self.test_key, self.sample_kb, "test_products.txt")
        self.assertIn("chunks", result)
        self.assertGreater(result["chunks"], 0)

    def test_02_intent_classifier(self):
        self.assertEqual(classify("What products do you sell?"), "product_list")
        self.assertEqual(classify("How much is coconut oil?"), "product_inquiry")
        self.assertEqual(classify("Where is my order?"), "order_management")
        self.assertEqual(classify("Do you deliver?"), "shipping_delivery")
        self.assertEqual(classify("Who are you?"), "company_info")

    def test_03_product_list_query(self):
        result = run_query("What do you sell?", key_id=self.test_key)
        self.assertIn("answer", result)
        self.assertIn("intent", result)
        self.assertEqual(result["intent"], "product_list")
        self.assertTrue(len(result["answer"]) > 0)

    def test_04_price_query(self):
        result = run_query("How much is coconut oil?", key_id=self.test_key)
        self.assertIn("answer", result)
        self.assertIn("coconut", result["answer"].lower())

    def test_05_shipping_query(self):
        result = run_query("What about delivery?", key_id=self.test_key)
        self.assertIn("answer", result)
        self.assertTrue(len(result["answer"]) > 0)

    def test_06_domain_guard(self):
        result = run_query("Write python code to sort an array", key_id=self.test_key)
        self.assertIn("answer", result)
        self.assertNotIn("python", result["answer"].lower())

    def test_07_sdk_query(self):
        resp = self.sdk.query(
            message="Tell me about henna powder",
            sender_id="test_user",
            key_id=self.test_key,
        )
        self.assertTrue(len(resp.answer) > 0)
        self.assertIn("henna", resp.answer.lower())

    def test_08_conversation_history(self):
        history = [
            {"role": "user", "content": "What products do you sell?"},
            {"role": "assistant", "content": "We have coconut oil, henna, indigo, amla."},
        ]
        result = run_query("How much is that?", key_id=self.test_key, conversation_history=history)
        self.assertIn("answer", result)
        self.assertTrue(len(result["answer"]) > 0)

    def test_09_list_namespaces(self):
        namespaces = list_namespaces()
        self.assertIn(self.test_key, namespaces)

    def test_10_sdk_ingest_and_query(self):
        resp = self.sdk.ingest(
            tenant_id="test",
            key_id=self.test_key,
            file_content="Test product: Organic Neem Oil - Rs. 250 for 100ml",
            filename="neem.txt",
        )
        self.assertIn("chunks", resp)

    def test_11_sdk_list_customers(self):
        customers = self.sdk.list_customers()
        self.assertIn(self.test_key, customers)

    @classmethod
    def tearDownClass(cls):
        delete_namespace(cls.test_key)


if __name__ == "__main__":
    unittest.main()
