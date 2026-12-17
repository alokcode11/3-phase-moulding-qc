import { promisify } from "node:util";

import User from "../users/user.model.js";
import { ROLE_VALUES } from "../../constants/roles.js";

export async function requireAuth(req, res, next) {
    // Prevent caching of authenticated responses.
    res.set("Cache-Control", "no-store");

    // Return a consistent unauthorized response.
    const deny = () => res.status(401).json({
        success: false,
        message: "Authentication required.",
    });

    // Retrieve the authenticated user ID from the session.
    const id = req.session?.userId;

    if (!id) {
        return deny();
    }

    try {
        // Enforce both the original login limit and the current policy.
        const start = req.session.authenticatedAt;
        const original = req.session.cookie.originalMaxAge;
        const limit = req.app.locals.sessionLimitMs;
        const now = Date.now();

        // Reject invalid timestamps and expired sessions.
        const validTime =
            Number.isSafeInteger(start) && start > 0 && start <= now &&
            Number.isSafeInteger(original) && original > 0 &&
            Number.isSafeInteger(limit) && limit > 0 &&
            now - start < Math.min(original, limit);

        // Read current permissions only for valid sessions.
        const user =
            validTime &&
                typeof id === "string" && /^[a-f0-9]{24}$/i.test(id)
                ? await User.findById(id)
                    .select("name role isActive")
                    .lean()
                : null;

        // Reject deleted, inactive or invalid accounts.
        if (
            user?.isActive !== true ||
            !ROLE_VALUES.includes(user.role)
        ) {
            // Invalidate the current session.
            await promisify(req.session.destroy).call(req.session);

            // Remove the invalid session cookie.
            res.clearCookie("moulding.sid", { path: "/" });

            return deny();
        }

        // Attach only approved user information.
        req.user = {
            id: String(user._id),
            name: user.name,
            role: user.role,
        };

    } catch {
        return res.status(500).json({
            success: false,
            message: "Unable to verify session.",
        });
    }

    // Continue to the protected controller.
    return next();
}
