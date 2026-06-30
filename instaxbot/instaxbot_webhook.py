import logging
import os
import sys

# Safely load environment variables from backend .env
try:
    from dotenv import load_dotenv
    _here = os.path.dirname(os.path.abspath(__file__))
    backend_env = os.path.join(os.path.dirname(_here), "backend", ".env")
    if os.path.exists(backend_env):
        load_dotenv(backend_env)
        print(f"Loaded environment variables from {backend_env}")
except ImportError:
    pass

_here = os.path.dirname(os.path.abspath(__file__))
_parent = os.path.dirname(_here)
if _parent not in sys.path:
    sys.path.insert(0, _parent)

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from instaxbot.config import INSTAXBOT_PORT, INSTAXBOT_HOST
from instaxbot.routers.instaxbot_webhook_router import router as webhook_router
from instaxbot.routers.instaxbot_admin_router import router as admin_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="InstaxBot RAG Pipeline",
    description="Standalone RAG pipeline for InstaxBot WhatsApp integration",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(webhook_router)
app.include_router(admin_router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "instaxbot-rag"}


def main():
    logger.info(f"Starting InstaxBot RAG pipeline on {INSTAXBOT_HOST}:{INSTAXBOT_PORT}")
    uvicorn.run(
        "instaxbot.instaxbot_webhook:app",
        host=INSTAXBOT_HOST,
        port=INSTAXBOT_PORT,
        reload=False,
    )


if __name__ == "__main__":
    main()
