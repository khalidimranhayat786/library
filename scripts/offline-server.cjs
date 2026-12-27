#!/usr/bin/env node
/*
 * Offline launcher: runs the whole library (website + embedded PostgreSQL) on
 * this computer with NO internet and NO database server. Open the printed
 * address in Chrome or Edge.
 *
 *   npm run offline                 start (builds first if needed) and open the browser
 *   npm run offline -- --no-open    start without opening a browser
 *   npm run offline -- --port=18000 use another port
 *
 * Data lives in the same folder the Windows desktop app uses, so both editions
 * see the same library. Only one of them can run at a time; if one is already
 * running, this launcher simply opens it.
 */
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
const serverFile = path.join(standalone, "server.js");
const schemaFile = path.join(root, "desktop", "migrations", "0000_nebulous_runaways.sql");
const args = process.argv.slice(2);
const shouldOpen = !args.includes("--no-open");
const portArg = args.find((arg) => arg.startsWith("--port="));
const preferredPort = Number(portArg ? portArg.slice(7) : process.env.PORT || 17711);

function appDataRoot() {
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Mudasir Riaz Library");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "Mudasir Riaz Library");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "Mudasir Riaz Library");
}
const userData = process.env.MCS_USER_DATA || appDataRoot();
const dataDir = process.env.MCS_DATA_DIR || path.join(userData, "library-data");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (message) => { console.error(`\n  ERROR: ${message}\n`); process.exit(1); };

async function healthy(url) {
  try { return (await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) })).ok; }
  catch { return false; }
}
function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
}
function openBrowser(url) {
  if (!shouldOpen) return;
  try {
    const command = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
    spawn(command[0], command[1], { stdio: "ignore", detached: true, windowsHide: true }).on("error", () => undefined).unref();
  } catch { /* The address is printed below; open it manually. */ }
}

/** One safety copy of the database per calendar day, newest seven kept. */
function dailyBackup() {
  try {
    if (!fs.existsSync(dataDir) || !fs.readdirSync(dataDir).length) return;
    const backupRoot = path.join(userData, "automatic-backups");
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    fs.mkdirSync(backupRoot, { recursive: true });
    const destination = path.join(backupRoot, today);
    if (!fs.existsSync(destination)) fs.cpSync(dataDir, destination, { recursive: true });
    const dated = fs.readdirSync(backupRoot).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort().reverse();
    for (const old of dated.slice(7)) fs.rmSync(path.join(backupRoot, old), { recursive: true, force: true });
  } catch (error) { console.warn("  Automatic backup warning:", error.message); }
}

function ensureBuilt() {
  const ready = fs.existsSync(serverFile) && fs.existsSync(path.join(standalone, ".next", "static")) && fs.existsSync(path.join(standalone, "public"));
  if (ready) return;
  if (!fs.existsSync(path.join(root, "node_modules", "next"))) {
    fail("The project's packages are not installed yet. Connect to the internet ONCE and run:  npm install\n  (on Windows you can double-click Install-Once.bat). After that it runs fully offline.");
  }
  console.log("\n  First start: building the offline website (this takes a few minutes, no internet needed)...\n");
  const result = spawnSync("npm", ["run", "build:offline"], { cwd: root, stdio: "inherit", shell: true });
  if (result.status !== 0 || !fs.existsSync(serverFile)) fail("The build failed. Read the messages above.");
}

(async () => {
  if (!fs.existsSync(schemaFile)) fail(`Database schema file is missing: ${schemaFile}`);
  const url = `http://127.0.0.1:${preferredPort}`;

  if (!(await portFree(preferredPort))) {
    if (await healthy(url)) {
      console.log(`\n  The library is already running at ${url}\n`);
      openBrowser(url);
      return;
    }
    fail(`Port ${preferredPort} is used by another program. Close it, or start with a different port:  npm run offline -- --port=18000`);
  }

  ensureBuilt();
  dailyBackup();
  fs.mkdirSync(dataDir, { recursive: true });

  const child = spawn(process.execPath, [serverFile], {
    cwd: standalone, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production", PORT: String(preferredPort), HOSTNAME: "127.0.0.1",
      MCS_OFFLINE_DB_DIR: dataDir, MCS_OFFLINE_SCHEMA: schemaFile, NEXT_TELEMETRY_DISABLED: "1", DATABASE_URL: "" },
  });
  let logTail = "";
  for (const output of [child.stdout, child.stderr]) output.on("data", (chunk) => { logTail = (logTail + chunk.toString()).slice(-4000); });
  const stop = () => { if (child.exitCode === null) child.kill(); };
  process.on("SIGINT", () => { stop(); process.exit(0); });
  process.on("SIGTERM", () => { stop(); process.exit(0); });
  process.on("exit", stop);
  child.on("exit", (code) => { if (code) console.error(`\n  The library server stopped (code ${code}).\n${logTail}`); process.exit(code ?? 0); });

  let ready = false;
  for (let attempt = 0; attempt < 180 && !ready; attempt++) {
    if (child.exitCode !== null) return;
    ready = await healthy(url);
    if (!ready) await sleep(350);
  }
  if (!ready) { stop(); fail(`The server did not start in time.\n${logTail}`); }

  console.log("\n  ============================================================");
  console.log("   Mudasir Riaz Library is running OFFLINE");
  console.log(`   Open:  ${url}   (Chrome or Edge, on this computer)`);
  console.log(`   Data:  ${dataDir}`);
  console.log("   Close this window (or press Ctrl+C) to stop it.");
  console.log("  ============================================================\n");
  openBrowser(url);
})();
