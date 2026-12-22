# Time Tracker

A mobile time clock, a REST API and an admin dashboard that work as one system. Employees clock in and take
breaks on their phone. Managers see it live, correct or approve it, plan shifts and export reports.

| Folder | What it is | Built with |
| --- | --- | --- |
| [`/mobile`](mobile) | App for employees | Expo SDK 58, React Native, Expo Router, TypeScript |
| [`/backend`](backend) | REST API | Node.js, Fastify 5, Zod, TypeScript |
| [`/dashboard`](dashboard) | Dashboard for managers and admins | React, Vite, Tailwind CSS 4, TypeScript |
| [`/database`](database) | Migrations, access rules and demo data | Supabase (PostgreSQL, Auth, Storage, Realtime) |

## Live

- Dashboard: https://time-tracker-dashboard-two.vercel.app
- API docs: https://time-tracker-api-seven.vercel.app/docs
- Android app (APK, EAS Build): https://expo.dev/accounts/ayman26/projects/time-tracker/builds/7cf68937-265a-4f65-9c10-7aee83e68aff
- Database: hosted Supabase project (Postgres, Auth, Storage, Realtime)

Sign in with any account from [Test accounts](#test-accounts).

## Videos

- [Walkthrough](https://drive.google.com/drive/folders/17bH7uou245pyN45CIXAG3A6r8xmXV2P8?usp=drive_link):
  clock in, break and clock out in the app, then correcting, approving and the weekly report in the dashboard.
- [Strength showcase, backend](https://drive.google.com/drive/folders/1DOPaOd7I7ol5Qw8eRt0pmyTpRvaLde38?usp=drive_link):
  role checks, the attendance lifecycle and five simultaneous clock-ins, as real requests against the API.

## Run it

You need Node.js 22 or newer, and Expo Go on your phone.

**In VS Code:** open this folder, then **Terminal > Run Build Task** (Ctrl+Shift+B). It installs everything,
writes the `.env` files and starts the API, the dashboard and Expo, each in its own terminal.

**By hand:**

```bash
npm run setup                      # packages and .env files for all three projects

cd backend   && npm run dev        # http://localhost:4100, API docs at /docs
cd dashboard && npm run dev        # http://localhost:5174
cd mobile    && npm start          # scan the QR code with Expo Go
```

The phone and the computer must be on the same Wi-Fi. If the app cannot reach the API, Windows Firewall is
the usual reason: run `scripts/open-ports.cmd` once. `npm run setup` writes your computer's current network
address to `mobile/.env`, so run it again after changing networks and restart Expo.

The setup connects to the hosted demo project in `database/hosted.json`. To use your own Supabase project,
follow [`/database`](database).

## Test accounts

For development and demos only. The password for all of them is `TimeTracker-2026`. They belong to the hosted demo
project in `database/hosted.json` (created by [`database/seed.sql`](database/seed.sql)) and hold no real data.

| Role | Name | Email | Password | Sign in to |
| --- | --- | --- | --- | --- |
| Employee | Omar Hassan | `employee@timetracker.test` | `TimeTracker-2026` | Mobile app |
| Manager | Karim Nassar | `manager@timetracker.test` | `TimeTracker-2026` | Dashboard |
| Admin | Laila Mansour | `admin@timetracker.test` | `TimeTracker-2026` | Dashboard |

**How to sign in**

- **Employee, mobile app:** start the API and Expo (see [Run it](#run-it)), open the app in Expo Go (or
  `npm run web` in `/mobile`), enter the email and password on the sign-in screen and tap **Sign in**.
- **Manager or admin, dashboard:** start the API and the dashboard, open `http://localhost:5174`, enter the email
  and password and choose **Sign in**. Employee accounts are turned away from the dashboard on purpose.
- **API directly:** `POST http://localhost:4100/auth/login` with `{"email": "...", "password": "..."}` returns a JWT
  for the `Authorization: Bearer` header (try it at `http://localhost:4100/docs`).

More employees with their own history: `salma@`, `youssef@`, `mariam@`, `hassan@` and `nour@timetracker.test`, same
password. If you use your own Supabase project, run `database/seed.sql` there first, or these accounts do not
exist.

The automated tests use separate QA accounts (`…@qa.timetracker.test`) from
[`database/qa-accounts.sql`](database/qa-accounts.sql), so they never change the demo accounts.

## Try the main flow

1. Sign in to the app as the employee and clock in.
2. Keep the dashboard open next to it: the employee's bar turns mint within a second.
3. Start a break, end it, then clock out.
4. In the dashboard, open **Time entries** and correct the new entry with a note, or approve it.
5. Pull down on **History** in the app to see the new status and the note.
6. Open **Reports**, choose **This week** and export the CSV.

## Decisions worth knowing

**Nobody can send a timestamp.** Employees and managers have no write access to `time_entries` or `breaks`,
not even past the API. The six database functions in
[`time_clock.sql`](database/migrations/20261221090200_time_clock.sql) are the only way in, and clocking uses
the server's `now()`.

**The API has no master key.** Every query runs with the signed-in person's own JWT, so row level security
always applies behind the API's role checks. The Supabase secret key is not used anywhere in this repository.

**Hours are calculated, never stored.** One database view works out breaks, overtime and late arrivals. The
app, the dashboard, the reports and the CSV all read from it, so a correction is right everywhere at once.

**Nobody approves their own time.** A manager's own entries are corrected and approved by another manager or
an admin. A shift with recorded time cannot be cancelled or moved to another employee.

**A working day needs one sign-in.** The app swaps its token for a new one a minute before it expires, and
keeps the refresh token in the phone's secure store.

**Break rules are fair at the edge.** 30 minutes are required after 6 hours, 45 after 9. If a break is
missing, only time beyond the limit is taken off: 6 h 10 min without a break counts as 6 h, not 5 h 40 min.

**Definitions.** Overtime is time beyond the day's planned shift, or beyond a fifth of the weekly hours on a
day without one. Late means more than 5 minutes after the planned start. Weeks run Sunday to Saturday, and
all times are shown in Cairo time.

## Bonus points

- Live "who is working today" board through Supabase Realtime
- Reminders 15 minutes before a shift and when a break is due (Expo Notifications, planned on the phone)
- Dark and light theme in the app and the dashboard

## Checks

`npm run check` runs the type checks, all tests and the dashboard build. `npm run check -- --e2e` also runs
the browser tests (Playwright): the dashboard on desktop, tablet and phone sizes, and the employee app through
Expo for the web. Run `npx playwright install chromium` in `/dashboard` once before.

The API and browser tests work against the project in `backend/.env`, with separate QA accounts
(`qa-employee@`, `qa-employee2@`, `qa-manager@` and `qa-admin@qa.timetracker.test`, same password). Create them
once with [`database/qa-accounts.sql`](database/qa-accounts.sql). The tests never change the demo accounts:
their own entries move to a random day in the past and are approved, and their test shifts are cancelled.

They cover registration and password rules, sign-in and token refresh, clocking and breaks (also many
taps at once), break deductions, overtime and late arrivals, corrections and approvals, shift planning,
the permissions of all three roles and attempts to get around them, reports, the CSV, the KPIs against the
database, live updates, and that no page scrolls sideways.
