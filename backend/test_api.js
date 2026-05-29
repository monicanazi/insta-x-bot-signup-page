require("dotenv").config();
const mongoose = require('mongoose');
const LongToken = require('./models/LongToken');
const axios = require('axios');

async function testApi() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb+srv://monicanazi142003:y5Q3QJd7r129cI4B@cluster0.z2lry.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0");

  const tokenRecord = await LongToken.findOne().sort({ createdAt: -1 });
  if (!tokenRecord) {
    console.log("No token found");
    process.exit();
  }

  const accessToken = tokenRecord.userAccessToken;
  const igId = tokenRecord.Instagramid;
  console.log("Testing with IGID:", igId);
  console.log("Token:", accessToken.substring(0, 20) + "...");

  const endpoints = [
    { url: `https://graph.instagram.com/v23.0/${igId}`, params: { fields: 'id,username,name', access_token: accessToken } },
    { url: `https://graph.facebook.com/v23.0/${igId}`, params: { fields: 'id,username,name', access_token: accessToken } },
    { url: `https://graph.instagram.com/${igId}`, params: { fields: 'id,username', access_token: accessToken } },
    { url: `https://graph.instagram.com/me`, params: { fields: 'id,username', access_token: accessToken } },
    { url: `https://graph.facebook.com/v23.0/me/accounts`, params: { access_token: accessToken } }
  ];

  for (const ep of endpoints) {
    try {
      const res = await axios.get(ep.url, { params: ep.params });
      console.log(`✅ SUCCESS: ${ep.url}`);
      console.log(res.data);
    } catch (e) {
      console.log(`❌ FAILED: ${ep.url}`);
      console.log(e.response?.data?.error?.message || e.message);
    }
  }

  process.exit();
}

testApi();
