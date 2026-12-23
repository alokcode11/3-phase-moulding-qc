import Device from "./trusted-device.model.js";

import {
    generateDeviceToken,
    hashDeviceToken,
} from "../../utils/device-token.js";

// Call only after successful login and explicit device opt-in.
export async function registerTrustedDevice(userId, policy, authVersion = 0) {
    // Validate the authenticated user's MongoDB ID.
    if (
        typeof userId !== "string" ||
        !/^[a-f0-9]{24}$/i.test(userId)
    ) {
        throw new TypeError("Invalid user ID");
    }

    // Validate the trusted device expiration policy.
    const { idleMs, absoluteMs } = policy ?? {};

    if (
        !Number.isSafeInteger(idleMs) ||
        idleMs <= 0 ||
        !Number.isSafeInteger(absoluteMs) ||
        absoluteMs < idleMs
    ) {
        throw new TypeError("Invalid device policy");
    }

    // Generate a fresh authentication credential.
    const now = Date.now();

    const token = generateDeviceToken();

    // Persist only the digest and wait for database confirmation.
    const device = await Device.create({
        userId,
        authVersion,

        tokenHash: hashDeviceToken(token),

        lastUsedAt: new Date(now),

        idleExpiresAt: new Date(now + idleMs),

        absoluteExpiresAt: new Date(now + absoluteMs),
    });

    // Internal result for the controller.
    // Never send this object directly as a JSON response.
    return {
        deviceId: String(device._id),
        token,
        expires: device.idleExpiresAt,
    };
}

// Revoke browser credentials even if the short session expired.
export async function revokeDevice(token, deviceId) {
    const tokenHash = hashDeviceToken(token);

    const matches = [];

    if (tokenHash) {
        matches.push({ tokenHash });
    }

    if (deviceId) {
        matches.push({ _id: deviceId });
    }

    // Skip database operations without valid identifiers.
    if (!matches.length) {
        return;
    }

    // Mark matching active device credentials as revoked.
    await Device.updateMany(
        {
            revokedAt: null,
            $or: matches,
        },
        {
            $set: {
                revokedAt: new Date(),
            },
        }
    );
}
