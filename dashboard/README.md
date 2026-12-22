# Dashboard: Time Tracker for managers and admins

The web dashboard of the Time Tracker. Managers and admins see who is working right now, check and correct
recorded time, approve it, plan shifts and export reports. Employees who sign in here are sent to the mobile app.

## Technologies

- React 19 and TypeScript, built with Vite 8
- Tailwind CSS 4
- TanStack Query for data from the API, React Router for pages, Sonner for notifications
- Supabase JS client for sign-in and Realtime (live updates)
- Vitest for unit tests, Playwright for end-to-end tests

## Prerequisites

| Software | Version |
| --- | --- |
| Node.js | 22 or newer (tested with 24) |
| npm | 10 or newer |
| The API from [`/backend`](../backend) | running, by default on `http://localhost:4100` |
| A browser | current Chrome, Edge, Firefox or Safari |

## Installation

From the repository root, for all three sub-projects:

```bash
npm run setup        # installs packages and writes the .env files
```

Or for the dashboard alone:

```bash
cd dashboard
npm install
cp .env.example .env # then fill in the values (see below)
```

## Environment variables

Vite builds these into the page, so they must be public values. They are used in `src/lib/api.ts` and
`src/lib/supabase.ts`.

| Variable | Required | What it is |
| --- | --- | --- |
| `VITE_API_URL` | Yes | Address of the API, e.g. `http://localhost:4100` |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL, e.g. `https://your-project-ref.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | The Supabase **publishable** key (`sb_publishable_...`) |

The publishable key is safe in the browser because row level security protects every table. Never put the
Supabase secret or service-role key into this file.

## Run locally

Start the API first (`cd backend && npm run dev`), then:

```bash
npm run dev          # http://localhost:5174, also reachable from other devices on your network
```

Sign in with a manager or admin account, for example `manager@timetracker.test` / `TimeTracker-2026` (see
[Test accounts](../README.md#test-accounts)).

## Build

```bash
npm run build        # type check, then the production build in dist/
npm run preview      # serves dist/ locally to try the build
```

## Tests

```bash
npm run typecheck    # TypeScript
npm test             # unit tests (Vitest): time zones, durations, password rules
npm run e2e          # end-to-end tests (Playwright), see below
```

The end-to-end tests drive a real browser against the running API and Supabase project:

- the dashboard on desktop, tablet and phone sizes (sign-in, live figures and updates, filters, corrections,
  approvals, shift planning, CSV export, password confirmation, no sideways scrolling)
- the employee app from [`/mobile`](../mobile) through Expo for the web

Before the first run:

1. `npx playwright install chromium` (downloads the test browser once)
2. Run [`database/qa-accounts.sql`](../database/qa-accounts.sql) once in the Supabase SQL Editor. The tests sign
   in with these QA accounts and never change the demo accounts.

Playwright starts the API (port 4100), the dashboard (5174) and Expo for the web (8082) if they are not already
running.

## Pages

- **Dashboard**: who is clocked in, hours this week, overtime and late arrivals. The board puts everyone's day on
  one time axis: the outline is the plan, the bar is what happened.
- **Time entries**: filter by employee, dates and status. Correct times with a required note, or approve.
- **Shift planner**: a week at a glance (one day at a time on phones). Plan, change, cancel or restore shifts.
- **Reports**: hours by day, week or month, overtime and late arrivals. Every CSV export is also kept in Storage.
- **Reset password**: opens from the reset email, for employees as well.

## How it connects

- **API** ([`/backend`](../backend)): all figures come from the API through TanStack Query
  (`src/lib/queries.ts`). The dashboard's address (`http://localhost:5174`) must be in the backend's
  `CORS_ORIGINS`.
- **Supabase**: sign-in, and Realtime events when someone clocks in, takes a break or gets a shift. An event only
  triggers a reload from the API. Without Realtime the dashboard refreshes every minute and says so.
- **Password reset**: the reset email links to `/reset-password` here. Add `http://localhost:5174/**` (and your
  network address) under Supabase **Authentication > URL Configuration > Redirect URLs**.

Times are shown and entered in the company's time zone (Africa/Cairo), wherever the manager is
(`src/lib/time.ts`).
