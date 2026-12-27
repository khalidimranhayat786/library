const { app, BrowserWindow, dialog, session } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

app.setName("Mudasir Riaz Library");
const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();

let server = null;
let window = null;
let closing = false;
let baseUrl = "";
let logTail = "";

function tryPort(preferred) {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.once("error", reject);
    listener.listen(preferred, "127.0.0.1", () => {
      const port = listener.address().port;
      listener.close(() => resolve(port));
    });
  });
}

async function getFreePort() {
  try { return await tryPort(17711); }
  catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
    return tryPort(0);
  }
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 90; attempt++) {
    if (server && server.exitCode !== null) throw new Error(`Local library server stopped unexpectedly.\n${logTail.slice(-1800)}`);
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch { /* The server is still starting. */ }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`The local library server did not start.\n${logTail.slice(-1800)}`);
}

function createWindow(root) {
  window = new BrowserWindow({
    width: 1480, height: 940, minWidth: 980, minHeight: 670,
    show: false, backgroundColor: "#0b2349", autoHideMenuBar: true,
    title: "Mudasir Riaz Library Management System",
    icon: app.isPackaged ? path.join(root, "icon.png") : path.join(root, "desktop", "icon.png"),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true,
      webSecurity: true, devTools: !app.isPackaged },
  });
  window.once("ready-to-show", () => window?.show());
  window.webContents.on("will-navigate", (event, url) => { if (!url.startsWith(baseUrl)) event.preventDefault(); });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("closed", () => { window = null; });
  window.loadURL(baseUrl);
}

async function startDesktop() {
  const root = path.resolve(__dirname, "..");
  const resources = app.isPackaged ? process.resourcesPath : root;
  const serverRoot = app.isPackaged ? path.join(resources, "standalone") : path.join(root, ".next", "standalone");
  const serverFile = path.join(serverRoot, "server.js");
  const schemaFile = app.isPackaged ? path.join(resources, "schema.sql") : path.join(root, "desktop", "migrations", "0000_nebulous_runaways.sql");
  if (!fs.existsSync(serverFile)) throw new Error("Desktop server not found. Run npm run build and node desktop/prepare.cjs before launching Electron.");
  if (!fs.existsSync(schemaFile)) throw new Error("Desktop database schema is missing from this installation.");
  // If `npm run offline` is already serving the library, open that server instead of
  // starting a second database engine on the same data folder (two writers could corrupt it).
  let existing = false;
  try { existing = (await fetch("http://127.0.0.1:17711/api/health", { signal: AbortSignal.timeout(800) })).ok; } catch { /* nothing running yet */ }
  const port = existing ? 17711 : await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  const userData = app.getPath("userData");
  const dataDir = path.join(userData, "library-data");
  // Keep one automatic offline safety copy per day, made before opening the
  // embedded database. Retain the seven most recent dated copies.
  try {
    if (!existing && fs.existsSync(dataDir) && fs.readdirSync(dataDir).length) {
      const backupRoot = path.join(userData, "automatic-backups");
      const today = new Date().toISOString().slice(0, 10);
      fs.mkdirSync(backupRoot, { recursive: true });
      const destination = path.join(backupRoot, today);
      if (!fs.existsSync(destination)) fs.cpSync(dataDir, destination, { recursive: true });
      const dated = fs.readdirSync(backupRoot).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort().reverse();
      for (const old of dated.slice(7)) fs.rmSync(path.join(backupRoot, old), { recursive: true, force: true });
    }
  } catch (error) { console.error("Automatic backup warning:", error); }
  if (!existing) fs.mkdirSync(dataDir, { recursive: true });

  // Refuse every external request. The app, its images and its data are local.
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const url = new URL(details.url);
      callback({ cancel: !(["data:", "blob:", "file:"].includes(url.protocol) ||
        (url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port === String(port))) });
    } catch { callback({ cancel: true }); }
  });

  if (!existing) server = spawn(process.execPath, [serverFile], {
    cwd: serverRoot, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1",
      MCS_OFFLINE_DB_DIR: dataDir, MCS_OFFLINE_SCHEMA: schemaFile, NEXT_TELEMETRY_DISABLED: "1", DATABASE_URL: "" },
  });
  for (const output of server ? [server.stdout, server.stderr] : []) output.on("data", (chunk) => { logTail = (logTail + chunk.toString()).slice(-5000); });
  server?.on("exit", (code) => {
    if (!closing) dialog.showErrorBox("Library server stopped", `The local server exited with code ${code}.\n\n${logTail.slice(-1500)}`);
  });
  if (!existing) await waitForServer(baseUrl);
  createWindow(resources);
}

app.on("second-instance", () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
app.on("before-quit", () => { closing = true; if (server && server.exitCode === null) server.kill(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (!window && baseUrl) createWindow(app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "..")); });
if (singleInstance) app.whenReady().then(startDesktop).catch((error) => { dialog.showErrorBox("Unable to open library", error.message); app.quit(); });
