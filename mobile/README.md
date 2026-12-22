# Mobile: Time Tracker app for employees

The employee app. Employees register, sign in, clock in and out, take breaks, see their planned shifts and their
history with overtime, approvals and the manager's notes. It runs in Expo Go on a phone, and in the browser for
a quick preview.

## Technologies

- Expo SDK 58, React Native 0.88, React 19 and TypeScript
- Expo Router (file-based navigation in `src/app`)
- TanStack Query for data from the API
- React Native Reanimated for animations, React Native SVG for the clock dial
- Expo SecureStore (session), Expo Notifications (reminders), Expo Image Picker (profile photo)
- Vitest for unit tests

## Prerequisites

| Software | Version |
| --- | --- |
| Node.js | 22 or newer (tested with 24) |
| npm | 10 or newer |
| Expo Go on your phone | the version for **SDK 58**, from the App Store or Google Play |
| The API from [`/backend`](../backend) | running, reachable from the phone |

The phone and the computer must be on the **same Wi-Fi**.

## Installation

From the repository root, for all three sub-projects:

```bash
npm run setup        # installs packages and writes mobile/.env with your computer's network address
```

Or for the app alone:

```bash
cd mobile
npm install
cp .env.example .env # then enter your computer's network address (see below)
```

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Yes | Address of the API as the phone sees it, e.g. `http://192.168.1.20:4100` |

Used in `src/lib/request.ts`. The app stops with a clear message if it is missing. Do not use `localhost`: on a
phone that means the phone itself. Use your computer's Wi-Fi address (`ipconfig` on Windows,
`ipconfig getifaddr en0` on macOS). `npm run setup` fills it in, so run it again after changing networks, then
restart Expo.

The app has no Supabase keys. It talks only to the API.

## Run locally

Start the API first (`cd backend && npm run dev`), then:

```bash
npm start            # Expo on port 8082. Scan the QR code with Expo Go (iOS: with the Camera app)
npm run web          # preview in the browser at http://localhost:8082
npm run android      # opens an Android emulator, if one is installed
npm run ios          # opens the iOS simulator (macOS with Xcode only)
```

Sign in with `employee@timetracker.test` / `TimeTracker-2026` (see [Test accounts](../README.md#test-accounts)),
or create an account.

**If the app cannot reach the API:** open `http://<your computer's address>:4100/health` in the phone's browser.
If it does not load, the firewall is blocking it. On Windows, run `scripts/open-ports.cmd` once (it asks for
administrator rights), and make sure the Wi-Fi is set to *Private* in Windows settings.

## Tests

```bash
npm run typecheck    # TypeScript
npm test             # unit tests (Vitest): break rules, working time, formats, registration validation
```

The full employee flow (register with password confirmation, sign in, clock in, break, clock out, history,
sign out) is tested end to end in the browser by `npm run e2e` in [`/dashboard`](../dashboard).

## Build

During development the app runs in Expo Go and needs no build. For store builds, use Expo's EAS Build
(`npx eas build`), which needs your own Expo account. That is not set up in this repository.

## Screens

- **Clock**: the dial is a 12-hour clock face. The wide track is the planned shift, the bright line is the time
  worked, gaps are breaks and amber is overtime. The button in the middle clocks in and out.
- **Shifts**: the next four weeks, with date, times and location.
- **History**: hours by day or week, with overtime, status and the manager's note.
- **Profile**: photo, reminders, theme and sign-out.
- **Sign in, Create an account, Forgot password**: registration asks for the password twice and checks the rules
  while typing. The confirmation is never sent.

## How it connects

- **API** ([`/backend`](../backend)): every request goes to `EXPO_PUBLIC_API_URL`. The clock always uses the
  server's time, so a wrong clock on the phone changes nothing.
- **Session**: the JWT and refresh token are kept in Expo SecureStore (iOS Keychain, Android Keystore). The app
  renews the session a minute before it expires, so one sign-in lasts a working day.
- **Supabase**: only through the API. The break rules in `src/lib/clock.ts` warn in advance; the database applies
  the same rules on clock-out.
- Reminders (15 minutes before a shift, and when a break is due) are planned on the phone and need no push server.
