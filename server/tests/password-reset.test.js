import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import session from "express-session";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import createApp from "../src/app.js";
import { createRecoveryMailer } from "../src/config/recovery-mail.js";
import { issueReset, consumeReset } from "../src/modules/auth/password-reset.service.js";
import { hashPassword } from "../src/utils/password.js";
import User from "../src/modules/users/user.model.js";
import Device from "../src/modules/auth/trusted-device.model.js";

const email = "qa@pgel.in";
const newPassword = "Test-only password";
const origin = "http://localhost:5173";

async function setup(t) {
    const app = createApp(new session.MemoryStore(), {
        SESSION_SECRET: "b".repeat(64),
        NODE_ENV: "development",
        CLIENT_ORIGIN: origin,
    });
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api/auth/";

    function post(action, body, cookie = "", header = "1") {
        return fetch(base + action, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-QC-Request": header,
                cookie,
            },
            body: JSON.stringify(body),
        });
    }
    return { app, post, base };
}

test("recovery rejects unsafe requests, reports absent SMTP and throttles requests", async t => {
    const { post } = await setup(t);
    const write = t.mock.method(User.collection, "updateOne", async () => ({}));

    assert.equal((await post("forgot-password", { email }, "", "")).status, 403);
    assert.equal((await post("forgot-password", { email: "qa@example.org" })).status, 400);
    assert.equal((await post("forgot-password", { email })).status, 503);
    assert.equal((await post("reset-password", { token: "bad", password: newPassword })).status, 400);
    assert.equal((await post("reset-password", { token: "a".repeat(64), password: "short" })).status, 400);
    for (let i = 0; i < 10; i++) await post("forgot-password", { email });
    const blocked = await post("forgot-password", { email });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get("retry-after"));
    assert.equal(write.mock.callCount(), 0);
});

test("reset request has a uniform response and sends only for an eligible account", async t => {
    const { post, app } = await setup(t);
    const sent = [];
    app.locals.recoveryMailer = { sendLink: async (...args) => sent.push(args) };
    const write = t.mock.method(User.collection, "updateOne", async () => ({ modifiedCount: 0 }));
    const request = async () => {
        const response = await post("forgot-password", { email: " QA@PGEL.IN " });
        assert.equal(response.status, 202);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal(response.headers.get("set-cookie"), null);
        assert.deepEqual(await response.json(), { success: true });
    };

    await request();
    assert.deepEqual(sent, []);
    write.mock.mockImplementation(async () => ({ modifiedCount: 1 }));
    await request();
    assert.equal(sent.length, 1);
    const [recipient, token] = sent[0];
    const [filter, update] = write.mock.calls[1].arguments;
    assert.equal(recipient, email);
    assert.equal(filter.email, email);
    assert.equal(filter.isActive, true);
    assert.ok(filter.$or[1].resetRequestedAt.$lte instanceof Date);
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.equal(update.$set.resetDigest, createHash("sha256").update(token).digest("hex"));
    assert.equal(update.$set.resetExpiresAt - update.$set.resetRequestedAt, 900000);
    assert.ok(!JSON.stringify(update).includes(token));
});

test("mail failure clears only the matching request", async t => {
    const write = t.mock.method(User.collection, "updateOne", async () => ({ modifiedCount: 1 }));
    await assert.rejects(issueReset(email, {
        sendLink: async () => { throw new Error("SMTP down"); },
    }), /delivery failed/);
    const [filter, update] = write.mock.calls[1].arguments;
    assert.equal(filter.resetDigest, write.mock.calls[0].arguments[1].$set.resetDigest);
    assert.ok(update.$unset.resetDigest);
});

test("reset links use only the configured origin and put the secret in the fragment", async t => {
    const mail = t.mock.method(nodemailer, "createTransport", () => ({
        sendMail: async payload => payload,
    }));
    const env = {
        SMTP_HOST: "mail.example.org",
        SMTP_USER: "test",
        SMTP_PASS: "test",
        MAIL_FROM: "pqc@example.org",
        CLIENT_ORIGIN: "https://pqc.example.org",
    };
    const mailer = createRecoveryMailer(env);
    const message = await mailer.sendLink(email, "a".repeat(64));
    assert.equal(message.to, email);
    assert.equal(mail.mock.calls[0].arguments[0].requireTLS, true);
    assert.ok(message.text.includes("https://pqc.example.org/reset-password#token=" + "a".repeat(64)));
    assert.throws(() => createRecoveryMailer({ ...env, CLIENT_ORIGIN: "http://pqc.example.org" }));
});

