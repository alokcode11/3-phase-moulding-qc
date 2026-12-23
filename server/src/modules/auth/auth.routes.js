import { Router } from "express";

import {
    login,
    getMe,
    logout,
    renew,
} from "./auth.controller.js";

import { requireAuth } from "./auth.middleware.js";

import {
    forgotPassword,
    resetPassword,
    limitRecovery,
} from "./password-reset.controller.js";

// Create authentication router.
const router = Router();

// Verify credentials and create a session.
router.post("/login", login);

router.post("/forgot-password", limitRecovery, forgotPassword);
router.post("/reset-password", limitRecovery, resetPassword);

// End the session and revoke device trust.
router.post("/logout", logout);

// Retrieve authenticated user information.
router.get("/me", requireAuth, getMe);

// Restore an expired session using a trusted device.
router.post("/renew", renew);

export default router;
