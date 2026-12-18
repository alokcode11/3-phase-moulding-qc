const DAY_MS = 86_400_000;

// Accept only whole days within the configured safety limit.
function readDays(value, name, max) {
    if (
        typeof value !== "string" ||
        !/^[1-9][0-9]*$/.test(value) ||
        Number(value) > max
    ) {
        throw new Error(`${name} must be 1 to ${max} days`);
    }

    return Number(value);
}

// Build and validate the trusted device policy.
export function buildDevicePolicy(env = process.env) {
    const idle = readDays(
        env.TRUSTED_IDLE_DAYS ?? "30",
        "TRUSTED_IDLE_DAYS",
        30
    );

    const absolute = readDays(
        env.TRUSTED_ABSOLUTE_DAYS ?? "90",
        "TRUSTED_ABSOLUTE_DAYS",
        90
    );

    // Prevent conflicting expiration rules.
    if (idle > absolute) {
        throw new Error(
            "Idle lifetime cannot exceed absolute lifetime"
        );
    }

    // Prevent accidental runtime configuration changes.
    return Object.freeze({
        idleMs: idle * DAY_MS,
        absoluteMs: absolute * DAY_MS,
    });
}