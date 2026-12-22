# Backend: Time Tracker API

The REST API of the Time Tracker. The mobile app uses it to sign in, clock in and out and take breaks. The
dashboard uses it for shifts, time entries, approvals, reports and CSV exports. Data, sign-in and file storage are
in Supabase.

## Technologies

- Node.js 22+ and TypeScript (run with `tsx` in development, compiled with `tsc` for production)
- Fastify 5, with Helmet, CORS, rate limiting, multipart uploads and Swagger UI
- Zod 4 for validating every request and response (`fastify-type-provider-zod`)
- Supabase JS client: PostgreSQL with row level security, Auth, Storage
- Vitest for unit and integration tests

## Prerequisites

| Software | Version |
| --- | --- |
| Node.js | 22 or newer (tested with 24) |
| npm | 10 or newer (comes with Node.js) |
| A Supabase project | with the migrations from [`/database`](../database) applied |

The repository is already connected to a hosted demo project (`database/hosted.json`), so you only need your own
Supabase project if you want separate data.

## Installation

Quickest, for all three sub-projects at once, from the repository root:

```bash
npm run setup        # installs packages and writes backend/.env, dashboard/.env and mobile/.env
```

Or for the backend alone:

```bash
cd backend
npm install
cp .env.example .env # then fill in the values (see below)
```

## Environment variables

All variables are read and validated in [`src/config/env.ts`](src/config/env.ts). The API does not start if a
required one is missing or invalid, and says which one.

| Variable | Required | Default | What it is |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Yes | | Project URL, e.g. `https://your-project-ref.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | | The project's **publishable** key (`sb_publishable_...`) |
| `HOST` | No | `0.0.0.0` | Network interface. `0.0.0.0` lets phones on the same Wi-Fi reach the API |
| `PORT` | No | `4100` | Port |
| `CORS_ORIGINS` | No | `http://localhost:5174` | Comma-separated browser origins allowed to call the API |
| `PASSWORD_RESET_REDIRECT_URL` | No | `http://localhost:5174/reset-password` | Page that the password reset email links to |

The API never uses the Supabase secret or service-role key. Every database query runs with the signed-in person's
own JWT, so row level security always applies. Do not add a secret key to `.env`.

## Run locally

```bash
npm run dev          # http://localhost:4100, restarts after each change
```

- Health check: `http://localhost:4100/health` answers `{"status":"ok"}`
- Interactive API docs (Swagger UI): `http://localhost:4100/docs`

Production build:

```bash
npm run build        # compiles TypeScript to dist/
npm start            # runs dist/server.js
```

## Tests

```bash
npm run typecheck    # TypeScript, no output files
npm test             # unit tests and API integration tests (Vitest)
```

`npm test` has two parts:

- `test/units.test.ts`: dates, report totals, CSV quoting, password rules, image checks, the retry logic. No
  network needed.
- `test/api.test.ts`: runs the real API in-process against the Supabase project in `.env`. It needs the QA
  accounts from [`database/qa-accounts.sql`](../database/qa-accounts.sql) (run it once in the Supabase SQL Editor)
  and reads, but never changes, the demo accounts from [`database/seed.sql`](../database/seed.sql). The QA
  accounts' own test entries are moved to a random past day and approved, so they never show up in the demo.

`npm run check` in the repository root runs the type checks, tests and builds of all three sub-projects.

## Routes

Every error has the form `{ "statusCode", "error", "message" }`. "Manager" means the roles `manager` and `admin`.

| Route | Who | What |
| --- | --- | --- |
| `GET /health` | Everyone | Health check |
| `POST /auth/register` | Everyone | Name, email, password (8+ characters, a letter and a digit) |
| `POST /auth/login` | Everyone | Returns the JWT and a refresh token |
| `POST /auth/refresh` | Everyone | Swaps the refresh token for a new session |
| `POST /auth/forgot-password` | Everyone | Sends the Supabase reset email |
| `GET /auth/me` | Signed in | Profile and role |
| `POST /auth/me/avatar` | Signed in | Profile photo (JPEG, PNG or WebP up to 3 MB), kept in Supabase Storage |
| `GET /shifts/my?from&to` | Signed in | Own planned shifts |
| `GET /shifts?week&employeeId` | Manager | All shifts of a week |
| `POST /shifts` | Manager | Plan a shift |
| `PATCH /shifts/:id` | Manager | Change, cancel or restore a shift |
| `GET /time-entries/current` | Signed in | Everything the time clock shows |
| `POST /time-entries/clock-in` | Signed in | Server time, linked to today's shift |
| `POST /time-entries/clock-out` | Signed in | Closes the entry, applies the break rules |
| `POST /time-entries/:id/breaks` | Signed in | Start a break |
| `PATCH /breaks/:id/end` | Signed in | End the break |
| `GET /time-entries/my?page&pageSize&from&to` | Signed in | Own entries, in pages |
| `GET /time-entries?employeeId&from&to&status` | Manager | All entries, in pages |
| `PATCH /time-entries/:id` | Manager | Correct the times, with a note |
| `PATCH /time-entries/:id/approve` | Manager | Approve |
| `GET /reports/summary?from&to&period&employeeId` | Manager | Hours, overtime, late arrivals |
| `GET /reports/export` | Manager | The same report as CSV, with a copy in Storage |
| `GET /reports/exports` | Manager | The latest saved exports |
| `GET /dashboard/summary` | Manager | Key figures, trend and today's board |
| `GET /employees` | Manager | People for filters and planning |

## How it connects

- **Supabase**: sign-in goes through Supabase Auth. Data is read through views and changed through database
  functions that use the server's clock, so nobody can send their own timestamps. See [`/database`](../database).
- **Dashboard** ([`/dashboard`](../dashboard)): calls this API with `VITE_API_URL`. Its origin must be in
  `CORS_ORIGINS`.
- **Mobile app** ([`/mobile`](../mobile)): calls this API with `EXPO_PUBLIC_API_URL`, usually over the local
  Wi-Fi, so keep `HOST=0.0.0.0`. On Windows, `scripts/open-ports.cmd` (run once as administrator) opens ports
  4100, 5174 and 8082 in the firewall.

`src/plugins/auth.ts` verifies the JWT before the input is even looked at, and gives each route a database client
that acts as this user. `src/lib/errors.ts` turns database errors, such as overlapping shifts, into readable
answers.
