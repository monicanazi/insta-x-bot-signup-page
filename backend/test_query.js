const mongoose = require('mongoose');
const LongToken = require('./models/LongToken');

const mongoURI = "mongodb://techvaseegrah:sangari4321*@cluster0-shard-00-00.cv0v1.mongodb.net:27017,cluster0-shard-00-01.cv0v1.mongodb.net:27017,cluster0-shard-00-02.cv0v1.mongodb.net:27017/test?ssl=true&replicaSet=atlas-v8wqnc-shard-0&authSource=admin&retryWrites=true&w=majority";

async function run() {
  try {
    await mongoose.connect(mongoURI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log("Connected to MongoDB");

    const tokens = await LongToken.find({}).sort({ createdAt: -1 }).limit(10);
    console.log("Latest 10 tokens in database:");
    for (let t of tokens) {
      console.log({
        id: t._id,
        tenentId: t.tenentId,
        Instagramid: t.Instagramid,
        createdAt: t.createdAt,
        tokenPrefix: t.userAccessToken ? t.userAccessToken.substring(0, 30) + '...' : 'none'
      });
    }

    mongoose.disconnect();
  } catch (err) {
    console.error(err);
  }
}

run();
