import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import express from "express"

import { login } from "../src/modules/auth/auth.controller"
import User from "../src/modules/users/user.model"
import { hashPassword } from "../src/utils/password"
import { email, success } from "zod"

test("Login HTTP response", async(t) => {
    // temp express server for testing
    const app = express();

    app.use(express.json());
    app.post("/login", login);

    const server = app.listen(0, "127.0.0.1");

    //Close the temp server after testing
    t.after(() => server.close());

    await once(server, "listening");

    const input = {
        email: "qa@pgel.in",
        password: "DemoPass",
    };

    const profile = {
        id : "123",
        name : "QA", 
        role : "OPERATIONS",
    };

    const hash = await hashPassword(input.password);

    //Send HTTP request and verify the response 
    async function post(body, status, expected) {
        const url = `http://127.0.0.1:${server.address().port}/login`;

        const res = await fetch(url, {
            method: "POST", 
            headers: {
                "content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        assert.equal(res.status, status);

        assert.equal(res.headers.get("cache-control"), "no-store");

        assert.deepEqual(await res.json(), expected);
    }

    // Mock only the db operation
    const db = t.mock.method(User.collection, "findOne", async() => {null});

    // Test invalid input 
    await post({}, 400, {
        success: false,
        message: "Invalid login input.",
    });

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

    await post(input, 200, {
        success: true,
        user: profile,
    });

    //Test db failure
    db.mock.mockImplementation(async() => {
        throw new Error("Internal database details.");
    });

    await post(input, 500, {
        success: false,
        message: "Unable to process login.",
    });
});