// Read timestamps only from valid Date objects.
function time(value) {
    return value instanceof Date ? value.getTime() : NaN;
}

// Return the next permitted inactivity deadline.
// Never restore an expired or revoked device.
export function nextIdleExpiry(
    device,
    policy,
    now = Date.now()
) {
    // Reject missing or revoked devices.
    if (device?.revokedAt !== null) {
        return null;
    }

    const { idleMs, absoluteMs } = policy ?? {};

    // Reject invalid security configuration.
    if (
        !Number.isSafeInteger(idleMs) ||
        idleMs <= 0 ||
        !Number.isSafeInteger(absoluteMs) ||
        absoluteMs < idleMs
    ) {
        throw new TypeError("Invalid device policy");
    }

    // Read device timestamps.
    const created = time(device.createdAt);
    const last = time(device.lastUsedAt);
    const idle = time(device.idleExpiresAt);
    const absolute = time(device.absoluteExpiresAt);

    // Reject invalid timestamps and expired devices.
    if (
        !Number.isSafeInteger(now) ||
        !(
            created > 0 &&
            created <= now &&
            last > 0 &&
            last <= now &&
            now < idle &&
            idle <= absolute
        )
    ) {
        return null;
    }

    // Respect both the original and current security limits.
    const deadline = Math.min(
        absolute,
        created + absoluteMs
    );

    // Prevent renewal after inactivity or absolute expiry.
    if (
        now >= deadline ||
        now >= last + idleMs
    ) {
        return null;
    }

    // Never extend trust beyond the absolute deadline.
    return new Date(
        Math.min(now + idleMs, deadline)
    );
}