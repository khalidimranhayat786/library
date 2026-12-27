const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function freePort() { return new Promise((resolve, reject) => { const server = net.createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); }); }); }

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcs-demo-browser-"));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  let logs = "";
  const server = spawn(process.execPath, ["server.js"], { cwd: path.resolve(".next/standalone"),
    env: { ...process.env, PORT: String(port), HOSTNAME: "127.0.0.1", NODE_ENV: "production", DATABASE_URL: "",
      MCS_OFFLINE_DB_DIR: dataDir, MCS_OFFLINE_SCHEMA: path.resolve("desktop/migrations/0000_nebulous_runaways.sql"), NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"] });
  for (const output of [server.stdout, server.stderr]) output.on("data", (chunk) => { logs = (logs + chunk.toString()).slice(-6000); });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      if (server.exitCode !== null) throw new Error(`Offline server exited: ${logs}`);
      try { if ((await fetch(`${url}/api/health`)).ok) { ready = true; break; } } catch { /* Still starting. */ }
      await wait(250);
    }
    if (!ready) throw new Error(`Offline server timed out: ${logs}`);
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Library overview" }).waitFor({ timeout: 30000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Offline, not out of reach." }).waitFor({ timeout: 15000 });
    await page.getByRole("link", { name: "Try demo" }).click();
    await page.locator(".sidebar-user strong").getByText("Demo Librarian").waitFor({ timeout: 20000 });
    console.log("PASS: cached app shell opens the interactive demo without internet");
    await context.setOffline(false);
    await page.getByText("Demo account · isolated workspace").waitFor();
    console.log("PASS: demo account opens without registration");

    await page.getByRole("button", { name: "Add new book" }).click();
    const bookDialog = page.getByRole("dialog", { name: "Add a new book" });
    await bookDialog.getByLabel("Book title").fill("Demo Workspace Atlas");
    await bookDialog.getByLabel("Author").fill("Browser Test Author");
    await bookDialog.getByRole("button", { name: "Add to collection" }).click();
    await bookDialog.waitFor({ state: "hidden", timeout: 12000 });
    await page.getByRole("button", { name: "Book management" }).click();
    await page.getByText("Demo Workspace Atlas").first().waitFor();
    console.log("PASS: demo book saved locally");

    await page.getByRole("button", { name: "Issue books", exact: true }).click();
    await page.getByRole("combobox", { name: "Select cadet" }).selectOption("1");
    await page.getByPlaceholder("Search available books by title, author or ID...").fill("Demo Workspace Atlas");
    await page.locator(".issue-book-option").filter({ hasText: "Demo Workspace Atlas" }).click();
    await page.getByRole("button", { name: "Issue 1 book" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).waitFor({ timeout: 12000 });
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Return books", exact: true }).click();
    const loanRow = page.locator(".data-table tbody tr").filter({ hasText: "Demo Workspace Atlas" });
    await loanRow.getByRole("button", { name: "Return" }).click();
    await page.getByRole("dialog", { name: "Process a return" }).getByRole("button", { name: "Record return" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).waitFor({ timeout: 12000 });
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    console.log("PASS: demo issue and return produce receipts");
    await page.getByRole("button", { name: "Reservations", exact: true }).click();
    const reservationRow = page.locator(".data-table tbody tr").filter({ hasText: "The Story of Pakistan" });
    await reservationRow.getByRole("button", { name: "Approve" }).click();
    await reservationRow.getByRole("button", { name: "Collect" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).waitFor({ timeout: 12000 });
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Borrowing history" }).click();
    await page.locator(".data-table tbody tr").filter({ hasText: "Campbell Biology" }).locator(".fine-link").click();
    await page.getByRole("dialog", { name: "Record fine payment" }).getByRole("button", { name: "Record payment" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).waitFor({ timeout: 12000 });
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    console.log("PASS: demo reservations and fine payments work");

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".sidebar-user strong").getByText("Demo Librarian").waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "Book management" }).click();
    await page.getByText("Demo Workspace Atlas").first().waitFor();
    await page.locator(".topbar-profile").click();
    await page.getByRole("button", { name: "My profile" }).click();
    const profile = page.getByRole("dialog", { name: "My profile" });
    await profile.getByLabel("Full name").fill("Demo Captain");
    await profile.getByRole("button", { name: "Save profile" }).click();
    await page.locator(".sidebar-user strong").getByText("Demo Captain").waitFor({ timeout: 15000 });
    console.log("PASS: demo records and profile persist across reload");

    const realState = await (await fetch(`${url}/api/library`)).json();
    if (!realState.setupRequired || realState.data.books.some((book) => book.title === "Demo Workspace Atlas")) throw new Error("Demo data leaked into the real database.");
    await page.getByRole("button", { name: "Backup & restore" }).click();
    const [demoDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download backup" }).click()]);
    if (!demoDownload.suggestedFilename().startsWith("mcs-demo-backup-")) throw new Error("Demo backup was not exported separately.");
    page.once("dialog", (prompt) => prompt.accept());
    await page.getByRole("button", { name: "Reset demo workspace" }).click();
    await page.locator(".sidebar-user strong").getByText("Demo Librarian").waitFor();
    await page.getByRole("button", { name: "Book management" }).click();
    if (await page.getByText("Demo Workspace Atlas").count()) throw new Error("Demo reset did not clear the added book.");
    console.log("PASS: demo remains isolated and can be reset");

    await page.locator(".sidebar-logout").click();
    await page.getByRole("heading", { name: "Welcome back." }).waitFor();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { name: "Lead the library." }).waitFor();
    await page.locator('.auth-form input[autocomplete="name"]').fill("Browser Administrator");
    await page.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await page.locator('.auth-form input[autocomplete="email"]').fill("admin@example.test");
    await page.locator('.auth-form input[autocomplete="new-password"]').first().fill("TestPass1234");
    await page.locator('.auth-form input[autocomplete="new-password"]').last().fill("TestPass1234");
    await page.getByRole("button", { name: "Create administrator account" }).click();
    await page.locator(".sidebar-user strong").getByText("Browser Administrator").waitFor({ timeout: 18000 });
    console.log("PASS: first administrator registration works after exiting demo");

    await page.locator(".sidebar-logout").click();
    await page.getByRole("heading", { name: "Welcome back." }).waitFor();
    await page.getByRole("button", { name: "Explore demo account" }).click();
    await page.locator(".sidebar-user strong").getByText("Demo Librarian").waitFor();
    await page.locator(".sidebar-logout").click();
    await page.getByRole("heading", { name: "Welcome back." }).waitFor();
    console.log("PASS: one-click demo access is available from sign-in");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { name: "Join the library team." }).waitFor();
    await page.locator('.auth-form input[autocomplete="name"]').fill("Pending Librarian");
    await page.locator('.auth-form input[autocomplete="username"]').fill("pending_librarian");
    await page.locator('.auth-form input[autocomplete="email"]').fill("pending@example.test");
    await page.locator('.auth-form input[autocomplete="new-password"]').first().fill("PendingPass123");
    await page.locator('.auth-form input[autocomplete="new-password"]').last().fill("PendingPass123");
    await page.getByRole("button", { name: "Request librarian access" }).click();
    await page.getByRole("heading", { name: "One step to go." }).waitFor({ timeout: 12000 });
    await page.getByRole("button", { name: "Explore demo while you wait" }).click();
    await page.locator(".sidebar-user strong").getByText("Demo Librarian").waitFor();
    console.log("PASS: pending registration gives clear approval status and demo access");
    await page.locator(".sidebar-logout").click();
    await page.locator('.auth-form input[autocomplete="username"]').fill("browser_admin");
    await page.locator('.auth-form input[autocomplete="current-password"]').fill("TestPass1234");
    await page.getByRole("button", { name: "Sign in to library" }).click();
    await page.locator(".sidebar-user strong").getByText("Browser Administrator").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Librarian management" }).click();
    await page.locator(".approval-row").filter({ hasText: "Pending Librarian" }).getByRole("button", { name: "Approve" }).click();
    await page.locator(".approval-row").filter({ hasText: "Pending Librarian" }).waitFor({ state: "hidden", timeout: 12000 });
    await page.locator(".sidebar-logout").click();
    await page.locator('.auth-form input[autocomplete="username"]').fill("pending_librarian");
    await page.locator('.auth-form input[autocomplete="current-password"]').fill("PendingPass123");
    await page.getByRole("button", { name: "Sign in to library" }).click();
    await page.locator(".sidebar-user strong").getByText("Pending Librarian").waitFor({ timeout: 15000 });
    console.log("PASS: approved librarian can sign in normally");
    if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
    console.log("ALL DEMO AND REGISTRATION BROWSER TESTS PASSED");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => server.once("exit", resolve)), wait(2500)]);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (logs.includes("Error")) console.log("Server log tail:", logs.slice(-1200));
  }
})().catch((error) => { console.error("DEMO BROWSER TEST FAILED:", error.message); process.exitCode = 1; });
