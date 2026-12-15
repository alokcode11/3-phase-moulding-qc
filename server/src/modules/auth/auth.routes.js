import { Router } from "express"
import { login } from "./auth.controller.js"

// Create authentication router 
const router = Router();

// Verify login credentials
router.post("/login", login);

export default router;