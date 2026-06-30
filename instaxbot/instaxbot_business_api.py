#!/usr/bin/env python3
"""InstaxBot Business RAG API Server.

Run standalone::

    python instaxbot_business_api.py

Endpoints
---------
POST   /admin/keys               Create a new client API key (admin only)
POST   /chat                     Answer an Instagram DM
POST   /client/ingest            Upload a knowledge-base file
GET    /client/ingest/files      List uploaded KB files
DELETE /client/ingest/files/...  Delete a KB file
GET    /client/usage             View usage statistics
GET    /history/{user_id}        Get conversation history
GET    /dashboard                Serve the admin dashboard HTML
"""

import datetime
import hashlib
import logging
import os
import secrets
import sys
import uuid
from typing import Any, Dict, List, Optional

_here = os.path.dirname(os.path.abspath(__file__))
_parent = os.path.dirname(_here)
if _parent not in sys.path:
    sys.path.insert(0, _parent)

try:
    from dotenv import load_dotenv
    backend_env = os.path.join(os.path.dirname(_here), "backend", ".env")
    if os.path.exists(backend_env):
        load_dotenv(backend_env)
except ImportError:
    pass

import uvicorn
from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from instaxbot.graph.agent_graph import run_query
from instaxbot.memory.ingestor import ingest_file, list_namespaces

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("instaxbot_business_api")

BUSINESS_PORT = int(os.getenv("INSTAXBOT_BUSINESS_PORT", "9000"))
BUSINESS_HOST = os.getenv("INSTAXBOT_BUSINESS_HOST", "0.0.0.0")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/instaxbot")
DB_NAME = os.getenv("DB_NAME", "whatsapp_bot")
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", os.getenv("YOWHATS_ADMIN_KEY", ""))

