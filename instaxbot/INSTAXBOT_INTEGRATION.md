# InstaxBot RAG Pipeline Integration

## Architecture

```
Node.js Backend (port 5000)          Python InstaxBot Service (port 8001)
┌──────────────────────────┐        ┌──────────────────────────────────┐
│  webhookRoutes.js        │ ──────▶│  /api/webhookroute/webhook      │
│  resolveChatResponse()   │◀──────│  LangGraph RAG Pipeline          │
│                          │        │  ├── domain_guard               │
│  ragService.js           │        │  ├── load_memory                │
│  (proxies to Python)     │        │  ├── intent_classifier          │
│                          │        │  ├── rag_retriever (FAISS)      │
│  fileuploadRoutes.js     │ ──────▶│  ├── web_search (Tavily)        │
│  (proxies to Python)     │◀──────│  └── generator (DeepSeek)        │
│                          │        │                                  │
│  instaxbotAdminRoutes.js │ ──────▶│  /admin/instaxbot/*             │
│  (proxies to Python)     │◀──────│  Customer management             │
└──────────────────────────┘        └──────────────────────────────────┘
```

## Setup

### 1. Install Python dependencies

```bash
cd instaxbot
pip install -r requirements.txt
```

### 2. Configure environment

Add to `backend/.env`:

```env
# InstaxBot RAG Service
INSTAXBOT_RAG_URL=http://localhost:8001
ADMIN_API_KEY=ywk_live_your_admin_key

# DeepSeek (for generation)
DEEPSEEK_API_KEY=sk-your-deepseek-key

# Tavily (for web search, optional)
TAVILY_API_KEY=tvly-your-tavily-key
```

### 3. Start the Python InstaxBot RAG service

```bash
cd instaxbot
python -m instaxbot.instaxbot_webhook
# → http://localhost:8001
# → Docs: http://localhost:8001/docs
```

### 4. Start the main API

```bash
cd backend
node server.js
# → http://localhost:5000
```

## Platform API Key Mapping (Security)

InstaxBot sends its own auth token. To avoid exposing your `ADMIN_API_KEY`:

### Create a mapping

```bash
curl -X POST http://localhost:5000/api/instaxbot/platform-keys \
  -H "Authorization: Bearer <your-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "tenant_123",
    "adminApiKey": "ywk_live_your_admin_key",
    "instagramUsername": "@my_shop"
  }'
```

Response includes the `platformToken` (shown once):
```json
{
  "platformToken": "ipt_abc123...",
  "tenantId": "tenant_123"
}
```

### Use the platform token

InstaxBot sends requests with:
```
X-Platform-Token: ipt_abc123...
```

The Node.js middleware looks up the mapping and injects the correct `adminApiKey` automatically.

## API Endpoints

### Python InstaxBot Service (port 8001)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/webhookroute/webhook` | Chat + optional file upload |
| GET | `/admin/instaxbot/customers` | List all customers |
| GET | `/admin/instaxbot/customers/:keyId` | Get customer details |
| DELETE | `/admin/instaxbot/customers/:keyId` | Delete customer + FAISS index |
| GET | `/health` | Health check |

### Node.js Backend (port 5000)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/instaxbot/customers` | List customers (via InstaxBot) |
| DELETE | `/api/instaxbot/customers/:keyId` | Delete customer |
| GET | `/api/instaxbot/platform-keys` | List platform key mappings |
| POST | `/api/instaxbot/platform-keys` | Create platform key mapping |
| DELETE | `/api/instaxbot/platform-keys/:id` | Delete platform key |

## Webhook Payload

```bash
curl -X POST http://localhost:8001/api/webhookroute/webhook \
  -F "instagram_username=@my_shop" \
  -F "message=What products do you sell?" \
  -F "sender_id=ig_user_123" \
  -F "tenant_id=tenant_123" \
  -F "file=@products.pdf"
```

Response:
```json
{
  "answer": "We have organic coconut oil (Rs. 350), henna powder (Rs. 180)...",
  "intent": "product_list",
  "confidence": 0.92,
  "rag_used": true,
  "web_search_used": false
}
```

## RAG Pipeline Flow

```
User Message
    │
    ▼
domain_guard ──── Off-topic? ──▶ Block + polite redirect
    │
    ▼
load_memory ──── Loads last 4 turns from MongoDB
    │
    ▼
intent_classifier ──── Keyword match → DeepSeek LLM fallback
    │
    ▼
rag_retriever ──── FAISS search (customer KB → default KB)
    │
    ▼
router ──── Confidence ≥ 0.6? ──▶ generate only
    │                             │
    └─── Confidence < 0.6? ─────▶ web_search (Tavily)
                                      │
                                      ▼
                                  generate
                                      │
                                      ▼
                                  save_memory
```

## File Structure

```
instaxbot/
├── __init__.py
├── config.py              # Environment configuration
├── models.py              # Data models
├── instaxbot_integration.py   # Python SDK
├── instaxbot_webhook.py       # Standalone FastAPI app
├── instaxbot_example.py       # Usage examples
├── requirements.txt           # Python dependencies
├── INSTAXBOT_INTEGRATION.md   # This file
├── routers/
│   ├── __init__.py
│   ├── instaxbot_webhook_router.py  # Chat webhook + file ingest
│   └── instaxbot_admin_router.py    # Admin CRUD
├── agents/
│   ├── __init__.py
│   ├── retriever_agent.py    # FAISS vector search
│   ├── generator_agent.py    # DeepSeek LLM generation
│   ├── intent_classifier.py  # Intent classification
│   └── web_search_agent.py   # Tavily web search
├── memory/
│   ├── __init__.py
│   └── ingestor.py           # File ingestion → FAISS
├── graph/
│   ├── __init__.py
│   └── agent_graph.py        # LangGraph pipeline orchestration
└── data/
    └── customers/            # Per-customer FAISS indexes
        ├── {key_id}/
        │   ├── faiss.index
        │   └── metadata.txt
        └── __default__/      # Default knowledge base
            ├── faiss.index
            └── metadata.txt
```

## Testing

```bash
# Start services
cd instaxbot && python -m instaxbot.instaxbot_webhook &
cd backend && node server.js &

# Test webhook
curl -X POST http://localhost:8001/api/webhookroute/webhook \
  -F "instagram_username=@test_shop" \
  -F "message=What do you sell?" \
  -F "sender_id=test_user_1"

# List customers
curl http://localhost:8001/admin/instaxbot/customers \
  -H "X-API-Key: your-admin-key"
```
