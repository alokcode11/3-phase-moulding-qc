//Establish connection with MongoDB
import mongoose from "mongoose";

const connectDB = async () => {

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing");
  }

  const conn = await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log("MongoDB conncted successfully");

  console.log(`Host: ${conn.connection.host}`);

  console.log(`Database: ${conn.connection.name}`);
};

export default connectDB;
