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

// Verify and rotate an existing trusted device credential.
export async function rotateDevice(token, policy) {
    const tokenHash = hashDeviceToken(token);

    // Reject missing or malformed authentication cookies.
    if (!tokenHash) {
        return null;
    }

    // Find the registered device using its token digest.
    const device = await Device.findOne({
        tokenHash,
        revokedAt: null,
    }).lean();

    // Reject expired or unavailable devices.
    if (!nextIdleExpiry(device, policy)) {
        return null;
    }

    // Retrieve current employee account information.
    const user = await User.findById(device.userId)
        .select("name role isActive")
        .lean();

    // Revoke device access for invalid or inactive accounts.
    if (
        user?.isActive !== true ||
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

    // Only one request can replace this exact token.
    // Never create a device during renewal.
    const result = await Device.updateOne(
        {
            _id: device._id,
            userId: device.userId,

            tokenHash,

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

    // Reject stale tokens or concurrent renewal attempts.
    if (result.modifiedCount !== 1) {
        return null;
    }

    // Return internal renewal details to the controller.
    return {
        user: {
            id: String(user._id),
            name: user.name,
            role: user.role,
        },

        deviceId: String(device._id),

        token: fresh,

        expires,
    };
}