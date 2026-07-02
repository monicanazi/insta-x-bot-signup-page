require("dotenv").config();

const Newuser = require("../models/Newuser");
const Message = require("../models/Message");
const Tokeninfo = require("../models/Tokeninfo");
const LongToken = require("../models/LongToken");
const Mode = require("../models/Mode");
const Profile = require("../models/Profile");
const Userinfo = require("../models/Userinfo");
const Signup = require("../models/Signup");
const Response = require("../models/Response");
const Welcomemessage = require("../models/Welcomemessage");
const Notification = require("../models/Notification");

const path = require("path");
const axios = require("axios");
const express = require("express");
const { json } = express;
const router = express.Router();
const url = require("url");
const https = require("https");
const querystring = require("querystring");
const multer = require("multer");
const cors = require("cors");
const upload = multer({ dest: "uploads/" });
const langdetect = require("langdetect");
const crypto = require("crypto");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs"); // For password hashing
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");

const { router: messageRouter } = require("./messageRoutes");
const authRoutes = require("./authRoutes");
//const chatmodeRoutes = require('./chatmodeRoutes');
//const { router: chatmodeRouter } = require('./chatmodeRoutes');
const contactRoutes = require("./contactRoutes");
const mainmodeRoutes = require("./mainchatmodeRoutes");
const fileuploadRoutes = require("./fileuploadRoutes");
const instagram_authRoutes = require("./instagram_authRoutes");
const messageRoutes = require("./messageRoutes");
//const notificationRoutes = require('./notificationRoutes');
const profileRoutes = require("./profileRoutes");
const protectedRoutes = require("./protectedRoutes");
const templatesRoutes = require("./templatesRoutes");
const usernameRoutes = require("./usernameRoutes");
const uploadmediaRoutes = require("./uploadmediaRoutes");
const urlconfigurationRoutes = require("./urlconfigurationRoutes");
const imageProxyRoutes = require("./imageProxyRoutes");
const productinventoryRoutes = require("./productinventoryRoutes");
const productinventorysizeRoutes = require("./productinventorysizeRoutes");
const checkoutRoutes = require("./checkoutRoutes");
const shippingmethodRoutes = require("./shippingmethodRoutes");
const productRoutes = require("./productRoutes");
const productsizeRoutes = require("./productsizeRoutes");
const verifysecurityaccessTokenRoutes = require("./verifysecurityaccessTokenRoutes");
const addressEngineRoutes = require("./addressEngineRoutes");
const commentAutomationRoutes = require("./commentAutomationRoutes");
const templatemessageRoutes = require("./templatemessageRoutes");
const cartRoutes = require("./cartRoutes");
const cartsizeRoutes = require("./cartsizeRoutes");
const razorpayRoutes = require("./razorpayRoutes");
const dashboardRoutes = require("./dashboardRoutes");
const printingRoutes = require("./printingRoutes");
const packingRoutes = require("./packingRoutes");
const holdingRoutes = require("./holdingRoutes");
const orderRoutes = require("./orderRoutes");
const webhookRoutes = require("./webhookRoutes");
const trackingRoutes = require("./trackingRoutes");
const welcomepageRoutes = require("./welcomepageRoutes");
const pincodeRoutes = require("./pincodeRoutes");
const orderdetailRoutes = require("./orderdetailRoutes");
const systemmenusRoutes = require("./systemmenusRoutes");
const headerRoutes = require("./headerRoutes");
const storycommentsAutomationRoutes = require("./storycommentsAutomationRoutes");
const accountprofileRoutes = require("./accountprofileRoutes");
const chatflowwelcomeRoutes = require("./chatflowwelcomeRoutes");
const apikeyRoutes = require("./apikeyRoutes");
const f3engineapiRoutes = require("./f3engineapiRoutes");
const dashboardnotificationRoutes = require("./dashboardnotificationRoutes");
const commentmoderationRoutes = require("./commentmoderationRoutes");
const businessRoutes = require("./businessRoutes");
const businessRagRoutes = require("./businessRagRoutes");
const analyticsRoutes = require("./analyticsRoutes");
const instaxbotAdminRoutes = require("./instaxbotAdminRoutes");
const workflowRoutes = require("./workflowRoutes");
//const aiInsightsRoutes = require("./aiInsightsRoutes");
//const websocketRoutes = require('./websocketRoutes');
//const franc = require('franc-min');
//const WebSocket = require('ws');
router.use(
  cors({
    origin: "*", // Replace with your client URL
  }),
);
//const server = require('http').createServer(app);
//const admin = require('../firebase');
// Default route
//let messageSent = false;
//let instagramUserId;
let mode;
const processedMessages = new Set();
const processedPayloads = new Set();
const TIME_WINDOW_MS = 10 * 60;
let lastProcessedTime = 0;

