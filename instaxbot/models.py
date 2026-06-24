from dataclasses import dataclass, field
from typing import Optional


@dataclass
class CustomerNamespace:
    key_id: str
    tenant_id: str
    instagram_username: str
    display_name: str = ""
    created_at: Optional[str] = None


@dataclass
class ChatMessage:
    role: str
    content: str


@dataclass
class QueryRequest:
    message: str
    sender_id: str
    instagram_username: str = ""
    key_id: str = ""
    tenant_id: str = ""


@dataclass
class QueryResponse:
    answer: str
    intent: str = ""
    confidence: float = 0.0
    sources: list = field(default_factory=list)
    rag_used: bool = False
    web_search_used: bool = False


@dataclass
class IngestRequest:
    tenant_id: str
    key_id: str
    file_content: str
    filename: str = ""
    instagram_username: str = ""


@dataclass
class IntentResult:
    intent: str
    confidence: float = 0.0
