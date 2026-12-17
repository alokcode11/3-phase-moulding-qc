import { promisify } from "node:util";
import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"

import session from "express-session";
import createApp from "../src/app.js";
import User from "../src/modules/users/user.model.js"
import { hashPassword } from "../src/utils/password.js"


test("Login HTTP response", async (t) => {

    // Keep a reference to inspect stored sessions during tests.
    const store = new session.MemoryStore();

    const app = createApp(store, {
        SESSION_SECRET: "a".repeat(64),
        NODE_ENV: "development",
        CLIENT_ORIGIN: "http://localhost:5173",
    });

    const server = app.listen(0, "127.0.0.1");

    //Close the temp server after testing
    t.after(() => server.close());

    await once(server, "listening");

    const input = {
        email: "qa@pgel.in",
        password: "DemoPass",
    };

    const profile = {
        id: "123",
        name: "QA",
        role: "OPERATIONS",
    };

    const hash = await hashPassword(input.password);

    //Send HTTP request and verify the response 
    async function post(body, status, expected, cookie = "") {
        const url = `http://127.0.0.1:${server.address().port}/api/auth/login`;

        const res = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Cookie: cookie,
            },
            body: JSON.stringify(body),
        });

        assert.equal(res.status, status);

        // Failed login attempts must not issue a session cookie.
        if (status !== 200) {
            assert.equal(res.headers.get("set-cookie"), null);
        }

        assert.equal(res.headers.get("cache-control"), "no-store");

        assert.deepEqual(await res.json(), expected);

        // Return the response cookie for session verification.
        return res.headers.get("set-cookie");
    }

    // Mock only the db operation
    const db = t.mock.method(User.collection, "findOne", async () => null);

    // Test 1: Empty JSON body
    await post({}, 400, {
        success: false,
        message: "Invalid login input.",
    });

    // Test 2: Missing email
    await post({ password: input.password }, 400, {
        success: false,
        message: "Invalid login input.",
    });

    // Test 3: Missing password
    await post({ email: input.email }, 400, {
        success: false,
        message: "Invalid login input.",
    });

    // Verify invalid requests never reach the database
    assert.equal(db.mock.callCount(), 0);

    //Test an unknown user. 
    await post(input, 401, {
        success: false,
        message: "Invalid email or password.",
    });

    // Test successfull authentication.
    db.mock.mockImplementation(async () => ({
        _id: profile.id,
        name: profile.name,
        role: profile.role,
        isActive: true,
        passwordHash: hash,
    }));

    // Verify successful login and cookie creation.
    const ok = {
        success: true,
        user: profile,
    };

    const first = await post(input, 200, ok);

    assert.match(first, /^moulding\.sid=/);
    assert.match(first, /HttpOnly/i);
    assert.match(first, /SameSite=Lax/i);

    // Reuse the first cookie to verify session ID rotation.
    const [oldCookie] = first.split(";");

    const second = await post(input, 200, ok, oldCookie);

    assert.match(second, /^moulding\.sid=/);

    assert.ok(second.split(";")[0] !== oldCookie);

    // Verify only the new session remains in the store.
    const records = Object.values(
        await promisify(store.all).call(store)
    );

    assert.equal(records.length, 1);

    assert.equal(records[0].userId, profile.id);

    assert.ok(
        Number.isSafeInteger(records[0].authenticatedAt)
    );

    // Verify that session storage failure rejects login.
    const write = t.mock.method(
        store,
        "set",
        (id, data, done) => {
            done(new Error("Test write failure"));
        }
    );

    await post(input, 500, {
        success: false,
        message: "Unable to process login.",
    });

    write.mock.restore();

    //Test db failure
    db.mock.mockImplementation(async () => {
        throw new Error("Internal database details.");
    });

    await post(input, 500, {
        success: false,
        message: "Unable to process login.",
    });
});