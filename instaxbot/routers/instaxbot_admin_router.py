import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Header, Depends

from instaxbot.memory.ingestor import ingest_file, delete_namespace, list_namespaces
from instaxbot.config import ADMIN_API_KEY

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/admin/instaxbot", tags=["instaxbot-admin"])


def verify_admin(x_api_key: Optional[str] = Header(None)):
    if ADMIN_API_KEY and (not x_api_key or x_api_key != ADMIN_API_KEY):
        raise HTTPException(status_code=401, detail="Invalid admin key")
    return x_api_key


@router.get("/customers")
async def list_customers(_=Depends(verify_admin)):
    namespaces = list_namespaces()
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["customer_namespaces"]
        customers = list(coll.find({}, {"_id": 0}))
        client.close()
        return {"customers": customers, "faiss_namespaces": namespaces}
    except Exception as e:
        return {"customers": [], "faiss_namespaces": namespaces, "error": str(e)}


@router.get("/customers/{key_id}")
async def get_customer(key_id: str, _=Depends(verify_admin)):
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["customer_namespaces"]
        customer = coll.find_one({"key_id": key_id}, {"_id": 0})
        client.close()
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found")
        return customer
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/customers/{key_id}")
async def delete_customer(key_id: str, _=Depends(verify_admin)):
    delete_namespace(key_id)
    try:
        from pymongo import MongoClient
        from instaxbot.config import MONGO_URI, DB_NAME
        client = MongoClient(MONGO_URI)
        db = client[DB_NAME]
        coll = db["customer_namespaces"]
        coll.delete_one({"key_id": key_id})
        client.close()
    except Exception as e:
        logger.warning(f"Mongo cleanup: {e}")
    return {"status": "deleted", "key_id": key_id}
