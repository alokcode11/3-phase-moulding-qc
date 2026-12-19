import test from "node:test";

import assert from "node:assert/strict";

import { once } from "node:events";

import mongoose from "mongoose";

import session from "express-session";

import createApp from "../src/app.js";

import Device from "../src/modules/auth/trusted-device.model.js";

import User from "../src/modules/users/user.model.js";

import {
    generateDeviceToken,
    hashDeviceToken,
} from "../src/utils/device-token.js";

import {
    nextIdleExpiry,
} from "../src/modules/auth/device-expiry.js";

const day = 86400000;

const policy = {
    idleMs: 30 * day,
    absoluteMs: 90 * day,
};

// Test 1: Verify expiration boundaries and revocation.
test("caps renewal and rejects expired, revoked or malformed records", () => {
    const now = Date.now();

    const doc = {
        createdAt: new Date(now - day),

        lastUsedAt: new Date(now - day),

        idleExpiresAt: new Date(now + day),

        absoluteExpiresAt: new Date(now + day),

        revokedAt: null,
    };

    assert.equal(
        +nextIdleExpiry(doc, policy, now),
        now + day
    );

    for (const patch of [
        { revokedAt: new Date() },
        { lastUsedAt: new Date(now + 1) },
        { idleExpiresAt: new Date(now) },
        { createdAt: undefined },
        { absoluteExpiresAt: new Date(now) },
    ]) {
        assert.equal(
            nextIdleExpiry(
                { ...doc, ...patch },
                policy,
                now
            ),
            null
        );
    }

    // Verify stricter inactivity policies.
    assert.equal(
        nextIdleExpiry(
            doc,
            { ...policy, idleMs: day },
            now
        ),
        null
    );

    // Verify stricter absolute expiration policies.
    assert.equal(
        nextIdleExpiry(
            doc,
            {
                ...policy,
                absoluteMs: day,
                idleMs: day,
            },
            now
        ),
        null
    );
});

// Create an isolated HTTP application.
// MongoDB operations are mocked for these tests.
async function setup(t) {
    const store = new session.MemoryStore();

    const app = createApp(store, {
        SESSION_SECRET: "a".repeat(64),

        NODE_ENV: "development",

        CLIENT_ORIGIN: "http://localhost:5173",
    });

    const server = app.listen(0, "127.0.0.1");

    t.after(() => server.close());

    await once(server, "listening");

    const url =
        "http://127.0.0.1:" +
        server.address().port +
        "/api/auth";

    const token = generateDeviceToken();

    // Create a dummy active employee.
    const user = {
        _id: new mongoose.Types.ObjectId(),
        name: "QA",
        role: "OPERATIONS",
        isActive: true,
    };

    // Create a dummy trusted device.
    const doc = {
        _id: new mongoose.Types.ObjectId(),

        userId: user._id,

        revokedAt: null,

        tokenHash: hashDeviceToken(token),

        createdAt: new Date(),

        lastUsedAt: new Date(),

        idleExpiresAt: new Date(
            Date.now() + day
        ),

        absoluteExpiresAt: new Date(
            Date.now() + 90 * day
        ),
    };

    // Mock employee database lookup.
    t.mock.method(
        User.collection,
        "findOne",
        async () => ({ ...user })
    );

    // Mock trusted device lookup.
    const reads = t.mock.method(
        Device.collection,
        "findOne",
        async filter => {
            if (
                filter.tokenHash &&
                filter.tokenHash !== doc.tokenHash
            ) {
                return null;
            }

            if (doc.revokedAt) {
                return null;
            }

            return { ...doc };
        }
    );

    // Simulate conditional token replacement.
    const write = async (filter, update) => {
        if (
            doc.revokedAt ||
            (
                filter.tokenHash &&
                filter.tokenHash !== doc.tokenHash
            )
        ) {
            return {
                acknowledged: true,
                modifiedCount: 0,
            };
        }

        // Simulate matching previously consumed credentials.
        const history = doc.usedTokenHashes ??= [];

        if (
            filter.usedTokenHashes &&
            !history.includes(filter.usedTokenHashes)
        ) {
            return {
                acknowledged: true,
                modifiedCount: 0,
            };
        }

        // Simulate the maximum permitted history size.
        if (
            filter["usedTokenHashes.8191"] &&
            history.length >= 8192
        ) {
            return {
                acknowledged: true,
                modifiedCount: 0,
            };
        }

        // Simulate atomic credential history updates.
        if (update.$push) {
            history.push(update.$push.usedTokenHashes);
        }

        Object.assign(doc, update.$set);

        return {
            acknowledged: true,
            modifiedCount: 1,
        };
    };

    const writes = t.mock.method(
        Device.collection,
        "updateOne",
        write
    );

    t.mock.method(
        Device.collection,
        "updateMany",
        write
    );

    const cookie = "moulding.device=" + token;

    // Send a renewal request.
    const renew = (value = cookie, header = "1") =>
        fetch(url + "/renew", {
            method: "POST",

            headers: {
                cookie: value,
                "X-QC-Request": header,
            },
        });

    // Retrieve authenticated user details.
    const me = value =>
        fetch(url + "/me", {
            headers: {
                cookie: value,
            },
        });

    return {
        store,
        doc,
        user,
        reads,
        writes,
        renew,
        me,
    };
}

// Test 2: Reject invalid requests before database access.
test("rejects missing header or invalid cookies before DB access", async t => {
    const { renew, reads } = await setup(t);

    assert.equal(
        (await renew(undefined, "")).status,
        403
    );

    for (const value of [
        "",
        "moulding.device=bad",
    ]) {
        assert.equal(
            (await renew(value)).status,
            401
        );
    }

    assert.equal(reads.mock.callCount(), 0);
});

