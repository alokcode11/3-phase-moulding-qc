import test from "node:test"
import assert from "node:assert/strict"

import { loginSchema } from "../src/modules/auth/auth.validation.js"

// Use dummy credentials only. 
const valid = {
    email : " QA@PGEL.IN ",
    password: " DemoPass ",
};

// Test1: verify email normalization and preservation
test("normalizes email and preserves the password", () => {
    const data = loginSchema.parse(valid);

    assert.equal(data.email, "qa@pgel.in");
    assert.equal(data.password, valid.password);
});

// Test 2: Reject invalid and unexpected login inputs.
test("rejects invalid login requests", () => {
  for (const body of [
    null,
    { email: valid.email },
    { ...valid, email: "qa@pgel.in.example" },
    { ...valid, email: {} },
    { ...valid, password: 123456 },
    { ...valid, password: "short" },
    { ...valid, password: "x".repeat(129) },
    { ...valid, role: "SUPER_ADMIN" },
  ]) {
    assert.equal(loginSchema.safeParse(body).success, false);
  }
});