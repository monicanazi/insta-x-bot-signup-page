const mongoose = require('mongoose');
const mongoURI = "mongodb://techvaseegrah:sangari4321*@cluster0-shard-00-00.cv0v1.mongodb.net:27017,cluster0-shard-00-01.cv0v1.mongodb.net:27017,cluster0-shard-00-02.cv0v1.mongodb.net:27017/test?ssl=true&replicaSet=atlas-v8wqnc-shard-0&authSource=admin&retryWrites=true&w=majority";

async function run() {
  await mongoose.connect(mongoURI);
  console.log('Connected to MongoDB');
  
  const LongToken = mongoose.model('LongToken', new mongoose.Schema({}, { strict: false }));
  const Signup = mongoose.model('Signup', new mongoose.Schema({}, { strict: false }));
  
  const tokens = await LongToken.find({});
  console.log('--- LONG TOKENS ---');
  console.log(JSON.stringify(tokens, null, 2));
  
  const signups = await Signup.find({});
  console.log('--- SIGNUPS ---');
  console.log(JSON.stringify(signups.map(s => ({ _id: s._id, email: s.email, name: s.name, fullname: s.fullname, username: s.username })), null, 2));

  await mongoose.disconnect();
}

run().catch(console.error);
