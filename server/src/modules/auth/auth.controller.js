import { promisify } from "node:util";
import { ZodError } from "zod";
import { authenticateUser } from "./auth.service.js";

export async function login(req, res) {
    // Keep authentication responses out of caches.
    res.set("Cache-Control", "no-store");

    try {
        // Validate credentials and authenticate the user.
        const user = await authenticateUser(req.body);

        // Reject invalid credentials or inactive accounts.
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password.",
            });
        }

        // Create a fresh authenticated session.
        await startLoginSession(req, user.id);

        // Return safe user details after session creation.
        return res.status(200).json({
            success: true,
            user,
        });

    } catch (error) {
        // Handle invalid login input.
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid login input.",
            });
        }

        // Never expose internal errors to the client.
        return res.status(500).json({
            success: false,
            message: "Unable to process login.",
        });
    }
}

// Create and persist a fresh authenticated session.
async function startLoginSession(req, userId) {
    try {
        // Replace the previous session ID.
        await promisify(req.session.regenerate).call(req.session);

        // Store required authentication information.
        req.session.userId = userId;
        req.session.authenticatedAt = Date.now();

        // Confirm session storage before returning HTTP 200.
        await promisify(req.session.save).call(req.session);

    } catch (error) {
        // Prevent cookie issuance if storage fails.
        req.session = null;

        throw error;
    }
}

// Return only the profile verified by requireAuth.
export function getMe(req, res) {
    return res.status(200).json({
        success: true,
        user: req.user,
    });
}

export async function logout(req, res) {
    res.set("Cache-Control", "no-store");

    // Reject simple cross-site form submissions.
    if (req.get("X-QC-Request") !== "1") {
        return res.status(403).json({ success: false });
    }

    try {
        // Only destroy an existing authenticated session.
        if (req.session.userId) {
            await promisify(req.session.destroy).call(req.session);
        }

        res.clearCookie("moulding.sid", { path: "/" });
        return res.status(204).end();

    } catch {
        // Allow retry if the store could not confirm deletion.
        return res.status(500).json({
            success: false,
            message: "Unable to log out.",
        });
    }
}