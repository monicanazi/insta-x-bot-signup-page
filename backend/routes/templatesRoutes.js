require("dotenv").config();

const Welcomemessage = require("../models/Welcomemessage");
const ProductType = require("../models/ProductType");
const ProductList = require("../models/ProductList");
const Icebreaker = require("../models/Icebreaker");
const path = require("path");
const axios = require("axios");
const express = require("express");
const { json } = express;
const router = express.Router();

const fs = require("fs");
const ProductDetail = require("../models/ProductDetail");
const multer = require("multer");
const cors = require("cors");

router.use(
  cors({
    origin: "*",
  }),
);

// --- MULTER CONFIG (KEPT AS PER YOUR ORIGINAL) ---
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    const uploadDir = "uploads/products";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function(req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
}).fields([
  { name: "products[0][productPhoto]", maxCount: 1 },
  { name: "products[1][productPhoto]", maxCount: 1 },
  { name: "products[2][productPhoto]", maxCount: 1 },
  { name: "products[3][productPhoto]", maxCount: 1 },
  { name: "products[4][productPhoto]", maxCount: 1 },
]);

// --- WELCOME MESSAGE ROUTE ---
router.post("/welcome", async (req, res) => {
  try {
    const { message, tenentId } = req.body;
    const welcome = await Welcomemessage.findOneAndUpdate(
      { tenentId: tenentId },
      { $set: { welcomemessage: message } },
      { new: true, upsert: true },
    );
    res.json({
      success: true,
      message: "Message sent successfully",
      data: welcome,
    });
  } catch (error) {
    console.error("Error sending message:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// --- PRODUCT TYPE ROUTES ---
router.post("/Product-type", async (req, res) => {
  try {
    const { tenentId, productTypes } = req.body;
    if (!tenentId || !productTypes || !Array.isArray(productTypes)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid request data" });
    }
    const newProductTypes = new ProductType({ tenentId, productTypes });
    await newProductTypes.save();
    res.json({
      success: true,
      message: "Product types saved successfully",
      data: newProductTypes,
    });
  } catch (error) {
    console.error("Error saving product types:", error);
    res
      .status(500)
      .json({
        success: false,
        message: "Failed to save product types",
        error: error.message,
      });
  }
});

router.post("/Product-type-list", async (req, res) => {
  try {
    const { tenentId } = req.body;
    if (!tenentId) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Invalid request: tenant ID is required",
        });
    }
    const productTypeList = await ProductType.find({ tenentId });
    if (!productTypeList || productTypeList.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "No product types found" });
    }
    const allProductTypes = productTypeList.reduce((allTypes, doc) => {
      if (doc.productTypes && Array.isArray(doc.productTypes)) {
        return [...allTypes, ...doc.productTypes];
      }
      return allTypes;
    }, []);
    res.json({
      success: true,
      message: "Product types retrieved successfully",
      data: allProductTypes,
    });
  } catch (error) {
    console.error("Error retrieving product types:", error);
    res
      .status(500)
      .json({
        success: false,
        message: "Failed to retrieve product types",
        error: error.message,
      });
  }
});

// --- HELPERS ---
const generateUnitSKU = (baseSku, unit, index) => {
  if (!unit) return `SKU-${Date.now()}-${index}`;
  const cleanUnit = unit
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .trim();
  return `${baseSku || 'PROD'}-${cleanUnit}`;
};

const processUnitsWithSKU = (units, baseSku) => {
  if (!units || !Array.isArray(units)) return [];
  return units.map((unitItem, index) => {
    if (!unitItem.sku) {
      return { ...unitItem, sku: generateUnitSKU(baseSku, unitItem.unit, index) };
    }
    return unitItem;
  });
};

const generatePayload = (productName) => {
  let clean = productName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .replace(/\s+/g, "_")
    .trim();
  return `${clean}_PRODUCT`;
};

