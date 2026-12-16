import test from "node:test";
import assert from "node:assert/strict";

import { createSessionStore } from "../src/config/session.store.js";

// Test 1: Reject session setup without a database connection.
test("rejects a disconnected database", async () => {
  await assert.rejects(
    createSessionStore({ readyState: 0 }),
    /must be connected/
  );
});

// Test 2: Verify database reuse and expiry index creation.
test("uses the existing database and creates the expiry index", async () => {
  // Simulate the MongoDB driver without contacting Atlas.
  const calls = [];

  const collection = {
    async createIndex(keys, options) {
      calls.push({ keys, options });
    },
  };

  // Simulate an existing MongoDB client.
  const client = {
    db(name) {
      assert.equal(name, "qc_test");

      return {
        collection(value) {
          assert.equal(value, "sessions");

          return collection;
        },
      };
    },
  };

  // Create a session store using the mock connection.
  const store = await createSessionStore({
    readyState: 1,
    name: "qc_test",
    getClient: () => client,
  });

  // Verify session store creation.
  assert.equal(typeof store.get, "function");

  // Verify the TTL index configuration.
  assert.deepEqual(calls, [
    {
      keys: { expires: 1 },
      options: { expireAfterSeconds: 0 },
    },
  ]);
});