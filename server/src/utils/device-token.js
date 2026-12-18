import { randomBytes, createHash } from "node:crypto";

// Generate a versioned token with 256 random bits.
export function generateDeviceToken() {
    return "td1_" + randomBytes(32).toString("hex");
}

// Reject malformed cookies before any database lookup.
export function hashDeviceToken(token) {
    if (
        typeof token !== "string" ||
        !/^td1_[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    return createHash("sha256")
        .update(token)
        .digest("hex");
}