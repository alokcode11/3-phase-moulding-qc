import Device from "./trusted-device.model.js";

export async function listDevices(userId) {
    const records = await Device.find({ userId })
        .select("_id createdAt lastUsedAt idleExpiresAt absoluteExpiresAt revokedAt")
        .sort({ createdAt: -1, _id: -1 })
        .lean();

    return records.map(device => ({
        id: String(device._id),
        createdAt: device.createdAt,
        lastUsedAt: device.lastUsedAt,
        idleExpiresAt: device.idleExpiresAt,
        absoluteExpiresAt: device.absoluteExpiresAt,
        revoked: device.revokedAt != null,
    }));
}

export async function revokeOwnedDevice(userId, deviceId) {
    const owner = { _id: deviceId, userId };
    const result = await Device.updateOne(
        { ...owner, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );

    // An already revoked device is a successful retry. Never query another owner.
    return result.matchedCount === 1 || Boolean(await Device.exists(owner));
}

export async function revokeAllDevices(userId) {
    // Each record competes with renewal on the same revokedAt predicate.
    await Device.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );
}
