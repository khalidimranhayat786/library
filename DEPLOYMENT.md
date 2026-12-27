# Deploying the Mudasir Riaz Library (web edition)

The app has two editions that use the same code:

| Edition | Database | Use it for |
| --- | --- | --- |
| **Offline** (`Start-Offline.bat`) | embedded PostgreSQL on one PC | one librarian PC, no internet |
| **Web** (this guide) | a PostgreSQL server | many users, any computer in the college, online |

On the first start the web edition **creates all tables, imports the 5,420-book catalogue and creates the administrator** from your settings. Nothing to run by hand.

## What you need
- A PostgreSQL database and its connection string (`DATABASE_URL`).
- An administrator login: `ADMIN_USERNAME`, `ADMIN_PASSWORD` (8+ characters), `ADMIN_EMAIL`.
  **Always set these before the site is public.** If you leave them out, the first person to register becomes the administrator.

Everyone who registers later is held as *pending* until the administrator approves them (Staff page).

---

## Option A - Free temporary hosting (Render + Neon) - about 15 minutes

Both are free without a card. Free limits: the site sleeps after ~15 minutes of no use and takes ~30-60 seconds to wake; the free Neon database is small but is plenty for this library.

1. **Put the project on GitHub.** Create a free account at github.com, make a new *private* repository, and upload the project folder (do not upload `node_modules`; `.gitignore` already excludes it).
2. **Database (Neon).** Sign up at neon.tech, create a project, and copy the connection string (it looks like `postgresql://user:pass@ep-xxxx.neon.tech/neondb?sslmode=require`).
3. **Website (Render).** Sign up at render.com, then **New → Web Service**, connect your GitHub repo, and set:
   - Runtime: **Node** - Instance type: **Free**
   - Build command: `npm install && npm run build:web`
   - Start command: `npm run start:web`
   - Health check path: `/api/health`
4. **Environment variables** (Render → Environment):
   `DATABASE_URL` = the Neon string, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_NAME`, `NODE_VERSION` = `22`.
5. Deploy. Open the `https://....onrender.com` address, sign in as the administrator. The first load takes a minute (it is creating the tables and importing the books).

(`render.yaml` in the project does step 3 for you if you choose **New → Blueprint**.)

Other free choices that work the same way: Railway or Koyeb for the site, Supabase for the database. Vercel is possible but needs extra care; Render is the simplest.

## Option A2 - Free hosting without a card (Vercel + Neon)

Use this if Render asks for a card.
1. Keep the GitHub repository and the Neon database from Option A.
2. On vercel.com choose **Sign up with GitHub**, then **Add New → Project**, import `library` and keep the detected **Next.js** settings.
3. Under **Environment Variables** add `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL` and `DB_POOL_MAX` = `1`.
4. Click **Deploy**. The first visit creates the tables and loads the books (a few seconds).
Vercel has no sleeping delay, but free (Hobby) projects are meant for non-commercial use.

## Option B - Free, runs on a college PC (temporary link)

Good for a quick demonstration with no accounts anywhere.
1. Run the offline edition on a PC (`Start-Offline.bat`).
2. Install **Cloudflare Tunnel** (`cloudflared`) and run `cloudflared tunnel --url http://127.0.0.1:17711` - it prints a temporary public `https://` address.
Note: the offline edition only answers `127.0.0.1`, so for a real public/shared site use the Web edition (Option A or C) instead.

## Option C - College server or any PC with Docker (recommended for permanent use)

1. Install Docker (Docker Desktop on Windows, or `apt install docker.io docker-compose-plugin` on Ubuntu).
2. In the project folder: copy `.env.example` to `.env` and set `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `POSTGRES_PASSWORD`.
3. Run: `docker compose up -d --build`
4. Open `http://SERVER-IP:3000` from any computer on the college network.
5. For a proper address with HTTPS, put a reverse proxy (Caddy or Nginx) in front, or use a Cloudflare Tunnel. HTTPS is required for the "download library for offline use" feature.

Without Docker: install Node.js 22 and PostgreSQL 16, create a database, set the variables in `.env`, then `npm install`, `npm run build:web`, `npm run start:web` (use a service manager such as pm2 or NSSM to keep it running).

---

## Backups (important)
- In the app: **Backup & Restore → Download backup** (administrator). Do this after each busy day and keep a copy on a USB drive; it contains password hashes, so keep it private.
- Server side (Docker): `docker compose exec db pg_dump -U library library > backup.sql`
- Neon keeps point-in-time history on its free plan for a short period; still keep your own copies.

## Moving the data you already have
Offline PC → web: on the offline edition download a JSON backup, then on the web edition sign in as administrator and use **Restore a backup** (this replaces the web records).

## Security checklist
- Change the default passwords; use a long `ADMIN_PASSWORD`.
- Serve over HTTPS (Render does this automatically).
- Keep `.env` out of GitHub (it is in `.gitignore`).
- Sign-in locks for 10 minutes after 8 wrong passwords; new staff must be approved.

## Troubleshooting
| Problem | Fix |
| --- | --- |
| Site slow on first open (Render free) | It was asleep; wait ~1 minute. |
| `DATABASE_URL is not set` | Add the variable on your host. |
| Cannot connect to database | Check the string; Neon needs `?sslmode=require`. |
| Cannot sign in as admin | `ADMIN_*` only works on an empty database. Reset the password from Staff, or recreate the database. |
| Health check | `https://your-site/api/health` should show `{"ok":true}` |

## Urdu summary / اردو خلاصہ
1. Neon.tech پر مفت ڈیٹا بیس بنائیں اور اس کا Connection String کاپی کریں۔
2. پروجیکٹ کو GitHub پر اپلوڈ کریں، پھر Render.com پر Web Service بنائیں۔
3. Build: `npm install && npm run build:web` — Start: `npm run start:web`
4. Environment میں `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL` لکھیں۔
5. سائٹ کھولیں اور ایڈمن کے طور پر لاگ اِن کریں۔ تمام 5,420 کتابیں خود بخود شامل ہو جائیں گی۔
