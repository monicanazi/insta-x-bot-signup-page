const axios = require('axios');
const fs = require('fs');

const tenentId = "fc57e2f7-e33a-4bf3-bd15-6b3edc2382a0";

async function investigate() {
  const mongoose = require('mongoose');
  const LongToken = require('./models/LongToken');

  await mongoose.connect(process.env.MONGO_URI || "mongodb+srv://monicanazi142003:y5Q3QJd7r129cI4B@cluster0.z2lry.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0");

  const tokenRecord = await LongToken.findOne({ tenentId }).sort({ createdAt: -1 });
  if (!tokenRecord) {
    fs.writeFileSync('investigate_out.txt', 'No token found for tenant');
    process.exit();
  }

  const token = tokenRecord.userAccessToken;
  const igid = tokenRecord.Instagramid;

  let out = `IGID: ${igid}\nTOKEN: ${token.substring(0, 20)}...\n\n`;

  const urlsToTest = [
    `https://graph.instagram.com/v23.0/me?access_token=${token}&fields=id,username`,
    `https://graph.instagram.com/me?access_token=${token}&fields=id,username`,
    `https://graph.facebook.com/v23.0/me?access_token=${token}&fields=id,name`,
    `https://graph.facebook.com/v23.0/${igid}?access_token=${token}&fields=id,name`
  ];

  for (let url of urlsToTest) {
    try {
      const res = await axios.get(url);
      out += `✅ SUCCESS: ${url}\n${JSON.stringify(res.data, null, 2)}\n\n`;
    } catch (e) {
      out += `❌ FAIL: ${url}\n${e.message}\nRESPONSE: ${JSON.stringify(e.response?.data || 'none', null, 2)}\n\n`;
    }
  }

  fs.writeFileSync('investigate_out.txt', out);
  console.log("Done. Check investigate_out.txt");
  process.exit();
}

investigate();
