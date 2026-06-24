import os

INSTAXBOT_PORT = int(os.getenv("INSTAXBOT_PORT", "8001"))
INSTAXBOT_HOST = os.getenv("INSTAXBOT_HOST", "0.0.0.0")

DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
DEEPSEEK_API_URL = os.getenv("DEEPSEEK_API_URL", "https://api.deepseek.com/v1")
DEEPSEEK_MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")

TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "")

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/instaxbot")
DB_NAME = os.getenv("DB_NAME", "whatsapp_bot")

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
FAISS_INDEX_PATH = os.getenv("FAISS_INDEX_PATH", "data/customers")

ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")

MAX_RAG_CHUNKS = int(os.getenv("MAX_RAG_CHUNKS", "5"))
RAG_CONFIDENCE_THRESHOLD = float(os.getenv("RAG_CONFIDENCE_THRESHOLD", "0.6"))

MAX_CONVERSATION_HISTORY = int(os.getenv("MAX_CONVERSATION_HISTORY", "4"))
