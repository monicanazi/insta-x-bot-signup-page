const mongoose = require('mongoose');

const connectWithRetry = async () => {
  const mongoURI = process.env.MONGO_URI || 'mongodb://localhost:27017/instaxbot';
  try {
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
      heartbeatFrequencyMS: 1000,
      retryWrites: true,
      w: 'majority'
    });
    console.log('MongoDB Connected Successfully');
  } catch (error) {
    console.error('MongoDB Connection Error:', error.message);
    if (mongoURI !== 'mongodb://localhost:27017/instaxbot') {
      console.log('Attempting connection to local MongoDB fallback...');
      try {
        await mongoose.disconnect();
        await mongoose.connect('mongodb://localhost:27017/instaxbot', {
          serverSelectionTimeoutMS: 5000,
          heartbeatFrequencyMS: 1000,
          retryWrites: true,
          w: 'majority'
        });
        console.log('MongoDB Connected Successfully to local fallback (localhost)');
        return;
      } catch (localErr) {
        console.error('Local MongoDB fallback connection failed:', localErr.message);
      }
    }
    console.log('Retrying connection in 5 seconds...');
    setTimeout(connectWithRetry, 5000);
  }
};

const connectDB = async () => {
  try {
    // Initial connection
    await connectWithRetry();

    // Handle disconnection events
    mongoose.connection.on('disconnected', () => {
      console.log('MongoDB disconnected! Attempting to reconnect...');
      connectWithRetry();
    });

    // Handle connection errors
    mongoose.connection.on('error', (error) => {
      console.error('MongoDB connection error:', error);
      mongoose.disconnect();
    });

    // Handle process termination
    process.on('SIGINT', async () => {
      try {
        await mongoose.connection.close();
        console.log('MongoDB connection closed through app termination');
        process.exit(0);
      } catch (err) {
        console.error('Error during MongoDB disconnection:', err);
        process.exit(1);
      }
    });

  } catch (error) {
    console.error('Fatal MongoDB Connection Error:', error);
    process.exit(1);
  }
};
module.exports = connectDB;
