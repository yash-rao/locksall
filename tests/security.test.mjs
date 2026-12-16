// Use a disposable local database and the local app with NEXTAUTH_URL set.
import { chromium } from "playwright-core";
import { TOTP } from "otpauth";
import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";

test("passkey, remote sign-out, authenticator and one-use recovery", {
  skip: process.env.LOCKSALL_TEST_LOCAL !== "1",
}, async t => {
  const baseURL = process.env.NEXTAUTH_URL || "http://localhost:3000";
  assert.match(baseURL, /^http:\/\/localhost:\d+$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  page.setDefaultTimeout(12000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true,
  } });
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const click = name => page.getByRole("button", { name, exact: true }).click();
  const input = name => page.getByLabel(name, { exact: true });
  const account = "/login?callbackUrl=/account";
  await page.goto(account + "&mode=signup");
  await input("Email address").fill(email);
  await input("New password").fill(password);
  await click("Create account");
  await click("Add passkey");
  await input("Current password").fill(password);
  await click("Add passkey");
  await page.getByText("Remove passkey", { exact: true }).waitFor();
  await click("Sign out");
  await page.waitForURL(baseURL + "/");
  await page.goto(account);
  await click("Sign in with a passkey");
  await page.getByText("This session").waitFor();
  const other = await browser.newPage({ baseURL });
  await other.goto(account);
  await other.getByLabel("Email address").fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await other.getByText("This session").waitFor();
  await page.reload();
  await click("Sign out device");
  await page.getByText("Session ended.").waitFor();
  assert.equal((await other.request.get("/api/account")).status(), 401);
  await click("Set up authenticator");
  await input("Current password").fill(password);
  await click("Set up authenticator");
  const secret = await page.locator("code").innerText();
  const otp = new TOTP({ secret });
  await input("Current password").fill(password);
  await input("Six-digit code").fill(otp.generate());
  await click("Verify and enable");
  const codes = (await page.locator("pre").innerText()).split("\n");
  assert.equal(new Set(codes).size, 8);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const security = await page.getByRole("region", { name: "Account security" }).boundingBox();
    const cards = await page.getByRole("heading", { name: /My cards/ }).boundingBox();
    assert.ok(security.y > cards.y + cards.height);
  }
  await click("I saved my codes");
  await click("Sign out");
  await page.waitForURL(baseURL + "/");
  async function passwordLogin() {
    await page.goto(account);
    await input("Email address").fill(email);
    await input("Password").fill(password);
    await click("Sign in");
    await input("Authenticator or recovery code").waitFor();
  }
  await passwordLogin();
  await input("Authenticator or recovery code").fill(codes[0]);
  await click("Sign in");
  await page.getByText("7 recovery codes left").waitFor();
  await click("Sign out");
  await page.waitForURL(baseURL + "/");
  await passwordLogin();
  await input("Authenticator or recovery code").fill(codes[0]);
  await click("Sign in");
  await page.getByText(/Use a fresh code/).waitFor();
  await input("Authenticator or recovery code").fill(otp.generate({ timestamp: Date.now() + 30000 }));
  await click("Sign in");
  await page.getByText("This session").waitFor();

  // Optional local SMTP capture. The test server writes the message before accepting it.
  if (process.env.LOCKSALL_TEST_MAIL) {
    const { readFile } = await import("node:fs/promises");
    const sent = await page.request.post("/api/password/forgot", { data: { email } });
    assert.ok(sent.ok());
    const mail = (await readFile(process.env.LOCKSALL_TEST_MAIL, "utf8"))
      .replace(/=\r?\n/g, "").replaceAll("=3D", "=");
    const token = mail.match(/reset-password\?token=([\w-]+)/)?.[1];
    assert.ok(token);
    const data = { token, password: randomUUID() };
    assert.ok((await page.request.post("/api/password/reset", { data })).ok());
    assert.equal((await page.request.post("/api/password/reset", { data })).status(), 400);
    assert.equal((await page.request.get("/api/account")).status(), 401);
    await page.goto(account);
    await input("Email address").fill(email);
    await input("Password").fill(data.password);
    await click("Sign in");
    await input("Authenticator or recovery code").fill(codes[1]);
    await click("Sign in");
    await page.getByText("6 recovery codes left").waitFor();
    assert.equal(await page.getByText("Remove passkey", { exact: true }).count(), 0);
  }
});
