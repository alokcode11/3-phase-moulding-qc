import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { env } from "node:process";
import { chromium } from "playwright-core";
import { createServer } from "vite";

let browser, vite, origin;
const employee = { id: "1", name: "QA Test", role: "OPERATIONS" };
const email = "employee@pgel.in";
const secret = "temporary test password";
const resetUrl = "/reset-password#token=" + "a".repeat(64);

before(async () => {
  vite = await createServer({
    server: { host: "127.0.0.1", port: 0, hmr: false },
    define: { "import.meta.env.VITE_API_URL": JSON.stringify("/mock/") },
  });
  await vite.listen();
  origin = vite.resolvedUrls.local[0];
  browser = await chromium.launch(env.CHROMIUM_PATH
    ? { executablePath: env.CHROMIUM_PATH }
    : { channel: "chrome" });
});

after(async () => {
  await browser?.close();
  await vite?.close();
});

// Each case gets a clean browser context. No request reaches an API or mail service.
async function open(t, path, responses = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.context().close());
  page.setDefaultTimeout(6000);
  const calls = [];
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== new URL(origin).origin) return route.abort();
    if (!url.pathname.startsWith("/mock/api/auth/")) return route.continue();
    const action = url.pathname.split("/").pop();
    calls.push({ action, req });
    const reply = responses[action] ?? 401;
    if (typeof reply === "function") return reply(route);
    return route.fulfill(typeof reply === "number"
      ? { status: reply, json: { success: reply < 300 } }
      : { json: { success: true, user: reply } });
  });
  await page.goto(new URL(path, origin).href);
  const field = name => page.locator('input[name="' + name + '"]');
  const submit = () => page.locator('button[type="submit"]').click();
  const heading = name => page.getByRole("heading", { name, exact: true }).waitFor();
  const error = async pattern => {
    const alert = page.getByRole("alert");
    await alert.waitFor();
    assert.match(await alert.innerText(), pattern);
  };
  return { page, field, submit, heading, error, calls };
}

test("login sends the remember preference and redirects to operations", async t => {
  const { page, field, submit, calls } = await open(t, "/login", { login: employee });
  await field("email").fill(email);
  await field("password").fill(secret);
  await field("rememberMe").check();
  await submit();
  await page.waitForURL("**/operations");
  assert.equal(calls.find(c => c.action === "login").req.postDataJSON().rememberMe, true);
});

test("invalid credentials clear the password", async t => {
  const { field, submit, error } = await open(t, "/login");
  await field("email").fill(email);
  await field("password").fill(secret);
  await submit();
  await error(/Invalid email or password/);
  assert.equal(await field("password").inputValue(), "");
});

test("connection failure can be retried", async t => {
  const responses = { me: route => route.abort() };
  const { page, error } = await open(t, "/operations", responses);
  await error(/verify your session/);
  responses.me = employee;
  await page.getByText("Retry").click();
  await page.getByText(/Welcome, QA Test/).waitFor();
});

test("anonymous users cannot access a protected route", async t => {
  const { page, heading } = await open(t, "/super-admin");
  await heading("Welcome back");
  await page.waitForURL("**/login");
});

for (const [role, destination] of [
  ["SUPER_ADMIN", "super-admin"], ["MANAGEMENT", "management"],
  ["OPERATIONS", "operations"], ["UNKNOWN", "access-denied"],
]) {
  test("session restoration routes " + role, async t => {
    const { page } = await open(t, "/login", { me: { ...employee, role } });
    await page.waitForURL("**/" + destination);
  });
}

test("wrong role redirects to the employee dashboard", async t => {
  const { page } = await open(t, "/management", { me: employee });
  await page.waitForURL("**/operations");
});

test("forgot password validates company email and shows a generic response", async t => {
  const { page, calls, field, submit, heading } = await open(t, "/login", { "forgot-password": 202 });
  await page.getByText("Forgot password?").click();
  await heading("Forgot password?");
  await field("email").fill("qa@example.com");
  await submit();
  assert.ok(!calls.some(c => c.action === "forgot-password"));
  await field("email").fill(email);
  await submit();
  await heading("Check your email");
  await page.getByText(/If your email matches an active account/).waitFor();
  const { req } = calls.find(c => c.action === "forgot-password");
  assert.equal(req.method(), "POST");
  assert.equal(req.headers()["x-qc-request"], "1");
  assert.deepEqual(req.postDataJSON(), { email });
  await page.getByText("Back to sign in").click();
  await heading("Welcome back");
});

for (const [status, message] of [
  [400, /valid @pgel/], [403, /blocked/], [429, /Too many/], [503, /Contact your administrator/],
]) {
  test("forgot password handles " + status, async t => {
    const { page, field, submit } = await open(t, "/forgot-password", { "forgot-password": status });
    await field("email").fill(email);
    await submit();
    await page.getByText(message).first().waitFor();
  });
}

test("invalid and ambiguous reset links are rejected locally", async t => {
  const { page, heading, calls } = await open(t, "/reset-password#token=invalid");
  await heading("Invalid reset link");
  await page.goto(new URL(resetUrl + "&token=invalid", origin).href);
  await page.waitForURL("**/reset-password");
  await heading("Invalid reset link");
  assert.ok(!calls.some(c => c.action === "reset-password"));
});

test("a signed-in user can open recovery and see mismatch and expiry errors", async t => {
  const { field, submit, error, calls } = await open(t, resetUrl, { me: employee, "reset-password": 400 });
  await field("password").fill(secret);
  await field("confirmation").fill(secret + "!");
  await submit();
  await error(/do not match/);
  assert.ok(!calls.some(c => c.action === "reset-password"));
  await field("confirmation").fill(secret);
  await submit();
  await error(/expired/);
});

test("StrictMode preserves a fragment through replacement and reset never signs in", async t => {
  const { page, field, heading, submit, calls } = await open(t, resetUrl, { "reset-password": 200 });
  await heading("Set a new password");
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await page.evaluate(() =>
    JSON.stringify([history.state, localStorage, sessionStorage]).includes("a".repeat(64))), false);
  await field("password").fill(secret);
  await field("confirmation").fill(secret);
  await submit();
  await heading("Password updated");
  const { req } = calls.find(c => c.action === "reset-password");
  assert.ok(req.postDataJSON().token === "a".repeat(64));
  assert.equal(req.headers()["x-qc-request"], "1");
  assert.ok(!calls.some(c => c.action === "login"));
  await page.getByText("Back to sign in").click();
  await heading("Welcome back");
});

test("a superseded session check cannot replace a new session", async t => {
  const { restoreSession, cancelSessionCheck } = await import("../src/session.js");
  const started = Promise.withResolvers();
  let reads = 0;
  t.mock.method(globalThis, "fetch", async (_, { signal }) => {
    if (++reads > 1) return Response.json({ user: employee });
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      started.resolve();
    });
  });
  const old = restoreSession();
  await started.promise;
  cancelSessionCheck();
  const fresh = restoreSession();
  await assert.rejects(old, { name: "AbortError" });
  assert.deepEqual(await fresh, employee);
});
