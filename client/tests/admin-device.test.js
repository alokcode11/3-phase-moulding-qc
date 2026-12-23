import test from "node:test";
import assert from "node:assert/strict";
import {
  listTrustedDevices, revokeTrustedDevice, revokeAllTrustedDevices,
} from "../src/services/adminDeviceService.js";

const userId = "a".repeat(24);
const deviceId = "b".repeat(24);
const path = "/api/admin/users/" + userId + "/devices";

test("device management uses credentialed requests and protected POSTs", async t => {
  const devices = [{ id: deviceId, revoked: false }];
  const fetchMock = t.mock.method(globalThis, "fetch", async (_, options) =>
    options.method === "GET"
      ? Response.json({ success: true, devices })
      : new Response(null, { status: 204 })
  );
  assert.deepEqual(await listTrustedDevices(userId), devices);
  await revokeTrustedDevice(userId, deviceId);
  await revokeAllTrustedDevices(userId);
  const calls = fetchMock.mock.calls.map(call => call.arguments);
  assert.deepEqual(calls.map(([url, opts]) => [url, opts.method]), [
    [path, "GET"], [path + "/" + deviceId + "/revoke", "POST"],
    [path + "/revoke-all", "POST"],
  ]);
  for (const [, options] of calls) {
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers["X-QC-Request"], "1");
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test("invalid identifiers fail locally and authorization errors retain status", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  await assert.rejects(listTrustedDevices("bad"), TypeError);
  await assert.rejects(revokeTrustedDevice(userId, "../bad"), TypeError);
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(revokeAllTrustedDevices(userId), { status: 403 });
});
