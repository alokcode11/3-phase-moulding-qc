import test from "node:test";
import assert from "node:assert/strict";

import {
    generateDeviceToken,
    hashDeviceToken,
} from "../src/utils/device-token.js";

// Test 1: Verify token format and uniqueness.
test("generates distinct versioned tokens", () => {
    const token = generateDeviceToken();

    assert.ok(/^td1_[a-f0-9]{64}$/.test(token));

    assert.ok(token !== generateDeviceToken());
});

// Test 2: Verify consistent hashing for database lookup.
test("creates a stable digest for database lookup", () => {
    const token = generateDeviceToken();

    const hash = hashDeviceToken(token);

    assert.ok(/^[a-f0-9]{64}$/.test(hash));

    assert.ok(hash === hashDeviceToken(token));

    assert.ok(
        hash !== hashDeviceToken(generateDeviceToken())
    );
});

// Test 3: Prevent a stored digest from being used as a token.
test("rejects a stored digest as a login token", () => {
    const hash = hashDeviceToken(generateDeviceToken());

    assert.equal(hashDeviceToken(hash), null);
});

// Test 4: Reject malformed authentication cookies.
test("rejects malformed cookies", () => {
    const token = generateDeviceToken();

    for (const value of [
        null,
        undefined,
        123,
        {},
        [],
        "",
        token.slice(1),
        token + "a",
        token + "\n",
        "td1_" + "z".repeat(64),
    ]) {
        assert.equal(hashDeviceToken(value), null);
    }
});