import json
import logging
import os
import tempfile
import datetime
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


# ── WORKFLOW ENGINE RUNTIME HELPERS ───────────────────────────────────────────

def _get_active_session(sender_id: str):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["workflow_sessions"]
        sess = coll.find_one({"sender_id": sender_id, "active": True})
        client.close()
        return sess
    except Exception as e:
        logger.warning(f"Could not read workflow session: {e}")
        return None


def _create_session(sender_id: str, workflow_id, current_node_id: str, variables: dict):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["workflow_sessions"]
        coll.update_many({"sender_id": sender_id}, {"$set": {"active": False}})
        coll.insert_one({
            "sender_id": sender_id,
            "workflow_id": workflow_id,
            "current_node_id": current_node_id,
            "variables": variables,
            "active": True,
            "updated_at": datetime.datetime.utcnow()
        })
        client.close()
    except Exception as e:
        logger.warning(f"Could not create workflow session: {e}")


def _update_session(session_id, current_node_id: str, variables: dict, active: bool = True):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["workflow_sessions"]
        coll.update_one({"_id": session_id}, {
            "$set": {
                "current_node_id": current_node_id,
                "variables": variables,
                "active": active,
                "updated_at": datetime.datetime.utcnow()
            }
        })
        client.close()
    except Exception as e:
        logger.warning(f"Could not update workflow session: {e}")


def _check_workflow_trigger(message: str, tenant_id: str):
    logger.info(f"Checking workflow trigger for message: '{message}' (tenant: {tenant_id})")
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["workflows"]
        flows = list(coll.find({"tenentId": tenant_id, "status": "published"}))
        logger.info(f"Found {len(flows)} active published workflows for tenant {tenant_id}")
        
        for flow in flows:
            nodes = flow.get("visualLayout", {}).get("nodes", [])
            for node in nodes:
                if node.get("type") == "TriggerNode":
                    config = node.get("data", {}).get("config", {})
                    keywords = config.get("keywords", "")
                    enable_regex = config.get("enableRegex", False)
                    regex_pattern = config.get("regexPattern", "")
                    
                    # Regex match check
                    if enable_regex and regex_pattern:
                        import re
                        try:
                            if re.search(regex_pattern, message, re.IGNORECASE):
                                logger.info(f"Regex Matched! Workflow: '{flow['name']}' (Regex: {regex_pattern})")
                                client.close()
                                return flow, node
                        except Exception as re_err:
                            logger.warning(f"Regex match failed: {re_err}")
                            
                    # Keyword match check
                    trigger_words = [w.strip().lower() for w in keywords.split(",") if w.strip()]
                    if message.strip().lower() in trigger_words:
                        logger.info(f"Keyword Matched! Workflow: '{flow['name']}' (Keyword: {message})")
                        client.close()
                        return flow, node
        client.close()
    except Exception as e:
        logger.warning(f"Error checking workflow triggers: {e}")
    return None, None


def _execute_workflow_step(flow, current_node_id: str, message: str, variables: dict):
    nodes = flow.get("visualLayout", {}).get("nodes", [])
    edges = flow.get("visualLayout", {}).get("edges", [])

    current_node = next((n for n in nodes if n["id"] == current_node_id), None)
    if not current_node:
        return "Workflow state error. Reverting to agent chat.", False, None, variables

    # If currently at a ScreenNode, save user's input reply into variables mapping
    if current_node.get("type") == "ScreenNode":
        config = current_node.get("data", {}).get("config", {})
        fields = config.get("children", [])
        for field in fields:
            f_name = field.get("name")
            if f_name and f_name not in variables:
                variables[f_name] = message
                break

    # Locate next linked visual edge
    next_edge = next((e for e in edges if e["source"] == current_node_id), None)
    if not next_edge:
        return None, False, None, variables

    next_node_id = next_edge["target"]
    next_node = next((n for n in nodes if n["id"] == next_node_id), None)

    if not next_node:
        return None, False, None, variables

    # Step transition routing evaluation
    if next_node.get("type") == "ScreenNode":
        config = next_node.get("data", {}).get("config", {})
        title = config.get("title", next_node.get("data", {}).get("label", "Screen"))
        fields = config.get("children", [])
        if not fields:
            # Simple text message screen (e.g. Thanks Note)
            return title, True, next_node_id, variables
        field_prompt = "\n".join([f"- {f.get('label', f.get('text', 'Input'))}" for f in fields])
        response_text = f"**{title}**\nPlease reply with the following details:\n{field_prompt}"
        return response_text, True, next_node_id, variables

    elif next_node.get("type") == "ApiNode":
        api_config = next_node.get("data", {}).get("config", {})
        url = api_config.get("url", "")
        method = api_config.get("method", "POST")
        if url:
            try:
                import requests
                logger.info(f"Executing workflow API endpoint: {url} ({method})")
                if method.upper() == "POST":
                    res = requests.post(url, json=variables, timeout=5)
                else:
                    res = requests.get(url, params=variables, timeout=5)
                if res.status_code < 300:
                    try:
                        res_json = res.json()
                        if isinstance(res_json, dict):
                            variables.update(res_json)
                    except Exception:
                        pass
            except Exception as e:
                logger.warning(f"Workflow API call failed: {e}")
        # Proceed straight to next step
        return _execute_workflow_step(flow, next_node_id, message, variables)

    elif next_node.get("type") == "RouterNode":
        router_config = next_node.get("data", {}).get("config", {})
        conditions = router_config.get("conditions", [])
        matched = False
        if conditions:
            cond = conditions[0]
            var = cond.get("variable")
            val = cond.get("value")
            op = cond.get("operator", "==")
            if var in variables:
                user_val = str(variables[var])
                if op == "==":
                    matched = user_val == str(val)
                elif op == "!=":
                    matched = user_val != str(val)
                elif op == ">":
                    try: matched = float(user_val) > float(val)
                    except: matched = user_val > str(val)
                elif op == "<":
                    try: matched = float(user_val) < float(val)
                    except: matched = user_val < str(val)

        # Look for matching YES/NO edge based on evaluation
        target_handle = "router-yes" if matched else "router-no"
        branch_edge = next((e for e in edges if e["source"] == next_node_id and e.get("sourceHandle") == target_handle), None)
        if not branch_edge:
            branch_edge = next((e for e in edges if e["source"] == next_node_id), None)
            
        if branch_edge:
            return _execute_workflow_step(flow, branch_edge["target"], message, variables)

    return None, False, None, variables


