const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function freePort() { return new Promise((resolve, reject) => { const server = net.createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); }); }); }

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcs-full-offline-"));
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
      await sleep(250);
    }
    if (!ready) throw new Error(`Offline server timed out: ${logs}`);
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Library overview" }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Create admin account" }).first().click();
    await page.locator('.auth-form input[autocomplete="name"]').fill("Offline Vault Admin");
    await page.locator('.auth-form input[autocomplete="username"]').fill("vault_admin");
    await page.locator('.auth-form input[autocomplete="email"]').fill("vault@example.test");
    await page.locator('.auth-form input[autocomplete="new-password"]').first().fill("VaultAdmin123");
    await page.locator('.auth-form input[autocomplete="new-password"]').last().fill("VaultAdmin123");
    await page.getByRole("button", { name: "Create administrator account" }).click();
    await page.locator(".sidebar-user strong").getByText("Offline Vault Admin").waitFor({ timeout: 20000 });

    await page.getByRole("button", { name: "Add new book" }).click();
    const bookDialog = page.getByRole("dialog", { name: "Add a new book" });
    await bookDialog.getByLabel("Book title").fill("Online Verification Atlas");
    await bookDialog.getByLabel("Author").fill("Library Test Author");
    await bookDialog.getByRole("button", { name: "Add to collection" }).click();
    await bookDialog.waitFor({ state: "hidden", timeout: 12000 });
    await page.getByRole("button", { name: "Register cadet" }).first().click();
    const cadetDialog = page.getByRole("dialog", { name: "Register a cadet" });
    await cadetDialog.getByLabel("Full name").fill("Offline Test Cadet");
    await cadetDialog.getByRole("button", { name: "Register cadet" }).click();
    await cadetDialog.waitFor({ state: "hidden", timeout: 12000 });
    const beforeVault = await page.evaluate(async () => (await (await fetch("/api/library")).json()).data.cadets.map((cadet) => cadet.fullName));
    if (!beforeVault.includes("Offline Test Cadet")) throw new Error("Online cadet did not save before offline download.");
    console.log("PASS: real online book and cadet records created for the test");

    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.getByRole("button", { name: "Backup & restore" }).click();
    await page.getByRole("button", { name: "Download complete library" }).first().click();
    const setup = page.getByRole("dialog", { name: "Download complete library" });
    await setup.getByLabel("Offline passphrase (at least 8 characters)").fill("OfflineVault123!");
    await setup.getByLabel("Confirm offline passphrase").fill("OfflineVault123!");
    await setup.getByRole("button", { name: "Download complete library" }).click();
    await page.getByText("Complete library · offline workspace").first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Book management" }).click();
    await page.getByText("Online Verification Atlas").first().waitFor();
    await page.getByRole("button", { name: "Cadet profiles" }).click();
    await page.getByRole("heading", { name: "Cadet profiles" }).waitFor();
    await page.getByText("Offline Test Cadet").first().waitFor();
    console.log("PASS: complete books and cadets downloaded into encrypted offline workspace");

    const vault = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => { const request = indexedDB.open("mcs-library-private-offline-v1"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      const record = await new Promise((resolve, reject) => { const request = database.transaction("vault", "readonly").objectStore("vault").get("primary"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      database.close();
      return { hasCiphertext: record.encrypted.byteLength > 0, hasSalt: record.salt.length === 16, containsBookTitle: JSON.stringify(record).includes("Online Verification Atlas") };
    });
    if (!vault.hasCiphertext || !vault.hasSalt || vault.containsBookTitle) throw new Error("Offline library was not encrypted at rest.");
    console.log("PASS: browser storage holds encrypted data, not readable book records");

    await context.setOffline(true);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Offline, not out of reach." }).waitFor({ timeout: 15000 });
    await page.getByRole("link", { name: "Open complete offline library" }).click();
    await page.getByRole("heading", { name: "Your library is here." }).waitFor({ timeout: 20000 });
    await page.getByLabel("Your offline passphrase").fill("incorrect-passphrase");
    await page.getByRole("button", { name: "Open complete offline library" }).click();
    await page.getByText("Incorrect offline passphrase").waitFor({ timeout: 10000 });
    await page.getByLabel("Your offline passphrase").fill("OfflineVault123!");
    await page.getByRole("button", { name: "Open complete offline library" }).click();
    await page.getByText("Complete library · offline workspace").first().waitFor({ timeout: 20000 });
    console.log("PASS: full library unlocks without any network connection");
    await page.getByRole("button", { name: "Reports & analytics" }).click();
    for (const format of ["PDF", "Excel", "CSV"]) {
      const [report] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: format, exact: true }).click()]);
      if (!(await report.path()) || !report.suggestedFilename().toLowerCase().endsWith(format === "Excel" ? ".xlsx" : format === "PDF" ? ".pdf" : ".csv")) throw new Error(`${format} report was not downloaded offline.`);
    }
    console.log("PASS: PDF, Excel and CSV reports export without internet");
    await page.getByRole("button", { name: "Dashboard" }).click();

    await page.getByRole("button", { name: "Add new book" }).click();
    const offlineBook = page.getByRole("dialog", { name: "Add a new book" });
    await offlineBook.getByLabel("Book title").fill("Added Without Internet");
    await offlineBook.getByLabel("Author").fill("Offline Librarian");
    await offlineBook.getByRole("button", { name: "Add to collection" }).click();
    await offlineBook.waitFor({ state: "hidden", timeout: 12000 });
    await page.getByRole("button", { name: "Book management" }).click();
    await page.getByText("Added Without Internet").first().waitFor();
    console.log("PASS: offline inventory edit works and auto-saves locally");
    await page.getByRole("button", { name: "Issue books", exact: true }).click();
    await page.getByRole("combobox", { name: "Select cadet" }).selectOption("12");
    await page.getByPlaceholder("Search available books by title, author or ID...").fill("Added Without Internet");
    await page.locator(".issue-book-option").filter({ hasText: "Added Without Internet" }).click();
    await page.getByRole("button", { name: "Issue 1 book" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).waitFor({ timeout: 12000 });
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Return books", exact: true }).click();
    await page.locator(".data-table tbody tr").filter({ hasText: "Added Without Internet" }).getByRole("button", { name: "Return" }).click();
    await page.getByRole("dialog", { name: "Process a return" }).getByRole("button", { name: "Record return" }).click();
    await page.getByRole("dialog", { name: "Library receipt" }).getByRole("button", { name: "Close", exact: true }).click();
    console.log("PASS: real offline issue and return transactions work");
    await page.getByRole("button", { name: "Librarian management" }).click();
    await page.getByRole("button", { name: "Add librarian" }).click();
    const staffDialog = page.getByRole("dialog", { name: "Add librarian" });
    await staffDialog.getByLabel("Full name").fill("Offline Assistant");
    await staffDialog.getByLabel("Username").fill("offline_assistant");
    await staffDialog.getByLabel("Email address").fill("assistant@example.test");
    await staffDialog.getByLabel("Initial password").fill("AssistantPass123");
    await staffDialog.getByRole("button", { name: "Add librarian" }).click();
    await staffDialog.waitFor({ state: "hidden", timeout: 12000 });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByLabel("Fine per day (Rs.)").fill("15");
    await page.getByRole("button", { name: "Save settings" }).click();
    console.log("PASS: offline staff and borrowing settings save locally");

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export offline changes" }).first().click()]);
    const backup = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    if (backup.format !== "mcs-library-backup" || !backup.data.books.some((book) => book.title === "Added Without Internet") ||
      !backup.data.loans.some((loan) => backup.data.books.find((book) => book.id === loan.bookId)?.title === "Added Without Internet" && loan.status === "returned") ||
      !backup.data.librarians.some((person) => person.username === "vault_admin" && person.passwordHash) ||
      !backup.data.librarians.some((person) => person.username === "offline_assistant" && person.passwordHash) ||
      backup.data.settings[0].finePerDay !== 15) throw new Error("Offline backup cannot restore complete records.");
    console.log("PASS: exported offline backup includes changed books and protected accounts");

    await page.locator(".sidebar-logout").click();
    await page.getByRole("heading", { name: "Your library is here." }).waitFor({ timeout: 10000 });
    await page.getByLabel("Your offline passphrase").fill("OfflineVault123!");
    await page.getByRole("button", { name: "Open complete offline library" }).click();
    await page.getByRole("button", { name: "Book management" }).click();
    await page.getByText("Added Without Internet").first().waitFor();
    console.log("PASS: encrypted offline changes survive locking and reopening");

    await context.setOffline(false);
    const cookies = await context.cookies(url);
    const cookie = cookies.map((item) => `${item.name}=${item.value}`).join("; ");
    const remote = await fetch(`${url}/api/library`, { headers: { cookie } });
    const remoteData = await remote.json();
    if (!remote.ok || remoteData.data.books.some((book) => book.title === "Added Without Internet")) throw new Error("Offline mutation unexpectedly changed the online library.");
    const restored = await fetch(`${url}/api/backup`, { method: "POST", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify({ backup }) });
    if (!restored.ok) throw new Error(`Offline backup could not be restored online: ${JSON.stringify(await restored.json())}`);
    const login = await fetch(`${url}/api/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", identity: "vault_admin", password: "VaultAdmin123" }) });
    if (!login.ok) throw new Error("Restored administrator could not log in.");
    const restoredCookie = login.headers.get("set-cookie").split(";")[0];
    const restoredSnapshot = await (await fetch(`${url}/api/library`, { headers: { cookie: restoredCookie } })).json();
    if (!restoredSnapshot.data.books.some((book) => book.title === "Added Without Internet") ||
      !restoredSnapshot.data.librarians.some((person) => person.username === "offline_assistant") ||
      restoredSnapshot.data.settings.finePerDay !== 15) throw new Error("Offline data did not restore to the online library.");
    console.log("PASS: offline backup restores complete library and accounts online");
    if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
    console.log("ALL COMPLETE OFFLINE LIBRARY TESTS PASSED");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => server.once("exit", resolve)), sleep(2500)]);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (logs.includes("Error")) console.log("Server log tail:", logs.slice(-1200));
  }
})().catch((error) => { console.error("FULL OFFLINE LIBRARY TEST FAILED:", error.message); process.exitCode = 1; });
