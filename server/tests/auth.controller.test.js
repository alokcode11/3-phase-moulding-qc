import { promisify } from "node:util";
import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"

import session from "express-session";
import createApp from "../src/app.js";
import User from "../src/modules/users/user.model.js"
import { hashPassword } from "../src/utils/password.js"

import Device from "../src/modules/auth/trusted-device.model.js";

import { hashDeviceToken, } from "../src/utils/device-token.js";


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

    // A string must not enable persistent login.
    await post({ ...input, rememberMe: "true" }, 400, {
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

    await t.test("Logout invalidates the current cookie", async (t) => {
        const url = `http://127.0.0.1:${server.address().port}/api/auth`;

        const cookie = second.split(";")[0];

        const logout = () => fetch(url + "/logout", {
            method: "POST",
            headers: {
                cookie,
                "X-QC-Request": "1",
            },
        });

        // A missing header must not end the session.
        const blocked = await fetch(url + "/logout", {
            method: "POST",
            headers: { cookie },
        });

        assert.equal(blocked.status, 403);

        // Simulate a failed deletion, then retry.
        const failure = t.mock.method(
            store,
            "destroy",
            (id, done) => {
                done(new Error("Mock outage"));
            }
        );

        assert.equal((await logout()).status, 500);

        failure.mock.restore();

        // Verify successful logout and cookie removal.
        const result = await logout();

        assert.equal(result.status, 204);

        assert.match(
            result.headers.get("set-cookie"),
            /^moulding\.sid=;/
        );

        assert.equal(
            await promisify(store.length).call(store),
            0
        );

        // Replay the old cookie and repeat logout.
        const replay = await fetch(url + "/me", {
            headers: { cookie },
        });

        assert.equal(replay.status, 401);

        assert.equal((await logout()).status, 204);
    });

    //Test db failure
    db.mock.mockImplementation(async () => {
        throw new Error("Internal database details.");
    });

    await post(input, 500, {
        success: false,
        message: "Unable to process login.",
    });
});