//const WebSocket = require('ws');
//const wss = new WebSocket.Server({ port: 8080 });
const fs = require("fs");


const appUrl =
  process.env.APP_URL ||
  "https://app.instaxbot.com";
const regex = /\w+/g;
let vectorDB = [];
const config = require("../services/config");
//const wss = new WebSocket.Server({ server });
const SECRET_KEY = process.env.JWT_SECRET_KEY;
/*function generateToken(user) {
  // Create JWT token with user info (e.g., user ID, role)
  const token = jwt.sign(
    { tenantId: user.id, username: user.instagramAccountId },
    process.env.JWT_SECRET_KEY // Secret key for signing the token
    // Token expiration (e.g., 1 hour)
  );

  return token;
}*/

const { requireFeature, tenantIsolation } = require('../middleware/subscriptionCheck');

function authenticateJWT(req, res, next) {
  const token = req.header("Authorization")?.split(" ")[1]; // Extract token from Authorization header (Bearer token)

  if (!token) {
    return res.status(403).json({ message: "Access denied, token missing" });
  }

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }

    req.user = user; // Attach user data to request object
    next(); // Proceed to the next middleware or route handler
  });
}

const merchantRoute = (featureName) => {
  return [authenticateJWT, tenantIsolation, requireFeature(featureName)];
};

// Attach routes to the main router
router.use("/auth", authRoutes); // Public auth paths (signup/login/sso)
//router.use('/chatmode', chatmodeRouter);
router.use("/contactsroute", merchantRoute("liveChat"), contactRoutes);
router.use("/mainmoderoute", merchantRoute("liveChat"), mainmodeRoutes);
router.use("/fileuploadroute", authenticateJWT, tenantIsolation, fileuploadRoutes);

// Helper middleware to allow public Instagram OAuth & webhooks to bypass JWT authentication
const instagramAuthMiddleware = (req, res, next) => {
  const publicPaths = [
    "/auth/instagram/callback",
    "/auth/instagram/deauthorize",
    "/auth/instagram/data_deletion",
    "/client-id"
  ];
  if (publicPaths.some(path => req.path.startsWith(path))) {
    return next();
  }
  return authenticateJWT(req, res, (err) => {
    if (err) return next(err);
    tenantIsolation(req, res, next);
  });
};

