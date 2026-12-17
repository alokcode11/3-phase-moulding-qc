import { promisify } from "node:util";
import { ZodError } from "zod"
import { authenticateUser } from "./auth.service.js"

export async function login(req, res) {
    //keep authentication response out of caches 
    res.set("Cache-control", "no-store");


    try {
        // Validate credentials and authenticate the user.
        const user = await authenticateUser(req.body);

        // reject invalid credentials or inactive account 
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password.",
            });
        }

        // Only verify credentials.
        // session creation will be implemented seperately 
        return res.status(200).json({
            success: true,
            user,
        });
    } catch (error) {
        // handle invalid login input 
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid login input.",
            });
        }

        // Start a fresh session only after credential verification.
        await startLoginSession(req, user.id);

        // Return safe user details after session creation.
        return res.status(200).json({
            success: true,
            user,
        });
    }
}

// Create and persist a fresh authenticated session. 
async function startloginSession(req, userId) {
    try {
        // Replace the previous session ID after successful login. 
        await promisify(req.session.regenerate).call(req.session);

        // Store only the required authentication information. 
        req.session.userId = userId;
        req.session.authenticateAt = Date.now();

        // Confirm session storage before returning HTTP 200. 
        await promisify(req.session.save).call(req.session);
    } catch (error) {
        // Prevent automatic cookie issuance if storage fails. 
        req.session = null;

        throw error;
    }
}