test("GET /me checks live permissions and revokes inactive sessions", async (t) => {

    // Keep the store accessible for session expiry testing.
    const store = new session.MemoryStore();

    const app = createApp(store, {
        SESSION_SECRET: "a".repeat(64),
        NODE_ENV: "development",
        CLIENT_ORIGIN: "http://localhost:5173",
    });

    const server = app.listen(0, "127.0.0.1");

    t.after(() => server.close());

    await once(server, "listening");

    const url = `http://127.0.0.1:${server.address().port}/api/auth`;

    // Use a valid MongoDB ID and a dummy account.
    const id = "1234567890abcdef12345678";

    const input = {
        email: "qa@pgel.in",
        password: "DemoPass",
    };

    const user = {
        _id: id,
        name: "QA",
        role: "OPERATIONS",
        isActive: true,
        passwordHash: await hashPassword(input.password),
    };

    // Simulate database availability.
    let offline = false;

    const db = t.mock.method(
        User.collection,
        "findOne",
        async () => {
            if (offline) {
                throw new Error("Mock outage");
            }

            return { ...user };
        }
    );

    // Helper to request current user details.
    const me = (cookie = "") =>
        fetch(url + "/me", {
            headers: { cookie },
        });

    // Test 1: Reject requests without authentication.
    assert.equal((await me()).status, 401);

    assert.equal(db.mock.callCount(), 0);

    // Test 2: Authenticate the dummy user.
    const login = await fetch(url + "/login", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
    });

    assert.equal(login.status, 200);

    const cookie = login.headers
        .get("set-cookie")
        .split(";")[0];

    // Test 3: Verify updated role without another login.
    user.role = "MANAGEMENT";

    const res = await me(cookie);

    assert.equal(res.status, 200);

    assert.equal(
        res.headers.get("cache-control"),
        "no-store"
    );

    assert.deepEqual(await res.json(), {
        success: true,
        user: {
            id,
            name: "QA",
            role: "MANAGEMENT",
        },
    });

    // Test 4: Handle database failure.
    offline = true;

    assert.equal((await me(cookie)).status, 500);

    offline = false;

    // Test 5: Reject a deactivated account.
    user.isActive = false;

    assert.equal((await me(cookie)).status, 401);

    // Test 6: Reactivation must not restore a destroyed session.
    user.isActive = true;

    assert.equal((await me(cookie)).status, 401);

    await t.test("Reject expired login with a live cookie", async () => {
        // Create a fresh authenticated session.
        const login = await fetch(url + "/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        });

        assert.equal(login.status, 200);

        const cookie = login.headers.get("set-cookie").split(";")[0];

        // Confirm the session works before expiry.
        assert.equal((await me(cookie)).status, 200);

        // Age the login while keeping the cookie valid.
        const records = await promisify(store.all).call(store);
        const [[sid, record]] = Object.entries(records);

        record.authenticatedAt = Date.now() - 30 * 60000;

        await promisify(store.set).call(store, sid, record);

        // Verify expiry is checked before querying the user.
        const count = db.mock.callCount();

        const denied = await me(cookie);

        assert.equal(denied.status, 401);

        assert.match(
            denied.headers.get("set-cookie"),
            /^moulding\.sid=;/
        );

        assert.equal(db.mock.callCount(), count);

        // Verify the expired session was destroyed.
        assert.equal(
            await promisify(store.length).call(store),
            0
        );

        // Reject subsequent attempts with the old cookie.
        assert.equal((await me(cookie)).status, 401);
    });

    await t.test("remembered login and logout", async (t) => {
        // Mock trusted device database operations.
        const insert = t.mock.method(
            Device.collection,
            "insertOne",
            async () => ({ acknowledged: true })
        );

        const revoke = t.mock.method(
            Device.collection,
            "updateMany",
            async () => ({
                acknowledged: true,
                modifiedCount: 1,
            })
        );

        // Send login requests with different device preferences.
        const signIn = rememberMe => fetch(url + "/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                ...input,
                rememberMe,
            }),
        });

        // Standard login must not register a trusted device.
        const normal = await signIn(false);

        assert.equal(normal.status, 200);
        assert.equal(insert.mock.callCount(), 0);

        // Verify persistent login registration.
        const trusted = await signIn(true);

        assert.equal(trusted.status, 200);

        const cookies = trusted.headers.getSetCookie();

        const header = cookies.find(
            h => h.startsWith("moulding.device=")
        );

        assert.ok(
            header &&
            header.includes("HttpOnly") &&
            header.includes("Expires=")
        );

        assert.equal(insert.mock.callCount(), 1);

        // Verify secure token storage.
        const token = header.split(";")[0].split("=")[1];

        const doc = insert.mock.calls[0].arguments[0];

        assert.ok(
            doc.tokenHash === hashDeviceToken(token)
        );

        assert.ok(!(await trusted.text()).includes(token));

        // Send both cookies and verify server-side revocation.
        const cookie = cookies
            .map(h => h.split(";")[0])
            .join("; ");

        const out = await fetch(url + "/logout", {
            method: "POST",
            headers: {
                cookie,
                "X-QC-Request": "1",
            },
        });

        assert.equal(out.status, 204);

        assert.ok(
            out.headers.getSetCookie().some(
                h => h.startsWith("moulding.device=;")
            )
        );

        assert.equal(revoke.mock.callCount(), 1);

        assert.ok(
            revoke.mock.calls[0].arguments[0]
                .$or[0].tokenHash === doc.tokenHash
        );

        // Reject the destroyed session.
        
        assert.equal((await me(cookie)).status, 401);

        // A failed session save must revoke the new device.
        t.mock.method(
            store,
            "set",
            (sid, data, done) => done(new Error("Mock outage"))
        );

        const failed = await signIn(true);

        assert.equal(failed.status, 500);

        assert.ok(!failed.headers.has("set-cookie"));

        assert.equal(revoke.mock.callCount(), 2);
    });
});