# ── MAIN WEBHOOK ROUTE ────────────────────────────────────────────────────────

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

    # Resolve active tenant context ID
    resolved_tenant_id = tenant_id
    if not resolved_tenant_id:
        try:
            from pymongo import MongoClient
            from instaxbot.config import MONGO_URI, DB_NAME
            client = MongoClient(MONGO_URI)
            db = client[DB_NAME]
            coll = db["customer_namespaces"]
            existing = coll.find_one({"key_id": actual_key_id})
            if existing:
                resolved_tenant_id = existing.get("tenant_id", "")
            client.close()
        except Exception:
            pass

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

    # 1. Check for active workflow session
    session = _get_active_session(sender_id)
    if session:
        logger.info(f"Active workflow session found for sender {sender_id} (Workflow ID: {session['workflow_id']})")
        try:
            from pymongo import MongoClient
            from instaxbot.config import MONGO_URI, DB_NAME
            client = MongoClient(MONGO_URI)
            db = client[DB_NAME]
            coll = db["workflows"]
            flow = coll.find_one({"_id": session["workflow_id"]})
            client.close()

            if flow:
                logger.info(f"Loaded active workflow '{flow['name']}' from MongoDB (JSON schema version: {flow.get('generatedJson', {}).get('version', 'unknown')})")
                logger.info(f"Current executing node: {session['current_node_id']}")
                response_text, active, next_node, updated_vars = _execute_workflow_step(
                    flow, session["current_node_id"], message, session.get("variables", {})
                )
                logger.info(f"Step transition response: '{response_text}', active={active}, next_node={next_node}")
                if active and next_node:
                    _update_session(session["_id"], next_node, updated_vars, True)
                    _save_conversation(actual_key_id, sender_id, message, response_text)
                    logger.info("Sent workflow response: step advanced.")
                    return {"answer": response_text, "intent": "workflow_step", "rag_used": False}
                else:
                    # Workflow finished
                    _update_session(session["_id"], "", updated_vars, False)
                    summary = response_text or "Thank you! Your flow data has been recorded successfully."
                    _save_conversation(actual_key_id, sender_id, message, summary)
                    logger.info("Sent workflow response: workflow completed.")
                    return {"answer": summary, "intent": "workflow_complete", "rag_used": False}
        except Exception as e:
            logger.warning(f"Error handling active workflow session: {e}")

    # 2. Check for keyword triggers starting a new flow
    if resolved_tenant_id:
        flow, trigger_node = _check_workflow_trigger(message, resolved_tenant_id)
        if flow and trigger_node:
            logger.info(f"Trigger node matched: '{trigger_node['id']}' for keyword '{message}'")
            try:
                # Find start node connected to trigger
                response_text, active, next_node, updated_vars = _execute_workflow_step(
                    flow, trigger_node["id"], message, {}
                )
                logger.info(f"Workflow initiation transition response: '{response_text}', active={active}, next_node={next_node}")
                if active and next_node:
                    _create_session(sender_id, flow["_id"], next_node, updated_vars)
                    _save_conversation(actual_key_id, sender_id, message, response_text)
                    logger.info("Workflow initiated successfully: session created.")
                    return {"answer": response_text, "intent": "workflow_start", "rag_used": False}
                else:
                    summary = response_text or "Workflow finished."
                    _save_conversation(actual_key_id, sender_id, message, summary)
                    logger.info("Workflow initiated and immediately completed.")
                    return {"answer": summary, "intent": "workflow_complete", "rag_used": False}
            except Exception as e:
                logger.warning(f"Error initiating workflow: {e}")

    # 3. Fallback to standard RAG flow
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