app = FastAPI(
    title="InstaxBot Business RAG API",
    description="Business-facing RAG API for Instagram DM automation",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Helpers ──────────────────────────────────────


def _mask_key(key: str) -> str:
    if len(key) <= 12:
        return key[:4] + "****"
    return key[:12] + "****"


def _rag_band(confidence: float) -> str:
    if confidence >= 0.8:
        return "high"
    if confidence >= 0.5:
        return "medium"
    return "low"


def _get_db():
    from pymongo import MongoClient
    client = MongoClient(MONGO_URI)
    return client[DB_NAME], client


def _require_admin(x_api_key: Optional[str] = Header(None)):
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing X-API-Key header")
    if x_api_key != ADMIN_API_KEY:
        raise HTTPException(status_code=403, detail="Invalid admin key")
    return x_api_key


def _require_client(x_api_key: Optional[str]):
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing X-API-Key header")
    if not x_api_key.startswith("ywk_live_"):
        raise HTTPException(status_code=401, detail="Invalid API key format")
    hashed = hashlib.sha256(x_api_key.encode()).hexdigest()
    db, c = _get_db()
    try:
        doc = db["api_keys"].find_one({"hashed_key": hashed, "active": True})
    finally:
        c.close()
    if not doc:
        raise HTTPException(status_code=401, detail="Invalid or inactive API key")
    return {
        "key_id": doc["key_id"],
        "client_key": x_api_key,
        "label": doc.get("label", ""),
    }


def _track_query(client_key: str, duration_ms: float):
    try:
        db, c = _get_db()
        today = datetime.date.today().isoformat()
        db["client_usage"].update_one(
            {"client_key": client_key, "date": today},
            {
                "$inc": {"query_count": 1, "total_ms": duration_ms},
                "$setOnInsert": {"date": today},
            },
            upsert=True,
        )
        c.close()
    except Exception as e:
        logger.warning(f"Failed to track usage: {e}")


def _get_or_create_namespace(key_id: str):
    try:
        db, c = _get_db()
        coll = db["customer_namespaces"]
        existing = coll.find_one({"key_id": key_id})
        if not existing:
            coll.insert_one({
                "key_id": key_id,
                "tenant_id": "",
                "instagram_username": "",
                "display_name": "",
                "created_at": datetime.datetime.utcnow().isoformat(),
            })
        c.close()
    except Exception as e:
        logger.warning(f"Could not upsert namespace for {key_id}: {e}")


def _get_conversation_history(key_id: str, sender_id: str, limit: int = 10):
    try:
        db, c = _get_db()
        coll = db["conversations"]
        docs = (
            coll.find({"key_id": key_id, "sender_id": sender_id})
            .sort("timestamp", -1)
            .limit(limit)
        )
        messages = []
        for d in reversed(list(docs)):
            messages.append({"role": "user", "content": d.get("message", ""), "timestamp": d.get("timestamp")})
            if d.get("response"):
                messages.append({"role": "assistant", "content": d["response"], "timestamp": d.get("timestamp")})
        c.close()
        return messages
    except Exception as e:
        logger.warning(f"Could not load conversation history: {e}")
        return []


def _save_conversation(key_id: str, sender_id: str, message: str, response: str):
    try:
        db, c = _get_db()
        coll = db["conversations"]
        coll.insert_one({
            "key_id": key_id,
            "sender_id": sender_id,
            "message": message,
            "response": response,
            "timestamp": datetime.datetime.utcnow(),
        })
        c.close()
    except Exception as e:
        logger.warning(f"Could not save conversation: {e}")


# ── Health ───────────────────────────────────────


@app.get("/health")
async def health():
    return {"status": "ok", "service": "instaxbot-business-api"}


# ── Admin: Create Client Key ──────────────────────


@app.post("/admin/keys")
async def create_client_key(
    body: dict,
    x_api_key: Optional[str] = Header(None),
):
    _require_admin(x_api_key)

    role = body.get("role", "client")
    label = body.get("label", "")
    metadata = body.get("metadata", {})

    raw_key = "ywk_live_" + secrets.token_hex(24)
    key_id = str(uuid.uuid4())
    hashed = hashlib.sha256(raw_key.encode()).hexdigest()

    db, c = _get_db()
    try:
        db["api_keys"].insert_one({
            "key_id": key_id,
            "hashed_key": hashed,
            "prefix": "ywk_live",
            "role": role,
            "label": label,
            "metadata": metadata,
            "active": True,
            "created_at": datetime.datetime.utcnow(),
        })
    finally:
        c.close()

    logger.info(f"Created API key key_id={key_id} role={role} label={label}")
    return {
        "key": raw_key,
        "key_id": key_id,
        "role": role,
        "label": label,
    }


# ── Chat ─────────────────────────────────────────


@app.post("/chat")
async def chat(
    body: dict,
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    key_id = client_info["key_id"]
    client_key = client_info["client_key"]

    user_id = body.get("user_id", "")
    message = body.get("message", "")

    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")
    if not message:
        return {
            "answer": "Hello! How can I help you today?",
            "intent": "greeting",
            "rag_band": "high",
            "session_id": str(uuid.uuid4()),
            "key_prefix": _mask_key(client_key),
        }

    _get_or_create_namespace(key_id)

    t0 = datetime.datetime.utcnow()
    result = run_query(message, key_id=key_id, conversation_history=[])
    elapsed = (datetime.datetime.utcnow() - t0).total_seconds() * 1000

    _save_conversation(key_id, user_id, message, result["answer"])

    _track_query(client_key, elapsed)

    return {
        "answer": result["answer"],
        "intent": result.get("intent", "general_ecommerce"),
        "rag_band": _rag_band(result.get("confidence", 0)),
        "session_id": str(uuid.uuid4()),
        "key_prefix": _mask_key(client_key),
    }


# ── Ingestion ────────────────────────────────────


@app.post("/client/ingest")
async def ingest_file_endpoint(
    file: UploadFile = File(...),
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    key_id = client_info["key_id"]

    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="file is required")

    try:
        content = await file.read()
        text = content.decode("utf-8", errors="replace")
    except Exception:
        try:
            content = await file.read()
            import tempfile
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=file.filename)
            tmp.write(content)
            tmp.close()
            try:
                from pypdf import PdfReader
                reader = PdfReader(tmp.name)
                text = "\n".join(page.extract_text() or "" for page in reader.pages)
            except Exception:
                try:
                    from docx import Document
                    doc = Document(tmp.name)
                    text = "\n".join(p.text for p in doc.paragraphs)
                except Exception:
                    text = content.decode("utf-8", errors="replace")
            os.unlink(tmp.name)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Could not read file: {e}")

    _get_or_create_namespace(key_id)
    result = ingest_file(key_id, text, file.filename)

    return {
        "status": "ok",
        "chunks": result.get("chunks", 0),
        "key_id": key_id,
    }


@app.get("/client/ingest/files")
async def list_ingested_files(
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    key_id = client_info["key_id"]

    namespaces = list_namespaces()
    files = []
    if key_id in namespaces:
        files.append({
            "filename": f"{key_id}_kb",
            "namespace": key_id,
        })
    return {"files": files}


@app.delete("/client/ingest/files/{filename:path}")
async def delete_ingested_file(
    filename: str,
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    key_id = client_info["key_id"]

    from instaxbot.memory.ingestor import delete_namespace
    delete_namespace(key_id)
    return {"status": "deleted", "filename": filename, "key_id": key_id}


# ── Usage ────────────────────────────────────────


@app.get("/client/usage")
async def client_usage(
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    client_key = client_info["client_key"]

    try:
        db, c = _get_db()
        pipeline = [
            {"$match": {"client_key": client_key}},
            {
                "$group": {
                    "_id": None,
                    "total_queries": {"$sum": "$query_count"},
                    "total_ms": {"$sum": "$total_ms"},
                }
            },
        ]
        results = list(db["client_usage"].aggregate(pipeline))
        c.close()
        if results:
            r = results[0]
            total_q = r["total_queries"]
            avg_ms = round(r["total_ms"] / total_q, 2) if total_q else 0
        else:
            total_q = 0
            avg_ms = 0
    except Exception as e:
        logger.warning(f"Usage query failed: {e}")
        total_q = 0
        avg_ms = 0

    return {
        "total_queries": total_q,
        "avg_response_ms": avg_ms,
    }


# ── Conversation history ─────────────────────────


@app.get("/history/{user_id}")
async def conversation_history(
    user_id: str,
    limit: int = Query(10, ge=1, le=100),
    x_api_key: Optional[str] = Header(None),
):
    client_info = _require_client(x_api_key)
    key_id = client_info["key_id"]

    messages = _get_conversation_history(key_id, user_id, limit=limit)
    return {"messages": messages, "user_id": user_id}


# ── Dashboard HTML ───────────────────────────────

_DASHBOARD_HTML: Optional[str] = None


def _load_dashboard() -> str:
    global _DASHBOARD_HTML
    if _DASHBOARD_HTML is not None:
        return _DASHBOARD_HTML
    html_path = os.path.join(os.path.dirname(__file__), "instaxbot_business_dashboard.html")
    if os.path.exists(html_path):
        with open(html_path, encoding="utf-8") as f:
            _DASHBOARD_HTML = f.read()
    else:
        _DASHBOARD_HTML = "<html><body><h1>Dashboard not found</h1></body></html>"
    return _DASHBOARD_HTML


@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard():
    return _load_dashboard()


# ── Run ──────────────────────────────────────────


def main():
    logger.info(f"Starting InstaxBot Business API on {BUSINESS_HOST}:{BUSINESS_PORT}")
    uvicorn.run(
        "instaxbot.instaxbot_business_api:app",
        host=BUSINESS_HOST,
        port=BUSINESS_PORT,
        reload=False,
    )


if __name__ == "__main__":
    main()
