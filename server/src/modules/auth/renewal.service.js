import Device from "./trusted-device.model.js";

import User from "../users/user.model.js";

import { ROLE_VALUES } from "../../constants/roles.js";

import {
    generateDeviceToken,
    hashDeviceToken,
} from "../../utils/device-token.js";

import { nextIdleExpiry } from "./device-expiry.js";

// Reject revoked devices even when a short session still exists.
export async function deviceAllowed(session, policy) {
    // Standard sessions do not have a trusted device.
    if (session.deviceId === undefined) {
        return true;
    }

    // Validate the stored device identifier.
    if (
        typeof session.deviceId !== "string" ||
        !/^[a-f0-9]{24}$/i.test(session.deviceId)
    ) {
        return false;
    }

    // Verify device ownership and revocation status.
    const device = await Device.findOne({
        _id: session.deviceId,
        userId: session.userId,
        revokedAt: null,
    }).lean();

    return nextIdleExpiry(device, policy) !== null;
}

// Revoke only the device that previously consumed this digest.
async function rejectReuse(tokenHash) {
    const now = new Date();

    await Device.updateOne(
        {
            usedTokenHashes: tokenHash,
            revokedAt: null,
        },
        {
            $set: {
                revokedAt: now,
                reuseDetectedAt: now,
            },
        }
    );

    // Return the same result for unknown and reused tokens.
    return null;
}

// Verify and rotate an existing trusted device credential.
export async function rotateDevice(token, policy) {
    const tokenHash = hashDeviceToken(token);

    // Reject missing or malformed authentication cookies.
    if (!tokenHash) {
        return null;
    }

    // Find the active device using the current token digest.
    const device = await Device.findOne({
        tokenHash,
        revokedAt: null,
    }).lean();

    // Check whether this was a previously consumed credential.
    if (!device) {
        return rejectReuse(tokenHash);
    }

    // Reject expired devices.
    if (!nextIdleExpiry(device, policy)) {
        return null;
    }

    // Retrieve current employee account information.
    const user = await User.findById(device.userId)
        .select("name role isActive +authVersion")
        .lean();

    // Revoke device access for invalid or inactive accounts.
    if (
        user?.isActive !== true ||
        (user.authVersion ?? 0) !== (device.authVersion ?? 0) ||
        !ROLE_VALUES.includes(user.role)
    ) {
        await Device.updateOne(
            {
                _id: device._id,
                revokedAt: null,
            },
            {
                $set: {
                    revokedAt: new Date(),
                },
            }
        );

        return null;
    }

    const now = Date.now();

    // Recheck expiration after the user database query.
    const expires = nextIdleExpiry(
        device,
        policy,
        now
    );

    if (!expires) {
        return null;
    }

    // Generate a fresh authentication credential.
    const fresh = generateDeviceToken();

    // Rotate the credential and preserve its previous digest
    // in the same atomic database update.
    const result = await Device.updateOne(
        {
            _id: device._id,

            userId: device.userId,

            tokenHash,

            // Stop at 8192 rotations instead of forgetting old digests.
            "usedTokenHashes.8191": {
                $exists: false,
            },

            revokedAt: null,

            idleExpiresAt: {
                $gt: new Date(now),
            },

            absoluteExpiresAt: {
                $gt: new Date(now),
            },

            createdAt: {
                $gt: new Date(
                    now - policy.absoluteMs
                ),
            },

            lastUsedAt: {
                $gt: new Date(
                    now - policy.idleMs
                ),
            },
        },
        {
            // Preserve the consumed credential digest.
            $push: {
                usedTokenHashes: tokenHash,
            },

            // Replace the current credential and update activity.
            $set: {
                tokenHash: hashDeviceToken(fresh),

                lastUsedAt: new Date(now),

                idleExpiresAt: expires,
            },
        },
        {
            runValidators: true,
        }
    );

    // Investigate credential reuse after a failed conditional update.
    if (result.modifiedCount !== 1) {
        return rejectReuse(tokenHash);
    }

    // Return internal renewal details to the controller.
    return {
        user: {
            id: String(user._id),
            name: user.name,
            role: user.role,
        },

        authVersion: user.authVersion ?? 0,
        deviceId: String(device._id),

        token: fresh,

        expires,
    };
}
