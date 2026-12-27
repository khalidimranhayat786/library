// Copies static files next to the standalone server (needed after `next build` for hosting).
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) throw new Error("Run `next build` first.");
fs.cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true, force: true });
fs.cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true, force: true });
const mig = path.join(standalone, "desktop", "migrations");
fs.mkdirSync(mig, { recursive: true });
fs.copyFileSync(path.join(root, "desktop", "migrations", "0000_nebulous_runaways.sql"), path.join(mig, "0000_nebulous_runaways.sql"));
console.log("Web bundle prepared.");