// --- SAVE ROUTE ---
router.post("/product-details", async (req, res) => {
  try {
    console.log("📦 [product-details] Save request received");
    const { tenentId, products } = req.body;

    if (!tenentId || !products) {
      return res.status(400).json({ success: false, error: "Missing tenentId or products" });
    }

    const parsedProducts = typeof products === "string" ? JSON.parse(products) : products;

    for (let i = 0; i < parsedProducts.length; i++) {
      const p = parsedProducts[i];
      
      let photoUrl = p.productPhotoUrl || p.productPhotoPreview || "";

      if (!photoUrl) {
        return res.status(400).json({ success: false, error: `Photo missing for product ${p.productName}` });
      }

      const validUnits = (p.units || []).filter((u) => u.unit && u.price);
      const validColors = (p.colors || []).filter((c) => c.color && c.price);
      const processedUnits = processUnitsWithSKU(validUnits, p.sku);

      await ProductDetail.findOneAndUpdate(
        { tenentId, productName: p.productName },
        {
          tenentId,
          productName: p.productName,
          productDescription: p.productDescription || "",
          units: processedUnits,
          websiteLink: p.websiteLink || "",
          productPhotoUrl: photoUrl,
          sku: p.sku || `SKU-${Date.now()}`,
          colors: validColors,
          quantityInStock: p.quantityInStock || 0
        },
        { upsert: true, new: true, runValidators: true }
      );

      await ProductList.findOneAndUpdate(
        { tenentId, productName: p.productName },
        {
          tenentId,
          productName: p.productName,
          productType: p.productType || "General",
          payload: generatePayload(p.productName),
          productPhotoUrl: photoUrl, // ADDED: Now saving link to ProductList
        },
        { upsert: true, new: true }
      );
      
      console.log(`✅ Saved/Updated: ${p.productName}`);
    }

    res.status(201).json({ success: true, message: "Products saved successfully" });
  } catch (error) {
    console.error("❌ [product-details] Save Error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- UPDATE ROUTE ---
router.post("/product-details/update", async (req, res) => {
  try {
    console.log("📦 [product-details/update] Update request received");
    const { tenentId, products } = req.body;

    if (!tenentId || !products) {
      return res.status(400).json({ success: false, error: "Missing tenentId or products" });
    }

    const parsed = typeof products === "string" ? JSON.parse(products) : products;

    for (let p of parsed) {
      let photoUrl = p.productPhotoUrl || p.productPhotoPreview || "";
      const validUnits = (p.units || []).filter((u) => u.unit && u.price);
      const validColors = (p.colors || []).filter((c) => c.color && c.price);
      const processedUnits = processUnitsWithSKU(validUnits, p.sku);

      await ProductDetail.findOneAndUpdate(
        { productName: p.productName, tenentId: tenentId },
        {
          productDescription: p.productDescription || "",
          units: processedUnits,
          productPhotoUrl: photoUrl,
          websiteLink: p.websiteLink || "",
          colors: validColors,
          sku: p.sku || "",
          quantityInStock: p.quantityInStock || 0
        },
        { new: true, upsert: true },
      );

      await ProductList.findOneAndUpdate(
        { productName: p.productName, tenentId: tenentId },
        {
          productType: p.productType || "",
          payload: generatePayload(p.productName),
          productPhotoUrl: photoUrl, // ADDED: Now updating link in ProductList
        },
        { new: true, upsert: true },
      );
    }

    res.status(200).json({ success: true, message: "Updated successfully" });
  } catch (error) {
    console.error("❌ [product-details/update] Error:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- GET PRODUCTS ---
router.get("/product-details/:tenentId", async (req, res) => {
  try {
    const products = await ProductDetail.find({
      tenentId: req.params.tenentId,
    }).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch product details" });
  }
});

// --- ICEBREAKER ROUTE ---
router.post("/Icebreaker", async (req, res) => {
  try {
    const { questions, tenentId } = req.body;
    const result = await Icebreaker.findOneAndUpdate(
      { tenentId },
      { questions: questions.filter((q) => q && q.trim()) },
      { new: true, upsert: true },
    );
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;  
