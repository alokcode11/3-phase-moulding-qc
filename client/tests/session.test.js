import test from "node:test";

import assert from "node:assert/strict";

import { restoreSession } from "../src/session.js";

// Test 1: Prevent duplicate renewal attempts.
test("deduplicates concurrent checks and renews once on 401", async t => {
    const calls = [];

    t.mock.method(
        globalThis,
        "fetch",
        async (url, options) => {
            calls.push({
                url,
                options,
            });

            return calls.length === 1
                ? new Response(null, {
                    status: 401,
                })
                : Response.json({
                    user: {
                        name: "QA",
                    },
                });
        }
    );

    // Simulate two callers requesting authentication.
    const [a, b] = await Promise.all([
        restoreSession(),
        restoreSession(),
    ]);

    assert.deepEqual(a, {
        name: "QA",
    });

    assert.deepEqual(a, b);

    // One session check and one renewal request.
    assert.equal(calls.length, 2);

    assert.equal(
        calls[1].url,
        "/api/auth/renew"
    );

    assert.equal(
        calls[1].options.credentials,
        "include"
    );

    assert.equal(
        calls[1].options.headers["X-QC-Request"],
        "1"
    );
});

// Test 2: Prevent retry loops and unnecessary renewal.
test("does not renew on server failure or loop on rejection", async t => {
    const request = t.mock.method(
        globalThis,
        "fetch",
        async () =>
            new Response(null, {
                status: 500,
            })
    );

    // A server error must not trigger automatic renewal.
    await assert.rejects(
        restoreSession(),
        /Unable/
    );

    assert.equal(
        request.mock.callCount(),
        1
    );

    // Simulate rejected authentication and renewal.
    request.mock.mockImplementation(
        async () =>
            new Response(null, {
                status: 401,
            })
    );

    assert.equal(
        await restoreSession(),
        null
    );

    assert.equal(
        request.mock.callCount(),
        3
    );
});