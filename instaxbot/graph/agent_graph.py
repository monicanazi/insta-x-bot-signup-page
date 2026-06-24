import json
from typing import Any, Dict, List, Optional

from instaxbot.agents.intent_classifier import classify as classify_intent
from instaxbot.agents.retriever_agent import retrieve
from instaxbot.agents.generator_agent import generate
from instaxbot.agents.web_search_agent import search_and_summarize
from instaxbot.config import RAG_CONFIDENCE_THRESHOLD, MAX_CONVERSATION_HISTORY


OFF_TOPIC_KEYWORDS = [
    "code", "programming", "python", "javascript", "java", "coding",
    "hack", "crack", "password", "login", "admin",
    "write a", "create a script", "build an app",
    "api key", "secret", "token", "bypass",
    "competitor", "compare with", "instead of",
]


def domain_guard(state: Dict[str, Any]) -> Dict[str, Any]:
    message = state.get("message", "").lower()
    for kw in OFF_TOPIC_KEYWORDS:
        if kw in message:
            return {
                **state,
                "blocked": True,
                "response": "I'm here to help with questions about our products and services. How can I assist you today?",
            }
    return {**state, "blocked": False}


def load_memory(state: Dict[str, Any]) -> Dict[str, Any]:
    history = state.get("conversation_history", [])
    if len(history) > MAX_CONVERSATION_HISTORY:
        history = history[-MAX_CONVERSATION_HISTORY:]
    return {**state, "conversation_history": history}


def intent_node(state: Dict[str, Any]) -> Dict[str, Any]:
    message = state.get("message", "")
    intent_label = classify_intent(message)
    return {**state, "intent": intent_label}


def rag_retrieve(state: Dict[str, Any]) -> Dict[str, Any]:
    message = state.get("message", "")
    key_id = state.get("key_id", "")
    results = retrieve(message, key_id=key_id)
    chunks = [r[0] for r in results]
    scores = [r[1] for r in results]
    avg_conf = sum(scores) / len(scores) if scores else 0
    return {
        **state,
        "rag_chunks": chunks,
        "rag_confidence": avg_conf,
        "rag_scores": scores,
    }


def router_node(state: Dict[str, Any]) -> Dict[str, Any]:
    conf = state.get("rag_confidence", 0)
    if conf >= RAG_CONFIDENCE_THRESHOLD:
        return {**state, "needs_web_search": False}
    return {**state, "needs_web_search": True}


def web_search_node(state: Dict[str, Any]) -> Dict[str, Any]:
    message = state.get("message", "")
    result = search_and_summarize(message)
    if result:
        chunks = state.get("rag_chunks", [])
        chunks.append(f"[Web] {result}")
        return {**state, "rag_chunks": chunks, "web_search_used": True}
    return {**state, "web_search_used": False}


def generate_node(state: Dict[str, Any]) -> Dict[str, Any]:
    message = state.get("message", "")
    chunks = state.get("rag_chunks", [])
    intent = state.get("intent", "general_ecommerce")
    history = state.get("conversation_history", [])
    answer = generate(message, chunks, intent, history)
    return {**state, "response": answer}


def save_memory(state: Dict[str, Any]) -> Dict[str, Any]:
    history = state.get("conversation_history", [])
    history.append({"role": "user", "content": state.get("message", "")})
    history.append({"role": "assistant", "content": state.get("response", "")})
    return {**state, "conversation_history": history}


def build_agent() -> Dict[str, Any]:

    def run_pipeline(state: Dict[str, Any]) -> Dict[str, Any]:
        state = domain_guard(state)
        if state.get("blocked"):
            return state
        state = load_memory(state)
        state = intent_node(state)
        state = rag_retrieve(state)
        state = router_node(state)
        if state.get("needs_web_search"):
            state = web_search_node(state)
        state = generate_node(state)
        state = save_memory(state)
        return state

    return {"run": run_pipeline}


pipeline = build_agent()


def run_query(
    message: str,
    key_id: str = "",
    conversation_history: Optional[List[Dict]] = None,
) -> Dict[str, Any]:
    state = {
        "message": message,
        "key_id": key_id,
        "conversation_history": conversation_history or [],
        "intent": "",
        "rag_chunks": [],
        "rag_confidence": 0.0,
        "rag_scores": [],
        "needs_web_search": False,
        "web_search_used": False,
        "response": "",
        "blocked": False,
    }
    result = pipeline["run"](state)
    return {
        "answer": result.get("response", ""),
        "intent": result.get("intent", "general_ecommerce"),
        "confidence": result.get("rag_confidence", 0.0),
        "rag_used": len(result.get("rag_chunks", [])) > 0,
        "web_search_used": result.get("web_search_used", False),
        "sources": result.get("rag_chunks", [])[:3],
    }
