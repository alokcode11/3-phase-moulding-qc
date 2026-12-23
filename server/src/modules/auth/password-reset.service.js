import { createHash, randomBytes } from "node:crypto";
import User from "../users/user.model.js";
import { hashPassword } from "../../utils/password.js";

const minute = 60_000;
const clearReset = { resetDigest: 1, resetExpiresAt: 1, resetRequestedAt: 1 };

function digest(token) {
    return createHash("sha256").update(token).digest("hex");
}

export async function issueReset(email, mailer) {
    const token = randomBytes(32).toString("hex");
    const resetDigest = digest(token);
    const now = Date.now();

    // A new request replaces the old token. Enforce the cooldown across servers.
    const result = await User.updateOne({
        email,
        isActive: true,
        $or: [
            { resetRequestedAt: { $exists: false } },
            { resetRequestedAt: { $lte: new Date(now - minute) } },
        ],
    }, {
        $set: {
            resetDigest,
            resetRequestedAt: new Date(now),
            resetExpiresAt: new Date(now + 15 * minute),
        },
    });

    if (result.modifiedCount !== 1) return;

    try {
        await mailer.sendLink(email, token);
    } catch {
        // Do not accidentally clear a newer request on a delayed SMTP failure.
        await User.updateOne({ email, resetDigest }, { $unset: clearReset });
        throw new Error("Reset email delivery failed");
    }
}

export async function consumeReset(token, password, mailer) {
    const filter = {
        resetDigest: digest(token),
        isActive: true,
        resetExpiresAt: { $gt: new Date() },
    };

    // Reject invalid links before performing an expensive password hash.
    if (!await User.exists(filter)) return false;
    const passwordHash = await hashPassword(password);

    // Recheck expiry and consume exactly once, even for concurrent requests.
    const updated = await User.findOneAndUpdate(
        { ...filter, resetExpiresAt: { $gt: new Date() } },
        {
            $set: { passwordHash },
            $inc: { authVersion: 1 },
            $unset: clearReset,
        },
        { returnDocument: "after", projection: { email: 1 } }
    ).lean();

    if (!updated) return false;

    if (mailer) {
        mailer.sendConfirmation(updated.email).catch(() => {
            console.error("PQC password change notification failed");
        });
    }

    return true;
}
