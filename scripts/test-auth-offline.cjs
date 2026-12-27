const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const http = require("node:http");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); });
  });
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcs-browser-auth-"));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  let serverLog = "";
  const child = spawn(process.execPath, ["server.js"], {
    cwd: path.resolve(".next/standalone"),
    env: { ...process.env, PORT: String(port), HOSTNAME: "127.0.0.1", NODE_ENV: "production", DATABASE_URL: "",
      MCS_OFFLINE_DB_DIR: dataDir, MCS_OFFLINE_SCHEMA: path.resolve("desktop/migrations/0000_nebulous_runaways.sql"), NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const output of [child.stdout, child.stderr]) output.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-6000); });
  let browser;
  let parent;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      if (child.exitCode !== null) throw new Error(`Offline server stopped: ${serverLog}`);
      try { if ((await fetch(`${url}/api/health`)).ok) { ready = true; break; } } catch { /* Still starting. */ }
      await sleep(250);
    }
    if (!ready) throw new Error(`Offline server timed out: ${serverLog}`);
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const errors = [];
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Library overview" }).waitFor({ timeout: 30000 });
    await page.locator(".topbar-offline-link").getByText("Offline website").waitFor();
    if (!(await page.locator(".topbar-offline-link").textContent()).includes(url)) throw new Error("Offline website address is not visible in the header");
    console.log("PASS: offline dashboard and local website link load");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 15000 });
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Offline, not out of reach." }).waitFor({ timeout: 15000 });
    console.log("PASS: cached HTML offline page opens without network");
    await context.setOffline(false);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Library overview" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Create admin account" }).first().click();
    await page.locator('.auth-form input[autocomplete="name"]').fill("Browser Test Admin");
    await page.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await page.locator('.auth-form input[autocomplete="email"]').fill("browser@example.test");
    await page.locator('.auth-form input[autocomplete="new-password"]').first().fill("TestPass1234");
    await page.locator('.auth-form input[autocomplete="new-password"]').last().fill("TestPass1234");
    await page.getByRole("button", { name: "Create administrator account" }).click();
    await page.locator(".sidebar-user strong").getByText("Browser Test Admin").waitFor({ timeout: 20000 });
    console.log("PASS: first administrator registration opens workspace");
    await page.locator(".sidebar-logout").click();
    await page.getByRole("heading", { name: "Welcome back." }).waitFor({ timeout: 15000 });
    await page.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await page.locator('.auth-form input[autocomplete="current-password"]').fill("TestPass1234");
    await page.getByRole("button", { name: "Sign in to library" }).click();
    await page.locator(".sidebar-user strong").getByText("Browser Test Admin").waitFor({ timeout: 20000 });
    console.log("PASS: normal sign-in returns to account");
    await page.locator(".topbar-profile").click();
    await page.getByRole("button", { name: "My profile" }).click();
    const dialog = page.getByRole("dialog", { name: "My profile" });
    await dialog.waitFor({ timeout: 12000 });
    await dialog.getByLabel("Full name").fill("Browser Updated Admin");
    await dialog.getByRole("button", { name: "Save profile" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 15000 });
    await page.locator(".sidebar-user strong").getByText("Browser Updated Admin").waitFor({ timeout: 15000 });
    console.log("PASS: profile opens and saves changes");

    const slowContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    const slowPage = await slowContext.newPage();
    await slowPage.route("**/api/auth", async (route) => {
      if (route.request().method() !== "GET") { await route.continue(); return; }
      await sleep(7000);
      try { await route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"Cookie check unavailable"}' }); }
      catch { /* The client timed out and moved on, as expected. */ }
    });
    await slowPage.goto(url, { waitUntil: "domcontentloaded" });
    await slowPage.getByRole("heading", { name: "Welcome back." }).waitFor({ timeout: 15000 });
    await slowPage.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await slowPage.locator('.auth-form input[autocomplete="current-password"]').fill("TestPass1234");
    await slowPage.getByRole("button", { name: "Sign in to library" }).click();
    await slowPage.locator(".sidebar-user strong").getByText("Browser Updated Admin").waitFor({ timeout: 5000 });
    console.log("PASS: sign-in proceeds while cookie verification is blocked");
    await slowContext.close();

    // An iframe whose parent is localhost and child is 127.0.0.1 is cross-site.
    // This reproduces the embedded-preview cookie restrictions seen by users.
    parent = http.createServer((request, response) => {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(`<html><body style="margin:0"><iframe src="${url}" style="width:100vw;height:100vh;border:0"></iframe></body></html>`);
    });
    await new Promise((resolve) => parent.listen(0, "localhost", resolve));
    const embedded = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const framePage = await embedded.newPage();
    framePage.on("pageerror", (error) => errors.push(error.message));
    await framePage.goto(`http://localhost:${parent.address().port}`, { waitUntil: "domcontentloaded" });
    const frame = framePage.frameLocator("iframe");
    await frame.getByRole("heading", { name: "Welcome back." }).waitFor({ timeout: 30000 });
    await frame.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await frame.locator('.auth-form input[autocomplete="current-password"]').fill("TestPass1234");
    await frame.getByRole("button", { name: "Sign in to library" }).click();
    await frame.locator(".sidebar-user strong").getByText("Browser Updated Admin").waitFor({ timeout: 20000 });
    await frame.locator(".topbar-profile").click();
    await frame.getByRole("button", { name: "My profile" }).click();
    await frame.getByRole("dialog", { name: "My profile" }).waitFor({ timeout: 12000 });
    await framePage.reload({ waitUntil: "domcontentloaded" });
    await frame.locator(".sidebar-user strong").getByText("Browser Updated Admin").waitFor({ timeout: 20000 });
    console.log("PASS: embedded preview session survives reload");
    await frame.locator(".sidebar-logout").click();
    await frame.getByRole("heading", { name: "Welcome back." }).waitFor({ timeout: 15000 });
    console.log("PASS: embedded preview sign-in, profile and logout all work");
    if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
    console.log("ALL OFFLINE BROWSER AUTH TESTS PASSED");
  } finally {
    if (browser) await browser.close();
    if (parent) await new Promise((resolve) => parent.close(resolve));
    child.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(2500)]);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (serverLog.includes("Error")) console.log("Server log tail:", serverLog.slice(-1200));
  }
})().catch((error) => { console.error("AUTH BROWSER TEST FAILED:", error.message); process.exitCode = 1; });
