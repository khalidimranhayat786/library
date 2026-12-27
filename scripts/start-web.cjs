#!/usr/bin/env node
/*
 * Web / hosting launcher:  npm run start:web
 * Runs the production build on 0.0.0.0:$PORT using the PostgreSQL database in DATABASE_URL.
 * (Offline edition for a single PC is `npm run offline`; this one is for servers.)
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
if (!process.env.DATABASE_URL) {
  // No server database configured: this is a single-PC install, so use the offline edition.
  require("./offline-server.cjs");
  return;
}
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("Not built yet. Run:  npm run build:web");
  process.exit(1);
}
process.env.HOSTNAME = process.env.HOSTNAME || "0.0.0.0";
process.env.PORT = process.env.PORT || "3000";
process.env.MCS_SCHEMA_FILE = process.env.MCS_SCHEMA_FILE || path.join(root, "desktop", "migrations", "0000_nebulous_runaways.sql");
process.chdir(standalone);
require(path.join(standalone, "server.js"));
