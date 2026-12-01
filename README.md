# PENJAGA - Sistem Pengurusan Operasi Keselamatan

**Sistem Pengurusan Operasi Keselamatan Berasaskan Kepintaran Buatan (PENJAGA)** is a full-stack prototype for security-guard operations:

- Guard duty scheduling and attendance
- Daily incident reports with evidence uploads
- Local AI classification of reports, with alerts for High and Critical risk
- Report review and follow-up actions
- Notifications, audit trail and CSV export
- A 3D building command centre
- Phone-friendly screens

The AI only suggests a category and risk level. People approve reports and manage follow-ups. The system does not include CCTV, IoT sensor or door access control integration, and it does not predict schedules or forecast incidents.

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS, React Router, Axios, TanStack Query, Recharts, three.js (React Three Fiber) |
| Backend | Node.js 24, Express 4, JWT, bcrypt, helmet, multer |
| Database | PostgreSQL, SQL migrations, `pg` driver |
| Classification | Multinomial Naive Bayes written in JavaScript, plus context rules |
| Testing | Node test runner, Playwright, ESLint |
| Deployment | Docker Compose with Nginx; Vercel for the frontend only |

## Project structure

| Path | Contents |
| --- | --- |
| `src/` | React frontend (pages, components, API client) |
| `backend/` | Express API with its own `package.json` |
| `backend/ml/` | Text model, report analysis, clarification dialogue |
| `backend/services/` | Background NLP jobs, automatic learning, 3D and dashboard queries |
| `backend/database/` | Base schema, role definitions, migrations and seed data |
| `public/models/` | GLB building models |
| `tests/`, `scripts/` | Browser tests, logic tests and tooling |
| `docs/` | Academic, testing and security documentation |

## Setup

Requires Node.js 24 and PostgreSQL.

```bash
npm install
npm --prefix backend install
```

Create an empty database:

```bash
createdb penjaga_db
```

Copy `backend/.env.example` to `backend/.env` and set your own values:

```env
PORT=3000
FRONTEND_URL=http://localhost:5173
JWT_SECRET=replace-with-unique-random-secret-at-least-32-characters
PGHOST=localhost
PGPORT=5432
PGDATABASE=penjaga_db
PGUSER=your_database_role
PGPASSWORD=your_private_database_password
```

`DATABASE_URL` can replace the `PG*` variables. Initialize the empty database:

```bash
npm --prefix backend run db:migrate -- --init
```

This creates the schema, the three roles and all migrations. It creates no users, posts or reports. Create the first administrator by setting `BOOTSTRAP_USERNAME`, `BOOTSTRAP_PASSWORD`, `BOOTSTRAP_EMAIL` and `BOOTSTRAP_NAME`, then running `node scripts/bootstrap-admin.js` inside `backend/`. See the [installation guide](docs/final/INSTALLATION_GUIDE.md). Incident categories, checklist items, posts and weekly schedules must also exist before reports and rosters can be used.

### Updating an existing installation

Back up first, apply pending migrations, then restart the API. Never edit a migration that has already been applied.

```bash
npm --prefix backend run db:status
npm --prefix backend run db:backup
npm --prefix backend run db:migrate
```

Migration 010 is required to change passwords. Migration 011 enables server-side sign-out and the append-only audit trail.

## Run

Start or reuse both services, with database and model checks:

```bash
npm run dev:system
```

Open the sign-in URL it prints. It does not initialize, migrate or seed the database. See [working report flow](docs/testing/OPERATIONAL_FLOW.md).

To run them separately:

```bash
npm --prefix backend start
npm run dev
```

The frontend is at `http://localhost:5173/login`. The API listens on port 3000, with `/api/health` and `/api/ready` (database check). With the API running, `npm --prefix backend run smoke` runs the deployment smoke test.

## Roles and screens

| Screen | Path | Roles |
| --- | --- | --- |
| Log masuk | `/login` | Public |
| Ringkasan | `/dashboard` | Pentadbir Sistem, Ketua Pengawal |
| Ringkasan pengawal | `/pengawal` | Pengawal Keselamatan |
| Jadual bertugas (attendance; CSV import for admin) | `/jadual` | All roles |
| Laporan harian | `/laporan` | Pengawal Keselamatan |
| Semakan / pemantauan laporan | `/semakan` | Pentadbir Sistem, Ketua Pengawal |
| Tindakan susulan | `/tindakan` | Pentadbir Sistem, Ketua Pengawal |
| Pusat Kawalan 3D | `/3d-command-centre` | Pentadbir Sistem, Ketua Pengawal |
| Pengguna | `/pengguna` | Pentadbir Sistem |
| Pos kawalan | `/pos` | Pentadbir Sistem |
| Rekod aktiviti | `/audit` | Pentadbir Sistem |
| Notifikasi | `/notifikasi` | All roles |
| Tukar kata laluan | `/kata-laluan` | All roles |

