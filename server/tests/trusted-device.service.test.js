import test from "node:test";
import assert from "node:assert/strict";

import Device from "../src/modules/auth/trusted-device.model.js";

import {
    registerTrustedDevice,
} from "../src/modules/auth/trusted-device.service.js";

import {
    buildDevicePolicy,
} from "../src/config/device-policy.js";

import {
    hashDeviceToken,
} from "../src/utils/device-token.js";

// Use a dummy user ID and default device policy.
const id = "1234567890abcdef12345678";

const policy = buildDevicePolicy({});

// Test 1: Verify registration and secure token storage.
test("stores only the digest and correct deadlines", async (t) => {
    // Mock only the database write so Mongoose validation still runs.
    const insert = t.mock.method(
        Device.collection,
        "insertOne",
        async doc => ({
            acknowledged: true,
            insertedId: doc._id,
        })
    );

    const result = await registerTrustedDevice(id, policy);

    const [doc] = insert.mock.calls[0].arguments;

    // Verify device ownership and identification.
    assert.equal(String(doc.userId), id);

    assert.equal(String(doc._id), result.deviceId);

    // Verify that only the token digest is stored.
    assert.ok(
        doc.tokenHash === hashDeviceToken(result.token)
    );

    assert.ok(
        !JSON.stringify(doc).includes(result.token)
    );

    // Verify both expiration deadlines.
    assert.equal(
        doc.idleExpiresAt - doc.lastUsedAt,
        policy.idleMs
    );

    assert.equal(
        doc.absoluteExpiresAt - doc.lastUsedAt,
        policy.absoluteMs
    );

    assert.deepEqual(result.expires, doc.idleExpiresAt);

    assert.equal(doc.revokedAt, null);
});

// Test 2: Reject invalid input before database operations.
test("rejects invalid input before writing", async (t) => {
    const insert = t.mock.method(
        Device.collection,
        "insertOne",
        async () => ({})
    );

    await assert.rejects(
        registerTrustedDevice("bad", policy),
        /Invalid user ID/
    );

    await assert.rejects(
        registerTrustedDevice(id, {
            idleMs: 2,
            absoluteMs: 1,
        }),
        /Invalid device policy/
    );

    assert.equal(insert.mock.callCount(), 0);
});

// Test 3: Prevent successful registration after database failure.
test("rejects registration when the database fails", async (t) => {
    t.mock.method(
        Device.collection,
        "insertOne",
        async () => {
            throw new Error("Mock outage");
        }
    );

    await assert.rejects(
        registerTrustedDevice(id, policy),
        /Mock outage/
    );
});