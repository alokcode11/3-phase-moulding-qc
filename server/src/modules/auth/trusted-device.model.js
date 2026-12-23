import mongoose from "mongoose";

// Never expose the stored digest in normal document output.
function redact(doc, result) {
    delete result.tokenHash;
    delete result.usedTokenHashes;
    delete result.__v;
    return result;
}

const schema = new mongoose.Schema({
    // Link the device to its registered user.
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        immutable: true,
    },

    authVersion: {
        type: Number,
        default: 0,
        immutable: true,
    },

    // Store only the hashed authentication token.
    tokenHash: {
        type: String,
        required: true,
        select: false,
        match: /^[a-f0-9]{64}$/,
    },

    // Retain only consumed token digests until device removal.
    usedTokenHashes: {
        type: [
            {
                type: String,
                match: /^[a-f0-9]{64}$/,
            },
        ],

        select: false,

        default: [],
    },

    // Record when a previously consumed token was reused.
    reuseDetectedAt: {
        type: Date,
        default: null,
    },

    // Track the last successful device usage.
    lastUsedAt: {
        type: Date,
        required: true,
    },

    // Expire devices after the permitted inactivity period.
    idleExpiresAt: {
        type: Date,
        required: true,
    },

    // Prevent unlimited authentication renewal.
    absoluteExpiresAt: {
        type: Date,
        required: true,
        immutable: true,
    },

    // Record when device access was revoked.
    revokedAt: {
        type: Date,
        default: null,
    },
}, {
    collection: "trusted_devices",

    timestamps: true,

    // Reject unexpected document properties.
    strict: "throw",

    toJSON: { transform: redact },

    toObject: { transform: redact },
});

// The idle deadline must stay within the fixed lifetime.
schema.pre("validate", function () {
    const { lastUsedAt, idleExpiresAt, absoluteExpiresAt } = this;

    if (!(lastUsedAt < idleExpiresAt &&
        idleExpiresAt <= absoluteExpiresAt)) {
        this.invalidate("idleExpiresAt", "Invalid device expiry");
    }
});

// Prevent duplicate token hashes.
schema.index({ tokenHash: 1 }, { unique: true });

// Support efficient lookup of previously consumed token hashes.
schema.index({ usedTokenHashes: 1 });

// Support user-specific device management.
schema.index({ userId: 1, revokedAt: 1 });

// Cleanup only. Renewal must check both deadlines and revocation.
schema.index(
    { absoluteExpiresAt: 1 },
    { expireAfterSeconds: 0 }
);

export default mongoose.model("TrustedDevice", schema);
