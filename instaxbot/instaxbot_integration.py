from typing import List, Optional, Dict, Any, Tuple

from instaxbot.models import QueryRequest, QueryResponse, IngestRequest, CustomerNamespace
from instaxbot.graph.agent_graph import run_query
from instaxbot.memory.ingestor import ingest_file, delete_namespace, list_namespaces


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
