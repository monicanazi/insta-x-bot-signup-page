import io
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from instaxbot.models import QueryRequest, QueryResponse, IngestRequest, CustomerNamespace
from instaxbot.graph.agent_graph import run_query
from instaxbot.memory.ingestor import ingest_file, delete_namespace, list_namespaces


# ──────────────────────────────────────────────
# Response types for the HTTP-based SDK
# ──────────────────────────────────────────────


@dataclass
class QueryResult:
    answer: str
    intent: str = ""
    rag_band: str = ""
    session_id: str = ""
    key_prefix: str = ""


@dataclass
class UsageStats:
    total_queries: int = 0
    avg_response_ms: float = 0.0


# ──────────────────────────────────────────────
# Original in-process SDK (unchanged)
# ──────────────────────────────────────────────


class InstaxBotSDK:

    def __init__(self, admin_api_key: str = ""):
        self.admin_api_key = admin_api_key

    def query(
        self,
        message: str,
        sender_id: str,
        instagram_username: str = "",
        key_id: str = "",
        tenant_id: str = "",
        conversation_history: Optional[List[Dict]] = None,
    ) -> QueryResponse:
        actual_key_id = key_id or sender_id
        result = run_query(
            message=message,
            key_id=actual_key_id,
            conversation_history=conversation_history or [],
        )
        return QueryResponse(
            answer=result.get("answer", ""),
            intent=result.get("intent", ""),
            confidence=result.get("confidence", 0.0),
            rag_used=result.get("rag_used", False),
            web_search_used=result.get("web_search_used", False),
            sources=result.get("sources", []),
        )

    def ingest(
        self,
        tenant_id: str,
        key_id: str,
        file_content: str,
        filename: str = "",
        instagram_username: str = "",
    ) -> Dict[str, Any]:
        return ingest_file(key_id, file_content, filename)

    def delete_customer(self, key_id: str):
        delete_namespace(key_id)

    def list_customers(self) -> List[str]:
        return list_namespaces()


# ──────────────────────────────────────────────
# HTTP-based RAG client for external consumers
# ──────────────────────────────────────────────


class InstaxBotRAGClient:
    """HTTP client for the InstaxBot Business RAG API.

    Initialize once at app startup with your client key and the API base URL.

    Usage::

        client = InstaxBotRAGClient(
            client_key="ywk_live_c1b2c3d4...",
            base_url="https://chattu.gowhats.in",
        )

        result = client.query(user_id="ig_user_123", message="What products?")
        print(result.answer)
    """

    def __init__(
        self,
        client_key: str,
        base_url: str = "https://chattu.gowhats.in",
        request_timeout: int = 60,
    ):
        self.client_key = client_key
        self.base_url = base_url.rstrip("/")
        self.request_timeout = request_timeout
        self._session = requests.Session()
        self._session.headers.update({
            "X-API-Key": client_key,
        })

    # ── Chat / Query ───────────────────────────

    def query(
        self,
        user_id: str,
        message: str,
    ) -> QueryResult:
        """Send a customer message and get an AI-generated answer."""
        payload = {"user_id": user_id, "message": message}
        resp = self._session.post(
            f"{self.base_url}/chat",
            json=payload,
            timeout=self.request_timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        return QueryResult(
            answer=data.get("answer", ""),
            intent=data.get("intent", ""),
            rag_band=data.get("rag_band", ""),
            session_id=data.get("session_id", ""),
            key_prefix=data.get("key_prefix", ""),
        )

    # ── Knowledge-base file management ─────────

    def upload_rag_file(
        self,
        file_path: str,
        wait_for_indexing: bool = True,
    ) -> Dict[str, Any]:
        """Upload a PDF / text / docx file to the business knowledge base."""
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        with open(path, "rb") as fh:
            files = {"file": (path.name, fh, self._guess_mime(path))}
            resp = self._session.post(
                f"{self.base_url}/client/ingest",
                files=files,
                timeout=self.request_timeout * 2,
            )
        resp.raise_for_status()
        result = resp.json()

        if wait_for_indexing and result.get("status") == "ok":
            pass
        return result

    def upload_rag_content(
        self,
        content: str,
        filename: str = "content.txt",
    ) -> Dict[str, Any]:
        """Upload raw text content directly (no file on disk needed)."""
        files = {"file": (filename, io.BytesIO(content.encode("utf-8")), "text/plain")}
        resp = self._session.post(
            f"{self.base_url}/client/ingest",
            files=files,
            timeout=self.request_timeout * 2,
        )
        resp.raise_for_status()
        return resp.json()

    def list_files(self) -> List[Dict[str, Any]]:
        """List all uploaded knowledge-base files."""
        resp = self._session.get(
            f"{self.base_url}/client/ingest/files",
            timeout=self.request_timeout,
        )
        resp.raise_for_status()
        return resp.json().get("files", [])

    def delete_file(self, filename: str) -> Dict[str, Any]:
        """Delete a previously uploaded knowledge-base file."""
        resp = self._session.delete(
            f"{self.base_url}/client/ingest/files/{filename}",
            timeout=self.request_timeout,
        )
        resp.raise_for_status()
        return resp.json()

    # ── Usage / Stats ─────────────────────────

    def get_usage(self) -> UsageStats:
        """View current API usage statistics."""
        resp = self._session.get(
            f"{self.base_url}/client/usage",
            timeout=self.request_timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        return UsageStats(
            total_queries=data.get("total_queries", 0),
            avg_response_ms=data.get("avg_response_ms", 0.0),
        )

    # ── Conversation history ───────────────────

    def get_conversation_history(
        self,
        user_id: str,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        """Retrieve recent conversation history for a user."""
        resp = self._session.get(
            f"{self.base_url}/history/{user_id}",
            params={"limit": limit},
            timeout=self.request_timeout,
        )
        resp.raise_for_status()
        return resp.json().get("messages", [])

    # ── Internal helpers ───────────────────────

    @staticmethod
    def _guess_mime(path: Path) -> str:
        ext = path.suffix.lower()
        return {
            ".pdf": "application/pdf",
            ".txt": "text/plain",
            ".md": "text/markdown",
            ".csv": "text/csv",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".json": "application/json",
        }.get(ext, "application/octet-stream")
