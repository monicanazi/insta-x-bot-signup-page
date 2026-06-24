import json
import logging
import os
import tempfile
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, Depends, Header

from instaxbot.graph.agent_graph import run_query
from instaxbot.memory.ingestor import ingest_file
from instaxbot.config import ADMIN_API_KEY

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/webhookroute", tags=["instaxbot-webhook"])


def verify_admin_key(x_api_key: Optional[str] = Header(None)):
    if ADMIN_API_KEY:
        if not x_api_key or x_api_key != ADMIN_API_KEY:
            raise HTTPException(status_code=401, detail="Invalid or missing API key")
    return x_api_key


def _get_or_create_namespace(key_id: str, instagram_username: str, tenant_id: str = ""):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["customer_namespaces"]
        existing = coll.find_one({"key_id": key_id})
        if not existing:
            coll.insert_one({
                "key_id": key_id,
                "tenant_id": tenant_id,
                "instagram_username": instagram_username,
                "display_name": "",
                "created_at": None,
            })
        client.close()
    except Exception as e:
        logger.warning(f"Could not upsert namespace for {key_id}: {e}")


def _get_conversation_history(key_id: str, sender_id: str, limit: int = 4):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["conversations"]
        docs = (
            coll.find({"key_id": key_id, "sender_id": sender_id})
            .sort("timestamp", -1)
            .limit(limit)
        )
        history = []
        for d in reversed(list(docs)):
            history.append({"role": "user", "content": d.get("message", "")})
            if d.get("response"):
                history.append({"role": "assistant", "content": d["response"]})
        client.close()
        return history
    except Exception as e:
        logger.warning(f"Could not load conversation history: {e}")
        return []


def _save_conversation(key_id: str, sender_id: str, message: str, response: str):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        import datetime
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["conversations"]
        coll.insert_one({
            "key_id": key_id,
            "sender_id": sender_id,
            "message": message,
            "response": response,
            "timestamp": datetime.datetime.utcnow(),
        })
        client.close()
    except Exception as e:
        logger.warning(f"Could not save conversation: {e}")


@router.post("/webhook")
async def webhook(
    instagram_username: str = Form(""),
    message: str = Form(""),
    sender_id: str = Form(""),
    tenant_id: str = Form(""),
    key_id: str = Form(""),
    file: Optional[UploadFile] = File(None),
    x_api_key: Optional[str] = Header(None),
):
    actual_key_id = key_id or sender_id or f"ig_{instagram_username}" if instagram_username else sender_id

    _get_or_create_namespace(actual_key_id, instagram_username, tenant_id)

    if file and file.filename:
        try:
            content = await file.read()
            text = content.decode("utf-8", errors="replace")
            result = ingest_file(actual_key_id, text, file.filename)
            logger.info(f"Ingested file {file.filename}: {result}")
        except Exception as e:
            logger.error(f"File ingestion failed: {e}")

    if not message:
        return {"answer": "Hello! How can I help you today?", "intent": "greeting", "rag_used": False}

    history = _get_conversation_history(actual_key_id, sender_id)
    result = run_query(message, key_id=actual_key_id, conversation_history=history)
    _save_conversation(actual_key_id, sender_id, message, result["answer"])

    return {
        "answer": result["answer"],
        "intent": result["intent"],
        "confidence": result["confidence"],
        "rag_used": result["rag_used"],
        "web_search_used": result["web_search_used"],
    }
