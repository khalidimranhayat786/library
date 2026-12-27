const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  throw new Error("Build the Next.js application first: npm run build");
}
fs.cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true, force: true });
const publicRoot = path.join(root, "public");
const downloadRoot = path.join(publicRoot, "downloads");
fs.rmSync(path.join(standalone, "public", "downloads"), { recursive: true, force: true });
fs.cpSync(publicRoot, path.join(standalone, "public"), { recursive: true, force: true,
  filter: (source) => source !== downloadRoot && !source.startsWith(`${downloadRoot}${path.sep}`) });
const migrationDir = path.join(standalone, "desktop", "migrations");
fs.mkdirSync(migrationDir, { recursive: true });
fs.copyFileSync(path.join(__dirname, "migrations", "0000_nebulous_runaways.sql"), path.join(migrationDir, "0000_nebulous_runaways.sql"));

// Next's standalone tracer creates relative symlinks for external modules.
// Windows installer archives need real directories instead of those links.
function materializeLinks(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory)) {
    const location = path.join(directory, entry);
    const info = fs.lstatSync(location);
    if (info.isSymbolicLink()) {
      const target = fs.realpathSync(location);
      fs.unlinkSync(location);
      fs.cpSync(target, location, { recursive: true, force: true, dereference: true });
    } else if (info.isDirectory()) materializeLinks(location);
  }
}
materializeLinks(path.join(standalone, ".next", "node_modules"));
console.log("Standalone desktop bundle prepared with static assets, database schema and Windows-safe modules.");
