import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Device from "../src/modules/auth/trusted-device.model.js";

// Use dummy data without connecting to Atlas.
function sample() {
    const now = Date.now();

    return {
        userId: new mongoose.Types.ObjectId(),
        tokenHash: "a".repeat(64),
        lastUsedAt: new Date(now),
        idleExpiresAt: new Date(now + 60000),
        absoluteExpiresAt: new Date(now + 120000),
    };
}

// Test 1: Validate a trusted device and protect its token hash.
test("accepts a device and hides the digest", async () => {
    const device = new Device(sample());

    await device.validate();

    assert.equal(device.revokedAt, null);

    assert.equal(
        Device.schema.path("tokenHash").options.select,
        false
    );

    assert.ok(!("tokenHash" in device.toJSON()));

    assert.ok(!("tokenHash" in device.toObject()));
});

// Test 2: Reject invalid accounts and token properties.
test("rejects invalid fields and raw token properties", async () => {
    for (const patch of [
        { userId: null },
        { tokenHash: "bad" },
    ]) {
        await assert.rejects(
            new Device({ ...sample(), ...patch }).validate(),
            mongoose.Error.ValidationError
        );
    }

    assert.throws(
        () => new Device({ ...sample(), token: "dummy" }),
        mongoose.Error.StrictModeError
    );
});

// Test 3: Verify expiration boundaries.
test("checks both expiry boundaries", async () => {
    const data = sample();

    for (const idleExpiresAt of [
        data.lastUsedAt,
        new Date(+data.absoluteExpiresAt + 1),
    ]) {
        await assert.rejects(
            new Device({ ...data, idleExpiresAt }).validate(),
            /Invalid device expiry/
        );
    }

    // Idle expiry may equal the absolute deadline.
    await new Device({
        ...data,
        idleExpiresAt: data.absoluteExpiresAt,
    }).validate();
});

// Test 4: Verify index declarations.
test("declares unique and cleanup indexes", () => {
    const indexes = Device.schema.indexes();

    assert.ok(
        indexes.some(
            ([k, o]) => k.tokenHash === 1 && o.unique
        )
    );

    assert.ok(
        indexes.some(
            ([k, o]) =>
                k.absoluteExpiresAt === 1 &&
                o.expireAfterSeconds === 0
        )
    );
});