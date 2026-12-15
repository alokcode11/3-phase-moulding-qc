import express from "express";
import cors from "cors";

import authRoutes from "./modules/auth/auth.routes.js"

const app = express();

// Global Middleware
app.use(cors());
app.use(express.json());

// Health check 
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Moulding QC server is running"
    });
});

//Authentication routes
app.use("/api/auth", authRoutes);

export default app;