Only the chief approves or rejects reports. Only the administrator creates a follow-up action and changes its official status; the chief adds progress notes. The backend enforces roles; frontend route guards are for presentation.

### Demo accounts

These exist only in databases loaded with the demo data in `backend/database/seed.sql`. **Never load it in production.** All use the password `Password123!`.

| Role | Username |
| --- | --- |
| Pentadbir Sistem | `admin` |
| Ketua Pengawal | `ketua` |
| Pengawal Keselamatan | `amir`, `siti`, `kumar` |

Sign in with the username (case and surrounding spaces are ignored). New and changed passwords need at least 10 characters and must not be common or easy to guess. The app signs out after 30 minutes without input.

## How a report is processed

1. A guard submits a report with a post, shift, narrative, checklist and optional evidence (up to 6 JPEG, PNG, WebP or PDF files, 8 MB each).
2. One transaction saves the report, checklist, a durable job in `tbl_job_nlp` and an audit record. The API responds without waiting for classification.
3. A background worker classifies the report, saves the result in `tbl_hasil_nlp`, updates the risk level and notifies active chiefs once if it is High or Critical.
4. The chief approves or rejects it and decides whether follow-up is needed.
5. The administrator creates the follow-up action and moves it through `Baru`, `Dalam Tindakan` and `Selesai`.

## Classification

The trained model suggests the **incident category**. Context rules label each mention as reported, suspected, negated, drill or unclear, and the **risk score is rule-based** (category priority plus matched phrases). Unsupported cases stay `Unknown`. The conservative keyword check can raise an alert even when the context analysis disagrees.

| Risk level | Score |
| --- | --- |
| Low | 0-30 |
| Medium | 31-60 |
| High | 61-80 |
| Critical | 81-100 |

Confidence is an uncalibrated model score or keyword coverage, not the probability of a real incident. The model is trained on disclosed **synthetic** examples, so its development results are not real-world accuracy. Active keywords and priorities are stored in `tbl_kategori_insiden`.

Retrain the baseline model, which writes `backend/ml/model/nlp-model.json`:

```bash
npm run train:nlp
```

Details: [classification model and data](docs/testing/AUTOMATIC_CLASSIFICATION.md) and [`backend/ml/README.md`](backend/ml/README.md).

### Automatic learning

A chief can confirm a report's category and separately opt it into training. After at least 20 new eligible families, a candidate model is trained and activated only if it passes regression and safety checks. Demo data and the model's own predictions are not used. See [automatic learning](docs/testing/AUTOMATIC_LEARNING.md).

> **Known issue (checked 25 November 2026):** `Latihan kebakaran selesai tanpa kejadian sebenar` is classified as a reported Critical fire, because `sebenar` cancels the drill context. This sentence is one of the fixed safety checks, so candidate models currently fail the gate and cannot be activated.

## 3D command centre

Eight building identities use six exterior models, with 15 official security posts and building-scoped operational records. Only the selected GLB is downloaded. Marker positions are visual estimates, and indoor coordinates are not configured. Model files in `public/models/` are publicly downloadable; operational data requires an administrator or chief account. See [building integration](docs/testing/BUILDING_LIBRARY_INTEGRATION.md), [official post configuration](docs/testing/DJM_OFFICIAL_POSTS.md) and the [model catalogue](artifacts/README.md).

## API overview

Base URL: `http://localhost:3000/api`. All routes except health, readiness and login need a bearer token. Guards only see their own records. `/jadual` and `/schedules` are the same router.

