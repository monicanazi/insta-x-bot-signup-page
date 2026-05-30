const mongoose = require('mongoose');
const LongToken = require('./models/LongToken');
const MessengerToken = require('./models/MessengerToken');
const Signup = require('./models/Signup');

const mongoURI = "mongodb://techvaseegrah:sangari4321*@cluster0-shard-00-00.cv0v1.mongodb.net:27017,cluster0-shard-00-01.cv0v1.mongodb.net:27017,cluster0-shard-00-02.cv0v1.mongodb.net:27017/test?ssl=true&replicaSet=atlas-v8wqnc-shard-0&authSource=admin&retryWrites=true&w=majority";

async function run() {
  try {
    await mongoose.connect(mongoURI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log("Connected to MongoDB successfully\n");

    const signups = await Signup.find({});
    console.log("--- SIGNUPS ---");
    console.log(JSON.stringify(signups, null, 2));

    const longTokens = await LongToken.find({});
    console.log("\n--- LONG TOKENS ---");
    console.log(JSON.stringify(longTokens, null, 2));

    const messengerTokens = await MessengerToken.find({});
    console.log("\n--- MESSENGER TOKENS ---");
    console.log(JSON.stringify(messengerTokens, null, 2));

    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
  }
}

run();
