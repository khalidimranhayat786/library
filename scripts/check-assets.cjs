/* Runs before `npm run build`: fail early, with a clear message, if a file the app needs is missing. */
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const required = [
  "public/images/mcs-crest.png", "public/images/library-hero.jpg", "public/images/cadets-clubs.jpg",
  "public/images/app-icon-192.png", "public/images/app-icon-512.png",
  "public/sw.js", "public/offline.html", "public/manifest.webmanifest",
  "desktop/icon.png", "desktop/icon.ico", "desktop/migrations/0000_nebulous_runaways.sql",
];
const missing = required.filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  console.error("\nThese files are required but missing:\n  - " + missing.join("\n  - ") + "\n");
  process.exit(1);
}
console.log(`Asset check passed (${required.length} files).`);
