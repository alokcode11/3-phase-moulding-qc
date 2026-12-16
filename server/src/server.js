import "dotenv/config";

import connectDB from "./config/db.js";

import mongoose from "mongoose";
import createApp from "./app.js";

import { createSessionStore } from "./config/session.store.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    // Reuse the connected MongoDB client before listening.
    const store = await createSessionStore(mongoose.connection);

    // Initialize Express with the MongoDB session store.
    const app = createApp(store);

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);

      console.log(`Health check: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("Error type:", error.name);

    console.error("Error code:", error.code);

    console.error("Error message:", String(error.message).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi,
      "[REDACTED_URI]"));

    process.exit(1);
  }
};

startServer();