test("a stale or expired link cannot change the password", async t => {
    const read = t.mock.method(User.collection, "findOne", async () => null);
    const write = t.mock.method(User.collection, "findOneAndUpdate", async () => null);
    const token = "a".repeat(64);
    const before = Date.now();
    assert.equal(await consumeReset(token, newPassword), false);
    const [filter] = read.mock.calls[0].arguments;
    assert.ok(filter.resetExpiresAt.$gt.getTime() >= before);
    assert.equal(filter.isActive, true);
    assert.equal(write.mock.callCount(), 0);
    read.mock.mockImplementation(async () => ({ _id: new mongoose.Types.ObjectId() }));
    assert.equal(await consumeReset(token, newPassword), false);
    const [where] = write.mock.calls[0].arguments;
    assert.equal(where.resetDigest, filter.resetDigest);
    assert.ok(where.resetExpiresAt.$gt >= filter.resetExpiresAt.$gt);
    assert.equal(where.isActive, true);
});

test("single-use reset invalidates a session and remembered device, then allows a fresh login", async t => {
    const { app, post, base } = await setup(t);
    const oldPassword = "Previous password";
    const token = "b".repeat(64);
    const user = {
        _id: new mongoose.Types.ObjectId(),
        name: "QA",
        email,
        isActive: true,
        role: "OPERATIONS",
        passwordHash: await hashPassword(oldPassword),
        resetDigest: createHash("sha256").update(token).digest("hex"),
    };
    const notifications = [];
    app.locals.recoveryMailer = { sendConfirmation: async to => notifications.push(to) };
    let device;
    t.mock.method(User.collection, "findOne", async (filter, options) => {
        if (filter.resetDigest) return user.resetDigest === filter.resetDigest ? { _id: user._id } : null;
        assert.equal(options.projection.authVersion, 1);
        return { ...user };
    });
    t.mock.method(Device.collection, "insertOne", async record => {
        device = record;
        return { acknowledged: true, insertedId: device._id };
    });
    t.mock.method(Device.collection, "findOne", async () => ({ ...device }));
    const revoke = t.mock.method(Device.collection, "updateOne", async () => ({ modifiedCount: 1 }));
    t.mock.method(User.collection, "findOneAndUpdate", async (filter, update) => {
        if (user.resetDigest !== filter.resetDigest) return null;
        assert.ok(update.$unset.resetDigest);
        delete user.resetDigest;
        user.passwordHash = update.$set.passwordHash;
        user.authVersion = update.$inc.authVersion;
        return { email };
    });

    const login = await post("login", { email, password: oldPassword, rememberMe: true });
    assert.equal(login.status, 200);
    const cookies = login.headers.getSetCookie().map(value => value.split(";")[0]);
    const me = () => fetch(base + "me", { headers: { cookie: cookies.join("; ") } });
    assert.equal((await me()).status, 200);
    const change = () => post("reset-password", { token, password: newPassword });
    assert.equal((await change()).status, 200);
    assert.equal((await change()).status, 400);
    assert.deepEqual(notifications, [email]);
    assert.equal((await me()).status, 401);
    const deviceCookie = cookies.find(cookie => cookie.startsWith("moulding.device="));
    assert.equal((await post("renew", {}, deviceCookie)).status, 401);
    assert.equal(revoke.mock.callCount(), 1);
    assert.equal((await post("login", { email, password: oldPassword })).status, 401);
    const fresh = await post("login", { email, password: newPassword, rememberMe: true });
    assert.equal(fresh.status, 200);
    assert.equal(device.authVersion, 1);
    assert.equal(Object.hasOwn((await fresh.json()).user, "authVersion"), false);
});
