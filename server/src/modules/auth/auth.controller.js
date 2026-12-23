import { promisify } from "node:util";
import { ZodError } from "zod";
import { authenticateUser } from "./auth.service.js";
import { parse } from "cookie";
import { rotateDevice } from "./renewal.service.js";

import {
    registerTrustedDevice,
    revokeDevice,
} from "./trusted-device.service.js";

const key = "moulding.device";

const path = "/api/auth";

// Read the persistent device cookie.
function currentToken(req) {
    return parse(req.headers.cookie ?? "")[key];
}

export async function login(req, res) {
    // Keep authentication responses out of caches.
    res.set("Cache-Control", "no-store");

    try {
        // Validate credentials and authenticate the user.
        const authentication = await authenticateUser(req.body);

        // Reject invalid credentials or inactive accounts.
        if (!authentication) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password.",
            });
        }

        const { user, authVersion } = authentication;

        // Replace any trust previously held by this browser.
        const old = currentToken(req);

        await revokeDevice(old, req.session.deviceId);

        // Create a session with the validated device preference.
        const device = await startLoginSession(
            req,
            user.id,
            authVersion,
            req.body.rememberMe === true
        );

        // Issue a persistent cookie only after successful registration.
        if (device) {
            res.cookie(key, device.token, {
                path,
                httpOnly: true,
                sameSite: "lax",
                secure: req.session.cookie.secure,
                expires: device.expires,
            });

        } else if (old) {
            // Remove previous trust when standard login is selected.
            res.clearCookie(key, { path });
        }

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
async function startLoginSession(req, userId, authVersion, remember) {
    let device;

    try {
        // Rotate the session ID after authentication.
        await promisify(req.session.regenerate).call(req.session);

        req.session.userId = userId;
        req.session.authVersion = authVersion;
        req.session.authenticatedAt = Date.now();

        // Register only after successful credential verification.
        if (remember) {
            device = await registerTrustedDevice(
                userId,
                req.app.locals.devicePolicy,
                authVersion
            );

            req.session.deviceId = device.deviceId;
        }

        // Confirm session persistence before issuing cookies.
        await promisify(req.session.save).call(req.session);

        return device;

    } catch (error) {
        // Never issue a cookie for a failed session write.
        req.session = null;

        // Revoke newly registered trust if session saving fails.
        if (device) {
            await revokeDevice(
                device.token,
                device.deviceId
            );
        }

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
        // Revoke persistent authentication before ending the session.
        const token = currentToken(req);

        await revokeDevice(token, req.session.deviceId);

        // Remove the persistent device cookie.
        if (token) {
            res.clearCookie(key, { path });
        }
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

// Restore authentication using a trusted device credential.
export async function renew(req, res) {
    // Prevent authentication response caching.
    res.set("Cache-Control", "no-store");

    // Require the application security header.
    if (req.get("X-QC-Request") !== "1") {
        return res.status(403).json({
            success: false,
        });
    }

    // Prevent unnecessary renewal of an existing session.
    if (req.session.userId) {
        return res.status(409).json({
            success: false,
            message: "Session already exists.",
        });
    }

    let device;

    try {
        // Verify the trusted device and rotate its credential.
        device = await rotateDevice(
            currentToken(req),
            req.app.locals.devicePolicy
        );

        // Reject missing, expired or revoked credentials.
        if (!device) {
            // Avoid clearing a valid parallel renewal cookie.
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        // Generate a fresh session ID.
        await promisify(
            req.session.regenerate
        ).call(req.session);

        // Store only required authentication information.
        req.session.userId = device.user.id;
        req.session.authVersion = device.authVersion;

        req.session.deviceId = device.deviceId;

        req.session.authenticatedAt = Date.now();

        // Confirm session persistence before issuing cookies.
        await promisify(
            req.session.save
        ).call(req.session);

        // Issue the rotated persistent cookie.
        res.cookie(key, device.token, {
            path,

            httpOnly: true,

            sameSite: "lax",

            secure: req.session.cookie.secure,

            expires: device.expires,
        });

        // Expose only the approved user profile.
        return res.status(200).json({
            success: true,
            user: device.user,
        });

    } catch {
        // Attempt cleanup if session creation fails after rotation.
        if (device) {
            const failed = req.session;

            req.session = null;

            // Attempt both cleanup operations independently.
            const cleanup = await Promise.allSettled([
                revokeDevice(
                    device.token,
                    device.deviceId
                ),

                failed
                    ? promisify(failed.destroy).call(failed)
                    : Promise.resolve(),
            ]);

            // Never log authentication credentials.
            if (
                cleanup.some(
                    item => item.status === "rejected"
                )
            ) {
                console.error(
                    "Session renewal cleanup failed"
                );
            }
        }

        return res.status(500).json({
            success: false,
            message: "Unable to renew session.",
        });
    }
}
