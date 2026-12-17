import test from "node:test";
import assert from "node:assert/strict";
import session from "express-session";

import { buildSessionOptions } from "../src/config/session.js";

// Use a dummy secret and an in-memory store only in tests.
const store = new session.MemoryStore();

const env = {
  SESSION_SECRET: "a".repeat(64),
  NODE_ENV: "development",
};

// Test 1: Verify local development configuration.
test("builds local session middleware", () => {
  const options = buildSessionOptions(store, env);

  assert.equal(options.cookie.secure, false);

  assert.equal(options.cookie.httpOnly, true);

  assert.equal(options.saveUninitialized, false);

  assert.equal(typeof session(options), "function");
});

// Test 2: Verify secure cookies outside development.
test("requires HTTPS by default and in production", () => {
  for (const NODE_ENV of [undefined, "production"]) {
    const options = buildSessionOptions(store, {
      ...env,
      NODE_ENV,
    });

    assert.equal(options.cookie.secure, true);
  }
});

// Test 3: Reject missing session configuration.
test("rejects invalid configuration", () => {
  assert.throws(
    () => buildSessionOptions(store, {}),
    /SESSION_SECRET/
  );

  assert.throws(
    () => buildSessionOptions(null, env),
    /store/
  );
});

// Verify default and configurable cookie durations.
test("uses the default and configured cookie lifetime", () => {
  assert.equal(
    buildSessionOptions(store, env).cookie.maxAge,
    1800000
  );

  for (const minutes of ["1", "15", "60"]) {
    const options = buildSessionOptions(store, {
      ...env,
      SESSION_COOKIE_MINUTES: minutes,
    });

    assert.equal(
      options.cookie.maxAge,
      Number(minutes) * 60000
    );
  }
});

// Reject unsafe or malformed session durations.
test("rejects invalid cookie lifetimes", () => {
  for (const value of ["", "0", "-1", "1.5", "15m", "61"]) {
    assert.throws(
      () => buildSessionOptions(store, {
        ...env,
        SESSION_COOKIE_MINUTES: value,
      }),
      /SESSION_COOKIE_MINUTES/
    );
  }
});