// Test 3: Verify successful rotation and live device revocation.
test("rotation succeeds and live revocation blocks me", async t => {
    const {
        renew,
        me,
        writes,
        doc,
    } = await setup(t);

    const old = doc.tokenHash;

    // Perform a successful renewal.
    const ok = await renew();

    assert.equal(ok.status, 200);

    const headers = ok.headers.getSetCookie();

    // Verify the persistent authentication cookie.
    assert.ok(
        headers.some(h =>
            /^moulding\.device=td1_/.test(h) &&
            /HttpOnly/.test(h)
        )
    );

    // Verify standard session creation.
    assert.ok(
        headers.some(h =>
            /^moulding\.sid=/.test(h)
        )
    );

    // Verify safe response fields.
    assert.deepEqual(
        Object.keys((await ok.json()).user).sort(),
        ["id", "name", "role"]
    );

    // Confirm credential rotation.
    assert.ok(doc.tokenHash !== old);

    assert.ok(
        writes.mock.calls[0].arguments[0].tokenHash === old
    );

    const cookies = headers
        .map(h => h.split(";")[0])
        .join("; ");

    // Verify the new authenticated session.
    assert.equal(
        (await me(cookies)).status,
        200
    );

    // Reject unnecessary renewal.
    assert.equal(
        (await renew(cookies)).status,
        409
    );

    // Revoke the device and reject its current session.
    doc.revokedAt = new Date();

    assert.equal(
        (await me(cookies)).status,
        401
    );
});

// Test 4: Reject inactive employees.
test("inactive account loses device trust", async t => {
    const {
        renew,
        user,
        doc,
    } = await setup(t);

    user.isActive = false;

    assert.equal(
        (await renew()).status,
        401
    );

    assert.ok(doc.revokedAt);
});

// Test 5: Verify cleanup after session storage failure.
test("failed session save revokes the rotated credential", async t => {
    const {
        renew,
        store,
        doc,
    } = await setup(t);

    t.mock.method(
        store,
        "set",
        (id, data, done) =>
            done(new Error("Mock outage"))
    );

    const response = await renew();

    assert.equal(response.status, 500);

    assert.ok(
        !response.headers.has("set-cookie")
    );

    assert.ok(doc.revokedAt);
});

// Test 6: Duplicate renewal must revoke affected device trust.
test("duplicate renewal revokes the winning device", async t => {
    const {
        renew,
        doc,
        me,
    } = await setup(t);

    const responses = await Promise.all([
        renew(),
        renew(),
    ]);

    assert.deepEqual(
        responses.map(r => r.status).sort(),
        [200, 401]
    );

    const ok = responses.find(r => r.ok);

    const cookies = ok.headers
        .getSetCookie()
        .map(h => h.split(";")[0])
        .join("; ");

    // Verify reuse detection.
    assert.ok(
        doc.reuseDetectedAt instanceof Date
    );

    // Reject the session belonging to the revoked device.
    assert.equal(
        (await me(cookies)).status,
        401
    );
});

// Test 7: Detect reuse across multiple credential generations.
test("older token reuse revokes the latest linked session", async t => {
    const {
        renew,
        me,
        doc,
    } = await setup(t);

    // Perform the first rotation.
    const first = await renew();

    const next = first.headers
        .getSetCookie()
        .find(h => h.startsWith("moulding.device="))
        .split(";")[0];

    // Perform the second rotation.
    const second = await renew(next);

    assert.equal(second.status, 200);

    const cookies = second.headers
        .getSetCookie()
        .map(h => h.split(";")[0])
        .join("; ");

    // Verify the current session is initially valid.
    assert.equal(
        (await me(cookies)).status,
        200
    );

    assert.equal(
        doc.usedTokenHashes.length,
        2
    );

    // Simulate reuse of the original dummy credential.
    assert.equal(
        (await renew()).status,
        401
    );

    // Verify automatic device revocation.
    assert.ok(
        doc.revokedAt instanceof Date
    );

    assert.ok(
        doc.reuseDetectedAt instanceof Date
    );

    // The latest linked session must also be rejected.
    assert.equal(
        (await me(cookies)).status,
        401
    );
});

// Test 8: Unknown credentials must not revoke valid devices.
test("unknown token cannot revoke a valid device", async t => {
    const {
        renew,
        doc,
    } = await setup(t);

    const unknown =
        "moulding.device=" + generateDeviceToken();

    assert.equal(
        (await renew(unknown)).status,
        401
    );

    assert.equal(doc.revokedAt, null);

    // The legitimate device must still work.
    assert.equal(
        (await renew()).status,
        200
    );
});

// Test 9: Prevent unlimited credential history growth.
test("rotation stops at the history limit", async t => {
    const {
        renew,
        doc,
    } = await setup(t);

    doc.usedTokenHashes = Array(8192)
        .fill("a".repeat(64));

    const hash = doc.tokenHash;

    assert.equal(
        (await renew()).status,
        401
    );

    assert.ok(doc.tokenHash === hash);
});

// Test 10: Prevent disclosure of credential history.
test("history stays hidden in document output", () => {
    const device = new Device({
        usedTokenHashes: [
            "a".repeat(64),
        ],
    });

    assert.equal(
        Device.schema.path("usedTokenHashes")
            .options.select,
        false
    );

    assert.ok(
        !("usedTokenHashes" in device.toJSON())
    );

    assert.ok(
        !("usedTokenHashes" in device.toObject())
    );
});