| Method and path | Role |
| --- | --- |
| GET `/health`, `/ready` | Public |
| POST `/auth/login` | Public |
| GET `/auth/me`; POST `/auth/logout`, `/auth/change-password` | Signed in |
| GET `/meta` | Signed in |
| GET `/reports`, `/reports/:id`, `/reports/export.csv` | Signed in |
| POST `/reports` | Guard |
| PATCH `/reports/:id/review`, `/reports/:id/classification` | Chief |
| GET `/dashboard` | Admin, chief |
| GET `/dashboard/guard` | Guard |
| GET `/actions` | Admin, chief |
| POST `/actions`; PATCH `/actions/:id` | Admin |
| POST `/actions/:id/request-update`, `/actions/:id/progress/seen` | Admin |
| POST `/actions/:id/progress` | Chief |
| GET `/schedules/my-schedule` | Guard |
| POST `/schedules/assignments/:id/check-in`, `/schedules/assignments/:id/check-out` | Guard |
| GET `/schedules/mingguan`, `/schedules/mingguan/:id`, `/schedules/mingguan/:id/coverage-summary` | Admin, chief |
| POST `/schedules/mingguan/:id/assignments`, `/schedules/mingguan/:id/daily-assignments` | Admin, chief |
| GET and POST `/schedules/mingguan/:id/copy-next` | Admin, chief |
| PUT and DELETE `/schedules/assignments/:id` | Admin, chief |
| GET and POST `/schedules/keperluan-pos`; POST `/schedules/check-conflict` | Admin, chief |
| POST `/schedules/mingguan/:id/import-csv`, `/schedules/mingguan/:id/upload-pdf` | Admin |
| POST `/schedules/mingguan/:id/confirm`, `/lock`, `/unlock` | Admin |
| GET `/notifications`, `/notifications/unread-count` | Signed in, own only |
| PATCH `/notifications/:id/read`, `/notifications/read-all` | Signed in, own only |
| GET `/audit` (`?format=csv`), `/audit/security-summary` | Admin |
| GET, POST `/users`; PATCH `/users/:id` | Admin |
| GET, POST `/posts`; PATCH `/posts/:id` | Admin |
| GET `/3d/locations`, `/3d/overview`, `/3d/incidents`, `/3d/filters`, `/3d/locations/:id/summary` | Admin, chief |
| PATCH `/3d/locations/:id/mapping` | Admin |

Evidence is downloaded from `/uploads/:filename` (outside `/api`) with a token, and only by an authorised user.

## Testing

```bash
npm run check
npm run test:backend
npm run test:building
npm run test:events
npm run test:evaluation
npm run test:building:browser
npm run test:phase8:browser
npm run test:phase5:browser
npm run demo:phase6:prepare
npm run test:phase6
```

- `npm run check` runs lint, backend syntax checks and the production build. It does not run tests.
- Database tests need a local PostgreSQL configured for testing.
- Phase 5 and 6 use separate synthetic demo databases (see the [demonstration checklist](docs/psm-evaluation/DEMONSTRATION_CHECKLIST.md)). Never point them at an operational database.
- Playwright uses Microsoft Edge by default. Set `PLAYWRIGHT_CHANNEL=chromium` for the bundled Chromium.

**Current status:** in the GitHub quality run for commit `3815215`, three phase 5 tests fail, so the phase 6 and dependency-audit steps do not run. The earlier steps in that run passed.

## Security

Passwords are hashed with bcrypt. Sessions are 12-hour JWTs with server-side sign-out. The API also uses role checks, rate limits, parameterised SQL, upload signature checks and an append-only audit trail. Some of these need migrations 010 and 011. There is no multi-factor authentication or independent penetration test. See [security controls and gaps](docs/SECURITY.md).

## Deployment

Docker Compose runs PostgreSQL, the API and an Nginx-served frontend; only Nginx publishes a port. Put HTTPS in front of it before real use. Production needs a unique `JWT_SECRET` of at least 32 characters and an explicit `FRONTEND_URL`.

A sign-in-disabled frontend preview was published at <https://penjaga-security-preview.vercel.app> (`VITE_PREVIEW_ONLY=true`, no backend). A working Vercel deployment needs a hosted HTTPS API in `VITE_API_URL`.

See [DEPLOYMENT.md](DEPLOYMENT.md) for environment variables, build steps, readiness checks, backups and the release checklist.

## Project documents

- [Project handover](docs/final/PROJECT_HANDOVER.md) and [user manual](docs/final/USER_MANUAL.md)
- [Evaluation plan](docs/psm-evaluation/SYSTEM_TEST_PLAN.md): participant results are still pending collection
- [Academic draft](docs/psm/FINAL_PSM_REPORT_DRAFT.md)
- NLP development history: [Phase 7](docs/NLP_PHASE7.md) and [Phase 8](docs/NLP_PHASE8.md)

Some older documents describe earlier versions of the system. Where they differ from the code, the code is correct.
