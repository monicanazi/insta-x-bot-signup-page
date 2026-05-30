const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const fs = require('fs');

router.get('/', async (req, res) => {
  try {
    const collections = ['longtokens', 'profiles', 'signups', 'newusers', 'messages'];
    let out = '';
    for (const colName of collections) {
      const data = await mongoose.connection.db.collection(colName).find({}).toArray();
      out += `=== COLLECTION: ${colName} (count: ${data.length}) ===\n`;
      out += JSON.stringify(data, null, 2) + '\n\n';
    }
    fs.writeFileSync('db_dump.txt', out);
    console.log("DB Dump written to db_dump.txt successfully");
  } catch (err) {
    console.error("DB Dump failed:", err);
  }

  res.json({
    facebookAppId: process.env.APP_ID || '',
    instagramClientId: process.env.CLIENT_ID || ''
  });
});

module.exports = router;
