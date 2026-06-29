require("dotenv").config({ override: true });
const connectDB = require("./config/dbcon");
const routes = require("./routes/routes.js");
const WebSocket = require("ws");
const url = require("url");
const https = require("https");
const querystring = require("querystring");
console.log("PORT from .env:", process.env.PORT);
console.log("CLIENT_ID from .env:", process.env.CLIENT_ID);
console.log(process.env.PAGE_ACCESS_TOKEN);
const axios = require("axios");

const mongoose = require("mongoose");
const Userinfo = require("./models/Userinfo");
const Tokeninfo = require("./models/Tokeninfo");
const User = require("./models/User");
const Message = require("./models/Message");
const Newuser = require("./models/Newuser");
const multer = require("multer");
const debounceInterval = 1000;
const cors = require("cors");
const upload = multer();
const {
  router: messageRouter,
  initializeWebSocket,
} = require("./routes/messageRoutes");

// ── Subscription system imports ──────────────────────────────────────────────
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const { startCronJobs } = require('./services/cronjobs');
// ─────────────────────────────────────────────────────────────────────────────

let messageSent = false;
let instagramUserId;
let mode;
const processedMessages = new Set();
const processedPayloads = new Set();
const TIME_WINDOW_MS = 10 * 60;
let lastProcessedTime = 0;
const fs = require("fs");
global.tenantVectorDBs = {};
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  process.env.APP_URL,
  process.env.FRONTEND_URL,
  process.env.CLIENT_URL,
].filter(Boolean);

const session = require("express-session");
const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 5000}`;
console.log("App URL:", appUrl);

const regex = /\w+/g;
let vectorDB = [];

("use strict");
const bodyParser = require("body-parser");
var express = require("express"),
  { urlencoded, json } = require("body-parser"),
  config = require("./services/config"),
  path = require("path"),
  app = express();

app.set("trust proxy", 1);
app.use(express.json());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      // In production, also allow same-origin requests from the live domain
      const appDomain = process.env.APP_URL || '';
      if (appDomain && origin === appDomain) return callback(null, true);
      return callback(null, true); // permissive — tighten after confirming production domain
    },
    credentials: true,
  }),
);

app.disable("x-powered-by");
app.use((req, res, next) => {
  if (req.path !== "/" && req.path.endsWith("/")) {
    req.url = req.url.slice(0, -1);
  }
  next();
});

const startServer = async () => {
  try {
    await connectDB();
    startCronJobs(); // ← starts daily midnight expiry job
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();

app.use(
  urlencoded({
    extended: true,
  }),
);

app.use((req, res, next) => {
  console.log("Incoming request:", req.method, req.url);
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// Proxy /instaxbot-api requests to the Python FastAPI RAG server running on port 8001
app.use("/instaxbot-api", async (req, res) => {
  try {
    const targetUrl = `http://localhost:8001${req.url}`;
    const headers = { ...req.headers };
    delete headers.host;
    delete headers.connection;

    const isMultipart = req.headers['content-type'] && req.headers['content-type'].includes('multipart/form-data');

    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: isMultipart ? req : req.body,
      headers: headers,
      params: req.query,
      responseType: 'stream',
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      validateStatus: () => true,
    });

    res.status(response.status);
    Object.entries(response.headers).forEach(([key, value]) => {
      res.setHeader(key, value);
    });
    response.data.pipe(res);
  } catch (error) {
    console.error("[instaxbot-api proxy error]:", error.message);
    res.status(500).json({ error: "Proxy connection error", message: error.message });
  }
});

connectDB();

app.use("/api", routes);

const analyticsRoutes = require("./routes/analyticsRoutes");
app.use("/api/analytics", analyticsRoutes);

//const aiInsightsRoutes = require("./routes/aiInsightsRoutes");
//app.use("/api/ai-insights", aiInsightsRoutes);

// ── Subscription routes ──────────────────────────────────────────────────────
app.use('/api/subscription', subscriptionRoutes);
// ─────────────────────────────────────────────────────────────────────────────

app.get("/test-db", async (req, res) => {
  try {
    const longTokens = await mongoose.model("LongToken").find().lean();
    const commentRules = await mongoose.model("CommentAutomationRule").find().lean();
    const comments = await mongoose.model("Comment").find().limit(10).lean();
    const messages = await mongoose.model("Message").find().limit(10).lean();
    const newUsers = await mongoose.model("Newuser").find().limit(10).lean();
    res.json({
      success: true,
      longTokens: longTokens.map(t => ({ tenentId: t.tenentId, Instagramid: t.Instagramid, username: t.username, createdAt: t.createdAt })),
      commentRules: commentRules.map(r => ({ tenentId: r.tenentId, ruleId: r.ruleId, triggerText: r.triggerText, mediaId: r.mediaId })),
      commentsCount: await mongoose.model("Comment").countDocuments(),
      comments: comments.map(c => ({ tenentId: c.tenentId, commentId: c.commentId, mediaId: c.mediaId, recipientId: c.recipientId, senderId: c.senderId, message: c.message })),
      messagesCount: await mongoose.model("Message").countDocuments(),
      messages: messages.map(m => ({ tenentId: m.tenentId, senderId: m.senderId, recipientId: m.recipientId, message: m.message })),
      newUsersCount: await mongoose.model("Newuser").countDocuments(),
      newUsers: newUsers.map(u => ({ tenentId: u.tenentId, senderId: u.senderId, username: u.username, name: u.name }))
    });
  } catch (error) {
    res.status(500).json({ message: "Database error", error: error.message });
  }
});

app.use("/uploads", express.static("uploads"));
app.use("/images", express.static(path.join(__dirname, "images")));
const distPath = path.join(__dirname, "..", "frontend", "dist");
app.use(express.static(distPath));

app.get("/trigger-mock-webhook", async (req, res) => {
  try {
    const axios = require('axios');
    const response = await axios.post("http://localhost:5000/api/webhookroute/webhook", {
      "object": "instagram",
      "entry": [
        {
          "id": "17841423773065871",
          "time": Date.now(),
          "messaging": [
            {
              "sender": { "id": "customer_id_123" },
              "recipient": { "id": "17841423773065871" },
              "timestamp": Date.now(),
              "message": {
                "mid": "m_" + Date.now(),
                "text": "Hello bot"
              }
            }
          ]
        }
      ]
    });
    res.json({ success: true, status: response.status, data: response.data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("*", (req, res) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    res.sendFile(path.join(distPath, "index.html"));
  }
});

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res
    .status(500)
    .json({ message: "Internal server error", error: err.message });
});

async function main() {
  config.checkEnvVariables();

  if (config.locale) {
    i18n.setLocale(config.locale);
  }

  var listener = app.listen(config.port, function () {
    console.log(`The app is listening on port ${listener.address().port}`);
  });
  const wss = initializeWebSocket(listener);
}

main();
