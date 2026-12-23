import test from "node:test";
import assert from "node:assert/strict";
import User from "../src/modules/users/user.model.js";
import { hashPassword } from "../src/utils/password.js";
import { authenticateUser } from "../src/modules/auth/auth.service.js";

// Dummy login credentials for testing.
const input = {
    email: " QA@PGEL.IN ",
    password: " DemoPass ",
};

// Expected safe user details.
const profile = {
    id: "123",
    name: "Test User",
    role: "OPERATIONS",
};

// Simulate an existing database record.
const record = {
    _id: profile.id,
    name: profile.name,
    role: profile.role,
    isActive: true,
    passwordHash: await hashPassword(input.password),
};

// Test 1: Verify successful authentication.
test("returns only safe profile fields", async (t) => {
    t.mock.method(User.collection, "findOne", async (filter, options) => {
        assert.equal(filter.email, "qa@pgel.in");
        assert.equal(options.projection.passwordHash, 1);

        return record;
    });

    assert.deepEqual(await authenticateUser(input), {
        user: profile,
        authVersion: 0,
    });
});

// Test 2: Reject incorrect passwords.
test("rejects a wrong password", async (t) => {
    t.mock.method(User.collection, "findOne", async () => record);

    assert.equal(
        await authenticateUser({
            ...input,
            password: "wrong!",
        }),
        null
    );
});

// Test 3: Reject inactive accounts.
test("rejects inactive accounts", async (t) => {
    t.mock.method(User.collection, "findOne", async () => ({
        ...record,
        isActive: false,
    }));

    assert.equal(await authenticateUser(input), null);
});

// Test 4: Reject unregistered users.
test("rejects unknown users", async (t) => {
    t.mock.method(User.collection, "findOne", async () => null);

    assert.equal(await authenticateUser(input), null);
});

// Test 5: Ensure database errors are propagated.
test("propagates database errors", async (t) => {
    t.mock.method(User.collection, "findOne", async () => {
        throw new Error("Database unavailable");
    });

    await assert.rejects(
        authenticateUser(input),
        /Database unavailable/
    );
});
