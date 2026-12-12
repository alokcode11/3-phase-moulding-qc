import test from "node:test"
import assert from "node:assert/strict"

import { hashPassword, verifyPassword } from "../src/utils/password.js"

// Test1: verify min and max password length 
test("accept both password length limits", async () => {
    for (const length of [6, 128]) {
        const password = "x".repeat(length);

        const hash = await hashPassword(password);

        assert.equal(await verifyPassword(password, hash), true);
    }
});

// Test2: Incorrect passwords are rejected 
test("rejects a wrong password", async () => {
    const hash = await hashPassword("sample-A");

    assert.equal(await verifyPassword("sample-B", hash), false);
});

//Test3: Ensure every password hash uses a fresh salt. 
test("uses a fresh salt for the same password", async() => {
    const first = await hashPassword("sample-A");

    const second = await hashPassword("sample-B");
    
    assert.notEqual(first.split(":")[1], second.split(":")[1]);
});

//Test4: Reject invalid pasword during hashing.
test("rejects invalid imputs before hashing", async() => {
    for(const input of ["short", "x".repeat(129), null, 123456]) {
        await assert.rejects(hashPassword(input), /6 to 128 characters/);
    }
});

//Test5: Handle invalid or missing stored hashes
test("returns false for malformed or missing hashes", async () => {
    for(const hash of ["", "scrypt-v1:bad:hash", null]) {
        assert.equal(await verifyPassword("sample-A", hash), false);
    }
});

//Test6: Reject invalid password inputs during login
test("return false for invalid login inputs", async() => {
    const hash = await hashPassword("sample-A");

    for(const input of [null, 123456, "x".repeat(129)]) {
        assert.equal(await verifyPassword(input, hash), false);
    }
});