router.use("/instagram_authroute", instagramAuthMiddleware, instagram_authRoutes);
router.use("/messagesroute", merchantRoute("liveChat"), messageRouter);
//router.use('/notificationsroute', notificationRoutes);
router.use("/profileroute", authenticateJWT, tenantIsolation, profileRoutes);
router.use("/protectedroute", authenticateJWT, protectedRoutes);
router.use("/templatesroute", merchantRoute("templateMessages"), templatesRoutes);
router.use("/usernameroute", authenticateJWT, tenantIsolation, usernameRoutes);
router.use("/uploadmediaRoutes", authenticateJWT, tenantIsolation, uploadmediaRoutes);
router.use("/urlconfigurationroute", authenticateJWT, tenantIsolation, urlconfigurationRoutes);
router.use("/imageproxyroutes", authenticateJWT, tenantIsolation, imageProxyRoutes);
router.use("/commentAutomationroute", merchantRoute("commentAutomation"), commentAutomationRoutes);
router.use("/productinventoryroute", merchantRoute("productCatalog"), productinventoryRoutes);
router.use("/productinventorysizeroute", merchantRoute("productCatalog"), productinventorysizeRoutes);
router.use("/checkoutroute", checkoutRoutes); // Public buyer ordering
router.use("/address-engine", addressEngineRoutes);
router.use("/shippingmethodroute", shippingmethodRoutes); // Public buyer shipping options
router.use("/productroute", productRoutes); // Public buyer products catalog
router.use("/productsizeroute", productsizeRoutes); // Public buyer product sizes
router.use("/verifysecurityaccesstokenroute", verifysecurityaccessTokenRoutes);
router.use("/webhookroute", webhookRoutes); // Public Instagram webhook
router.use("/templatemessageroute", merchantRoute("templateMessages"), templatemessageRoutes);
router.use("/cartroute", cartRoutes); // Public buyer cart
router.use("/cartsizeroute", cartsizeRoutes); // Public buyer cart sizes
router.use("/razorpayroute", razorpayRoutes);
router.use("/dashboardroute", authenticateJWT, tenantIsolation, dashboardRoutes);
router.use("/printingroute", merchantRoute("productCatalog"), printingRoutes);
router.use("/packingroute", merchantRoute("productCatalog"), packingRoutes);
router.use("/holdingroute", merchantRoute("productCatalog"), holdingRoutes);
router.use("/orderroute", merchantRoute("productCatalog"), orderRoutes);
router.use("/trackingroute", merchantRoute("productCatalog"), trackingRoutes);
router.use("/welcomepageroute", merchantRoute("aiAgent"), welcomepageRoutes);
router.use("/pincoderoute", pincodeRoutes);
router.use("/orderdetailroute", orderdetailRoutes); // Public buyer order details
router.use("/systemmenusroute", merchantRoute("liveChat"), systemmenusRoutes);
router.use("/headerroute", authenticateJWT, tenantIsolation, headerRoutes);
router.use("/storycommentsAutomationroute", merchantRoute("storyAutomation"), storycommentsAutomationRoutes);
router.use("/accountprofileroute", authenticateJWT, tenantIsolation, accountprofileRoutes);
router.use("/chatflowwelcomeroute", merchantRoute("aiAgent"), chatflowwelcomeRoutes);
router.use("/apikeyroute", merchantRoute("apiAccess"), apikeyRoutes);
router.use("/f3engineapiroute", f3engineapiRoutes); // Internal/external engine routes handled by apiKeyAuth
router.use("/dashboardnotificationroute", authenticateJWT, tenantIsolation, dashboardnotificationRoutes);
router.use("/commentmoderationroute", merchantRoute("commentAutomation"), commentmoderationRoutes);
router.use("/analytics", merchantRoute("analytics"), analyticsRoutes);
router.use("/businessroute", businessRoutes);
router.use("/business/rag", authenticateJWT, tenantIsolation, businessRagRoutes);
router.use("/workflowroute", authenticateJWT, workflowRoutes);

const { instaxbotAuth } = require('../middleware/instaxbotAuth');
router.use("/instaxbot", instaxbotAdminRoutes);
router.use("/instaxbot-platform", instaxbotAuth, instaxbotAdminRoutes);

//router.use("/aiInsightsroute", merchantRoute("aiAgent"), aiInsightsRoutes);

const getJwtIdentity = (req, res, next) => {
  // Get token from Authorization header (Bearer token)
  const token = req.header("Authorization")?.split(" ")[1]; // Extract Bearer token

  if (!token) {
    return res.status(403).json({ message: "Access denied, token missing" });
  }

  // Verify and decode the token
  jwt.verify(token, SECRET_KEY, (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }

    // Attach the user identity (e.g., user ID) to the request object
    req.user = decoded; // decoded contains the JWT payload
    next(); // Call the next middleware or route handler
  });
};
function authenticateJWT(req, res, next) {
  const token = req.header("Authorization")?.split(" ")[1]; // Extract token from Authorization header (Bearer token)

  if (!token) {
    return res.status(403).json({ message: "Access denied, token missing" });
  }

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }

    req.user = user; // Attach user data to request object
    next(); // Proceed to the next middleware or route handler
  });
}
router.all("*", function (req, res, next) {
  // Use `x-forwarded-proto` if available, otherwise use `req.protocol`
  const reqProtocol = req.get("x-forwarded-proto")
    ? req.get("x-forwarded-proto").split(",")[0]
    : req.protocol;

  const reqAppUrl = reqProtocol + "://" + req.get("host");

  // Only update config.appUrl if it’s different
  if (config.appUrl !== reqAppUrl) {
    console.log(`requrl ${reqAppUrl}`);
    config.appUrl = reqAppUrl;
    console.log(`Updated appUrl to ${config.appUrl}`);
  }
  console.log(`Updated appUrl to ${config.appUrl}`);
  next();
});

module.exports = router;
