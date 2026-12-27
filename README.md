# Mudasir Riaz Library Management System

**Military College Sui · Balochistan, Pakistan** — *Knowledge, Discipline and Excellence.*

Librarian registration and role-based login; books and cadet directory; multi-book issues, returns, reservations, stock controls and overdue fines; receipts; activity logs; dashboards; PDF/Excel/CSV reports; full JSON backup and restore.

**This project is offline-first.** After a one-time install it needs no internet and no database server.

---

## Quick start (Windows) — offline in 3 steps

1. **Once, with internet:** install [Node.js LTS](https://nodejs.org) (20.9 or newer), then double-click **`Install-Once.bat`**. It downloads the packages and builds the offline website.
2. **Every day, no internet needed:** double-click **`Start-Offline.bat`**. Your browser opens at **http://127.0.0.1:17711**. Keep the black window open while you work; close it to stop.
3. The first person to register becomes the **administrator**. Later registrations wait for approval.

Prefer a desktop window instead of a browser tab? Double-click **`Start-Desktop.bat`** (same data, same address).
Want a real installer/portable `.exe` for other PCs? Run **`Make-Windows-Installer.bat`** on a Windows PC (needs internet the first time).

### Same thing from a terminal (Windows, macOS, Linux)

```sh
npm install              # once, with internet
npm run offline          # builds on first run, then starts and opens the browser
npm run offline -- --no-open --port=18000   # optional flags
```

### Moving it to a PC that never has internet
Run `npm install` and `npm run build:offline` on any PC **with** internet, then copy the **whole project folder** (including `node_modules` and `.next`) to an offline PC running the **same operating system**, which only needs Node.js installed. Or build the Windows installer/portable app (`Make-Windows-Installer.bat`) and copy `release\*.exe`; that needs nothing installed at all.

## Where your data is

| What | Where (Windows) |
| --- | --- |
| Library database | `%APPDATA%\Mudasir Riaz Library\library-data` |
| Daily safety copies (last 7) | `%APPDATA%\Mudasir Riaz Library\automatic-backups\YYYY-MM-DD` |

Change the folder with the `MCS_DATA_DIR` environment variable. The launcher and the desktop app share the same folder; only one can run at a time (the second simply opens the first). **Also make your own JSON backups** (*Backup & Restore → Download backup*) and keep them on a USB drive — they contain password hashes, so keep them private.

## What changed in this offline edition

- The database now connects **on first use**, so `npm run build` works with no database configured (it used to fail with `DATABASE_URL is required`).
- New `npm run offline` launcher (`scripts/offline-server.cjs`) runs the full app with the embedded PostgreSQL (PGlite) — no Electron needed — plus Windows double-click files.
- Service worker no longer fails to install when one cached file is missing; cache name handling is consistent.
- Fixed: editing *My profile* inside the offline browser copy used to wipe the other librarians from the list.
- Dates use the computer's local time zone (UTC made "today" wrong in Pakistan between midnight and 5 am).
- Offline browser copy is stored without duplicating every record, so saves are lighter.
- Sign-in is locked for 10 minutes after 8 wrong passwords; the offline server only answers `127.0.0.1` / `localhost` hosts.
- The Windows desktop app opens an already running offline server instead of starting a second database on the same folder.
- Added placeholder crest, hero and icon images (see below), `.env.example`, `.gitignore`, and a build-time check that required files exist.

### Images you should replace
`public/images/{mcs-crest.png, library-hero.jpg, cadets-clubs.jpg, app-icon-192.png, app-icon-512.png}` and `desktop/{icon.png, icon.ico}` are **neutral placeholders** (the original images were not in the supplied zip). Put your official files at the same paths and rebuild. Confirm institutional brand authorization before wider distribution. You can also change the logo in **Settings**.

## Web edition (PostgreSQL) for hosting

The same app can run on a server with a real PostgreSQL database. **Full step-by-step guide: [DEPLOYMENT.md](DEPLOYMENT.md)** (Docker, free hosting with Render + Neon, college server, backups).

```sh
cp .env.example .env     # set DATABASE_URL, ADMIN_USERNAME, ADMIN_PASSWORD
npm install
npm run build:web
npm run start:web        # http://localhost:3000 - tables, books and the admin are created automatically
```

Or with Docker: `docker compose up -d --build`.

Demo-account edits are kept in the browser's IndexedDB and never touch the real database. The web edition and the offline edition have **separate databases and accounts**; move data between them with a JSON backup (create a local administrator on the offline side, then restore).

## Optional: offline copy inside a browser (while the website is online)

1. **While online**, sign in as administrator → **Backup & Restore → Download complete library**, and choose a strong passphrase. Everything (books, covers, cadets, photos, loans, reservations, fines, staff) is saved **encrypted** in this browser.
2. Later, with no internet, open the site and choose **Open complete offline library** (or `/?offline=1`) and enter the passphrase. The passphrase cannot be recovered.
3. Offline changes do **not** sync automatically. Use **Export offline changes**, review, then restore on the online side (restoring replaces online records — keep a backup first).

This needs a secure origin: `https://…` or `http://localhost` / `http://127.0.0.1`. It will not work from a plain `http://192.168.x.x` address.

## Troubleshooting

| Message | Fix |
| --- | --- |
| "packages are not installed yet" | Run `Install-Once.bat` / `npm install` once with internet. |
| "Port 17711 is used by another program" | Close it, or `npm run offline -- --port=18000`. |
| Browser shows nothing | Keep the black window open; open the printed address in Chrome or Edge. |
| "Too many failed sign-in attempts" | Wait 10 minutes, or restart the launcher. |
| Build says files are missing | Restore the listed file(s); see "Images you should replace". |

## Checks

`npm run test:offline` (needs Playwright's Chromium, installed once while online with `npx playwright install chromium`) runs the sign-in, demo-workspace and encrypted-vault tests against a temporary offline database. `npm run typecheck` and `npm run lint` check the code.

## Data and image notes

- Book IDs, cadet IDs, usernames and emails are unique. Issue, return and reservation operations validate availability, limits and dates. Passwords are bcrypt hashes; sessions are HTTP-only.
- Covers, cadet photos, staff photos and logos are resized and stored in the local database.
- Dates and currency are shown for Pakistan; fines are in rupees. The administrator can change loan periods, limits, fines and library identity in Settings.
- The desktop edition uses file-backed **PGlite (embedded PostgreSQL)**, not SQLite, so both editions share one validated Drizzle schema and backup format.
