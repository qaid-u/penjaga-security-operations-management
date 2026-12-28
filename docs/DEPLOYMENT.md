# PENJAGA deployment

PENJAGA uses React, Express and standard PostgreSQL. No external backend platform is required. The full operator reference is [the deployment guide](final/DEPLOYMENT_GUIDE.md).

## One-server deployment with Docker Compose

Configure private values using `.env.deployment.example`: database credentials, a unique JWT secret and the exact public frontend origin. Keep this file outside Git. Configure HTTPS at the intended reverse proxy before public access.

```sh
docker compose --env-file .env.deployment config --quiet
docker compose --env-file .env.deployment up -d --build
```

Compose runs PostgreSQL, the Express API, and Nginx serving the React build. Only Nginx publishes a port. Database records and uploaded evidence use persistent volumes. The API runs ordered database migrations before listening; a failed migration prevents startup. A new database gets the schema and three role definitions, with no demo accounts or report seeds. Existing databases are upgraded without resetting records.

Create the first administrator using `backend/scripts/bootstrap-admin.js` and private `BOOTSTRAP_*` environment values. Configure users and operational records through the application.

## Vercel frontend with a hosted API

1. Deploy the Express service and PostgreSQL using the Compose setup above on a server with HTTPS and persistent storage. The Nginx service can serve the API at `https://api.example.com/api` through the server's HTTPS proxy. Set `FRONTEND_URL` on that server to the exact Vercel frontend origin, then create the first admin.
2. Import the GitHub repository into Vercel with its root directory at the repository root. Set `VITE_API_URL` to the hosted API base, for example `https://api.example.com/api`. The repository's Vercel build validates this setting. Reserve `VITE_PREVIEW_ONLY=true` for previews with sign-in disabled.
3. Deploy or redeploy the Vercel frontend after setting the build variables. Verify the API's `/api/ready` endpoint, sign in with the new admin, and confirm the dashboard and evidence uploads work.

Keep the database URL, JWT secret and admin credentials on the API host. Vercel's frontend only needs the public HTTPS API URL. Express stays on a long-running service so evidence and classification jobs retain their existing storage and execution model.

## Vercel frontend and API together

`deployment/stage.cjs` packages the React build and the Express API for one Vercel project. Vercel has no always-running worker, so report analysis runs in two places:

- After each report submission or reanalysis, the API clears the whole queue and retries failures for up to about 40 seconds.
- A scheduled run calls `GET /api/cron/nlp` daily between 06:00 and 06:59 Malaysia time and clears anything still waiting. It answers `{"processed": n, "waiting": n}`.

Set `CRON_SECRET` in the Vercel project's production environment to a random value of at least 16 letters and digits, then deploy. Without it the endpoint answers 401 and the scheduled run does nothing. After deploying, use **Run** on the project's Cron Jobs page and confirm a 200 response in the logs.

Vercel refuses request bodies over 4.5 MB. `stage.cjs` sets `VITE_MAX_UPLOAD_MB=4`, so the browser reduces photos when a form's total exceeds 4 MB and refuses what still does not fit, such as a large PDF. Other builds leave it unset and send originals.

The schedule is daily because Vercel's Hobby plan rejects a deployment with a more frequent one. On Pro, change `schedule` in `deployment/stage.cjs` to `*/5 * * * *`. Jobs that fail three times stay `failed` and need a manual reanalysis.

## Official site: penjaga.seladevs.my

The official site is the Vercel project `penjaga` (React build and API together, no demo logins). `penjaga-security-preview` is the public demo with dummy data and shared passwords. The official domain must belong to `penjaga` only.

The build calls `/api` on its own address, so it works on every domain attached to the project. The API still checks the browser's origin, so `FRONTEND_URL` must list each of those domains.

Switch over in this order:

1. Back up the official database: `npm --prefix backend run db:backup` with the official database settings. Confirm that `db:status` shows no pending migration.
2. In the `penjaga` project, set the production `FRONTEND_URL` to `https://penjaga.seladevs.my,https://penjaga.vercel.app`.
3. Run `node deployment/stage.cjs`, then `vercel deploy --prod` inside `.hosting.local/penjaga`. Sign in at `https://penjaga.vercel.app` to confirm the release.
4. Move `penjaga.seladevs.my` from `penjaga-security-preview` to `penjaga` in Vercel's Domains settings. Move it, do not remove and re-add it: `seladevs.my` is verified through DNS outside this Vercel account. Done on 27 December 2026.
5. Open `https://penjaga.seladevs.my/api/ready`. It must return JSON with `"status":"Ready"`, and the login page must not show demo accounts. Sign in as each role and submit one report.
6. Check that no official account is a demo account or uses the demo password.

To roll back, move the domain back to `penjaga-security-preview`, or promote the previous `penjaga` deployment in Vercel.

## Public demo server

`render.demo.yaml` runs `backend/scripts/demo-start.js` against its own dummy database. It shows the same fictional data as the official site's presentation set (`seed-presentation.js`): six show accounts, two weeks of duties, 24 reports with follow-ups and notifications. No official record is copied.

On the first start of each Malaysian day the script **drops every table** in the demo database and rebuilds it in one transaction, dated to that day. A failed rebuild changes nothing and the next start tries again. Later starts on the same day keep the data, including visitors' changes. A server that stays awake past midnight rebuilds at its next restart; restarting it also does not undo same-day changes.

The rebuild needs `DEMO_SEED=true` and refuses a Supabase host. Never set `DEMO_SEED` on a database that holds real records.

The show accounts (`pentadbir.razak`, `ketua.halim`, `pengawal.aiman`, used by the one-click buttons, and three more guards) and the seed accounts (`admin`, `ketua`, `amir`, `siti`, `kumar`) all use the public demo password from the README.

## PostgreSQL on a separate host

Express accepts either `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, or a private `DATABASE_URL`. Use verified TLS for remote database connections. URL connections in production verify certificates by default; provide `PGSSL_CA` when your database requires a private CA. `PGSSLMODE=disable` is for an explicitly trusted internal connection. No hostname-specific connection rules are used.

Keep existing Express authentication and authorization. Frontend environment variables contain only the public API address; database credentials belong exclusively on the backend.

## Migrations and recovery

Run from the repository root:

```sh
npm --prefix backend run db:status
# Stop application writers, back up database and uploads, then upgrade:
npm --prefix backend run db:backup
npm --prefix backend run db:migrate
# Only for an empty database:
npm --prefix backend run db:migrate -- --init
```

Each migration is recorded with a SHA-256 checksum. Modified applied migrations and unknown versions stop the upgrade. New migrations and ledger entries commit together. Migration 007 converts the recognized historical action label `Dalam Proses` to `Dalam Tindakan`, auditing each change and preserving IDs, content and operational dates. Other invalid legacy data causes rollback; no records are deleted. Existing `migrate:3d` and `migrate:nlp` commands delegate to the same runner.

The backup command requires installed PostgreSQL client utilities (on PATH, or set `PG_BIN`). It creates a private ignored backup directory containing a custom-format database dump, uploaded evidence and a manifest. Run it during a maintenance window with application writers stopped for a consistent database/evidence backup. Test restoration into a separate database before relying on it for recovery; never overwrite the live database to test a backup.

Verify `/api/health`, `/api/ready`, role-specific login, reporting, attendance, attachments and exports after deployment. A successful local test or Git push is not a production deployment.
