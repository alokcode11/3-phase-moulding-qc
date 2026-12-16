import express from "express";
import cors from "cors";
import session from "express-session";

import { buildSessionOptions } from "./config/session.js";
import authRoutes from "./modules/auth/auth.routes.js";

// Use MongoDB at runtime and a separate store in tests.
export default function createApp(store, env = process.env) {
    const app = express();

    // Ensure the frontend origin is configured.
    if (!env.CLIENT_ORIGIN) {
        throw new Error("CLIENT_ORIGIN is missing");
    }

    // Allow credentialed requests from the frontend.
    app.use(
        cors({
            origin: env.CLIENT_ORIGIN,
            credentials: true,
        })
    );

    // Parse incoming JSON requests.
    app.use(express.json());

    // Health checks do not need a session.
    app.get("/api/health", (req, res) => {
        res.json({
            success: true,
            message: "Moulding QC server is running",
        });
    });

    // Attach the session before authentication routes.
    app.use(session(buildSessionOptions(store, env)));

    // Register authentication routes.
    app.use("/api/auth", authRoutes);

    return app;
}