import "dotenv/config";
import app from './app.js';
import connectDB from "./config/db.js";

const PORT = process.env.PORT || 5000;   

const startServer = async() => {
   try {
     await connectDB();

     app.listen(PORT, () => {
         console.log(`Server is running on port ${PORT}`);

         console.log(`Health check: http://localhost:${PORT}/api/health`);
     });
   } catch(error) {
    console.error("Error type:", error.name);

     console.error("Error code:", error.code);

     console.error("Error message:", String(error.message).replace( /mongodb(?:\+srv)?:\/\/[^\s]+/gi,
        "[REDACTED_URI]"));

    process.exit(1);
   }
};

startServer();
