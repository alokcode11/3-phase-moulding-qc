import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import session from "express-session";
import express from "express";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import { buildSessionOptions } from "../src/config/session.js";
import User from "../src/modules/users/user.model.js";
import Device from "../src/modules/auth/trusted-device.model.js";
import { generateDeviceToken, hashDeviceToken } from "../src/utils/device-token.js";

const id = () => new mongoose.Types.ObjectId();
const actor = id(), employee = id();
const base = "/api/admin/users/" + employee + "/devices";

async function setup(t, role = "SUPER_ADMIN") {
    const store = new session.MemoryStore();
    const env = {
        SESSION_SECRET: "a".repeat(64), NODE_ENV: "development",
        CLIENT_ORIGIN: "http://localhost:5173",
    };
    const api = createApp(store, env);
    const token = generateDeviceToken();
    const device = userId => ({
        _id: id(), userId, tokenHash: hashDeviceToken(generateDeviceToken()),
        usedTokenHashes: ["a".repeat(64)], revokedAt: null,
        createdAt: new Date(), lastUsedAt: new Date(),
        idleExpiresAt: new Date(Date.now() + 600000),
        absoluteExpiresAt: new Date(Date.now() + 3600000),
    });
    const first = device(employee), second = device(employee), other = device(actor);
    first.tokenHash = hashDeviceToken(token);
    const docs = [first, second, other];

    // Seed session cookies only in this disposable test harness.
    const app = express();
    app.get("/fixture/:kind", session(buildSessionOptions(store, env)), (req, res) => {
        const kind = req.params.kind;
        req.session.userId = String(kind === "admin" ? actor : employee);
        req.session.authenticatedAt = Date.now();
        if (kind === "linked") req.session.deviceId = String(first._id);
        res.end();
    });
    app.use(api);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    async function login(kind) {
        const response = await fetch(url + "/fixture/" + kind);
        return response.headers.get("set-cookie").split(";")[0];
    }
    const admin = await login("admin");
    const request = (path = base, cookie = admin, method = "GET", header = "1") =>
        fetch(url + path, { method, headers: { cookie, "X-QC-Request": header, "X-Role": "SUPER_ADMIN" } });
    const revoke = (doc = first) => request(base + "/" + doc._id + "/revoke", admin, "POST");
    const all = () => request(base + "/revoke-all", admin, "POST");
    const renew = () => request("/api/auth/renew", "moulding.device=" + token, "POST");

    t.mock.method(User.collection, "findOne", async filter => {
        if (![actor, employee].some(value => value.equals(filter._id))) return null;
        return { _id: filter._id, name: "Test", role: actor.equals(filter._id) ? role : "OPERATIONS", isActive: true };
    });
    const matches = (doc, filter) =>
        (!filter._id || doc._id.equals(filter._id)) &&
        (!filter.userId || doc.userId.equals(filter.userId)) &&
        (!("revokedAt" in filter) || doc.revokedAt === filter.revokedAt) &&
        (!filter.tokenHash || doc.tokenHash === filter.tokenHash) &&
        (!filter.usedTokenHashes || doc.usedTokenHashes.includes(filter.usedTokenHashes));
    t.mock.method(Device.collection, "findOne", async filter => {
        const doc = docs.find(item => matches(item, filter));
        return doc ? { ...doc } : null;
    });
    const list = t.mock.method(Device.collection, "find", filter => ({
        toArray: async () => docs.filter(item => matches(item, filter)),
    }));
    const race = {};
    async function write(filter, update, many) {
        if (update.$push && race.pause) await race.pause();
        const records = docs.filter(item => matches(item, filter));
        const targets = many ? records : records.slice(0, 1);
        for (const target of targets) {
            if (update.$push) target.usedTokenHashes.push(update.$push.usedTokenHashes);
            Object.assign(target, update.$set);
        }
        return { acknowledged: true, matchedCount: targets.length, modifiedCount: targets.length };
    }
    const single = t.mock.method(Device.collection, "updateOne", (f, u) => write(f, u, false));
    const bulk = t.mock.method(Device.collection, "updateMany", (f, u) => write(f, u, true));
    return { request, revoke, all, renew, login, first, second, other, race, list, single, bulk };
}

test("anonymous callers receive 401 before validation", async t => {
    const { request } = await setup(t);
    assert.equal((await request(base, "")).status, 401);
    assert.equal((await request(base + "/bad/revoke", "", "POST")).status, 401);
});

for (const role of ["MANAGEMENT", "OPERATIONS"]) {
    test(role + " cannot list or revoke, even with a spoofed role", async t => {
        const { request, revoke, all, first } = await setup(t, role);
        for (const call of [request, revoke, all]) assert.equal((await call()).status, 403);
        assert.equal(first.revokedAt, null);
    });
}

