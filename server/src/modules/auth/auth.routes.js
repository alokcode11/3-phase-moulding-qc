import { Router } from "express";

import { login, getMe } from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";

// Create authentication router.
const router = Router();

// Public route: verify credentials and create a session.
router.post("/login", login);

// Protected route: retrieve the authenticated user.
router.get("/me", requireAuth, getMe);

export default router;