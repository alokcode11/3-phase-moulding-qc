import express from "express";
import cors from "cors";
import session from "express-session";

import { buildSessionOptions } from "./config/session.js";
import { buildDevicePolicy } from "./config/device-policy.js";
import { createRecoveryMailer } from "./config/recovery-mail.js";
import adminDeviceRoutes from "./modules/auth/admin-device.routes.js";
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

    // Build session options once during application startup.
    const options = buildSessionOptions(store, env);

    // Make the configured lifetime available to authentication middleware.
    app.locals.sessionLimitMs = options.cookie.maxAge;

    // Validate trusted device settings during application startup.
    app.locals.devicePolicy = buildDevicePolicy(env);

    app.locals.recoveryMailer = createRecoveryMailer(env);

    // Attach session middleware before authentication routes.
    app.use(session(options));

    // Register authentication routes.
    app.use("/api/auth", authRoutes);

    app.use("/api/admin/users", adminDeviceRoutes);

    return app;
}
