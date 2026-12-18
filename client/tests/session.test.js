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

// Test 3: Another tab may have renewed between /me and /renew.
test("rechecks the session once after 409", async t => {
    const calls = [];

    t.mock.method(
        globalThis,
        "fetch",
        async url => {
            calls.push(url);

            // Simulate an expired session.
            if (calls.length === 1) {
                return new Response(null, {
                    status: 401,
                });
            }

            // Simulate authentication restored by another tab.
            if (calls.length === 2) {
                return new Response(null, {
                    status: 409,
                });
            }

            // Return the restored authenticated employee.
            return Response.json({
                user: {
                    name: "QA",
                },
            });
        }
    );

    const user = await restoreSession();

    assert.deepEqual(user, {
        name: "QA",
    });

    // Verify exactly one additional session check.
    assert.deepEqual(calls, [
        "/api/auth/me",
        "/api/auth/renew",
        "/api/auth/me",
    ]);
});

// Test 4: Separate module instances simulate two browser tabs.
test("two tabs renew only once", {
    skip: !globalThis.navigator?.locks,
}, async t => {
    const tab = await import(
        "../src/session.js?tab=2"
    );

    let active = false;

    let renewals = 0;

    // Simulate a shared browser authentication state.
    t.mock.method(
        globalThis,
        "fetch",
        async url => {
            if (url.endsWith("/renew")) {
                renewals++;

                active = true;
            }

            return active
                ? Response.json({
                    user: {
                        name: "QA",
                    },
                })
                : new Response(null, {
                    status: 401,
                });
        }
    );

    // Request authentication from two tabs simultaneously.
    const users = await Promise.all([
        restoreSession(),
        tab.restoreSession(),
    ]);

    // Only one renewal should be required.
    assert.equal(renewals, 1);

    // Both tabs should receive authenticated user details.
    assert.deepEqual(users, [
        { name: "QA" },
        { name: "QA" },
    ]);
});