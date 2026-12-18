import test from "node:test";
import assert from "node:assert/strict";

import { buildDevicePolicy } from "../src/config/device-policy.js";

const day = 86_400_000;

// Test 1: Verify default policy configuration.
test("defaults to 30 idle and 90 absolute days", () => {
    assert.deepEqual(buildDevicePolicy({}), {
        idleMs: 30 * day,
        absoluteMs: 90 * day,
    });
});

// Test 2: Verify minimum limits and immutable configuration.
test("allows equal limits at the minimum", () => {
    const policy = buildDevicePolicy({
        TRUSTED_IDLE_DAYS: "1",
        TRUSTED_ABSOLUTE_DAYS: "1",
    });

    assert.equal(policy.idleMs, day);
    assert.equal(policy.absoluteMs, day);
    assert.ok(Object.isFrozen(policy));
});

// Test 3: Reject malformed and excessive durations.
test("rejects invalid durations", () => {
    for (const value of ["", "0", "-1", "1.5", "7d", "31"]) {
        assert.throws(
            () => buildDevicePolicy({
                TRUSTED_IDLE_DAYS: value,
            }),
            /TRUSTED_IDLE_DAYS/
        );
    }

    assert.throws(
        () => buildDevicePolicy({
            TRUSTED_ABSOLUTE_DAYS: "91",
        }),
        /TRUSTED_ABSOLUTE_DAYS/
    );
});

// Test 4: Reject conflicting expiration rules.
test("rejects idle time longer than the absolute limit", () => {
    assert.throws(
        () => buildDevicePolicy({
            TRUSTED_ABSOLUTE_DAYS: "7",
        }),
        /cannot exceed/
    );
});