test("super admin receives only safe metadata for the target employee", async t => {
    const { request, first, second } = await setup(t);
    second.revokedAt = new Date();
    const response = await request();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const data = await response.json();
    assert.deepEqual(data, { success: true, devices: [first, second].map(doc => ({
        id: String(doc._id), createdAt: doc.createdAt.toISOString(),
        lastUsedAt: doc.lastUsedAt.toISOString(), idleExpiresAt: doc.idleExpiresAt.toISOString(),
        absoluteExpiresAt: doc.absoluteExpiresAt.toISOString(), revoked: !!doc.revokedAt,
    })) });
});

test("invalid identifiers and missing employees are rejected", async t => {
    const { request, revoke } = await setup(t);
    assert.equal((await request("/api/admin/users/bad/devices")).status, 400);
    assert.equal((await revoke({ _id: "invalid" })).status, 400);
    assert.equal((await request("/api/admin/users/" + id() + "/devices")).status, 404);
});

test("mutations require the request header", async t => {
    const { request, first } = await setup(t);
    for (const suffix of ["/revoke-all", "/" + first._id + "/revoke"]) {
        assert.equal((await request(base + suffix, undefined, "POST", "")).status, 403);
    }
    assert.equal(first.revokedAt, null);
});

test("foreign and unknown devices both return 404", async t => {
    const { revoke, other } = await setup(t);
    assert.equal((await revoke(other)).status, 404);
    assert.equal((await revoke({ _id: id() })).status, 404);
    assert.equal(other.revokedAt, null);
});

test("single revoke is idempotent and preserves history and other devices", async t => {
    const { revoke, first, second, other, renew } = await setup(t);
    assert.equal((await revoke()).status, 204);
    const time = first.revokedAt;
    assert.ok(time instanceof Date);
    assert.equal((await revoke()).status, 204);
    assert.equal((await renew()).status, 401);
    assert.equal(first.revokedAt, time);
    assert.deepEqual(first.usedTokenHashes, ["a".repeat(64)]);
    assert.equal(second.revokedAt, null);
    assert.equal(other.revokedAt, null);
});

test("revoke-all scopes writes to the employee and leaves standard sessions valid", async t => {
    const { all, first, second, other, request, login } = await setup(t);
    const cookie = await login("normal");
    assert.equal((await all()).status, 204);
    assert.ok(first.revokedAt && second.revokedAt);
    const original = first.revokedAt;
    assert.equal((await all()).status, 204);
    assert.equal(first.revokedAt, original);
    assert.equal(other.revokedAt, null);
    assert.equal((await request("/api/auth/me", cookie)).status, 200);
});

test("linked sessions fail on the next protected request", async t => {
    const { request, login, revoke } = await setup(t);
    const cookie = await login("linked");
    assert.equal((await request("/api/auth/me", cookie)).status, 200);
    assert.equal((await revoke()).status, 204);
    assert.equal((await request("/api/auth/me", cookie)).status, 401);
});

test("revocation between renewal read and conditional rotation prevents renewal", { timeout: 5000 }, async t => {
    const { renew, revoke, race, first } = await setup(t);
    const read = Promise.withResolvers(), release = Promise.withResolvers();
    race.pause = () => { read.resolve(); return release.promise; };
    const response = renew();
    await read.promise;
    try {
        assert.equal((await revoke()).status, 204);
    } finally {
        release.resolve();
    }
    assert.equal((await response).status, 401);
    assert.ok(first.revokedAt);
});

test("database errors return generic failures", async t => {
    const { list, single, bulk, request, revoke, all } = await setup(t);
    for (const [mock, call] of [[list, request], [single, revoke], [bulk, all]]) {
        mock.mock.mockImplementation(() => { throw new Error("private detail"); });
        const response = await call();
        assert.equal(response.status, 500);
        assert.doesNotMatch(await response.text(), /private detail/);
    }
});

test("when renewal wins first, revocation rejects the rotated cookie and session", async t => {
    const { renew, revoke, request } = await setup(t);
    const response = await renew();
    assert.equal(response.status, 200);
    const cookies = response.headers.getSetCookie().map(value => value.split(";")[0]);
    const sid = cookies.find(value => value.startsWith("moulding.sid="));
    const device = cookies.find(value => value.startsWith("moulding.device="));
    assert.ok(sid && device);
    assert.equal((await request("/api/auth/me", sid)).status, 200);
    assert.equal((await revoke()).status, 204);
    assert.equal((await request("/api/auth/me", sid)).status, 401);
    assert.equal((await request("/api/auth/renew", device, "POST")).status, 401);
});
