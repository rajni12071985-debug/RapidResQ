/**
 * config/db.js
 * ------------------------------------------------------------
 * MongoDB connection helper (Mongoose).
 *
 * Exposes a single `connectDB()` function that server.js calls
 * once on boot. Keeping the connection logic here (instead of
 * inline in server.js) makes it reusable and easy to test.
 * ------------------------------------------------------------
 */
const mongoose = require('mongoose');

/**
 * Establish the connection to MongoDB using MONGO_URI.
 * The process exits with a non-zero code if the DB is
 * unreachable, because the API is useless without it.
 */
const connectDB = async () => {
  try {
    // Mongoose 7+ no longer needs the old parser flags.
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`✅ MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`❌ MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
