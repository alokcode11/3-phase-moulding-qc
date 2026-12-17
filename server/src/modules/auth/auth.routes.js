import { Router } from "express";

import { login, getMe, logout } from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";

// Create authentication router.
const router = Router();

// Verify credentials and create a session.
router.post("/login", login);

// End the current session and clear its cookie.
router.post("/logout", logout);

// Retrieve the authenticated user.
router.get("/me", requireAuth, getMe);

export default router;