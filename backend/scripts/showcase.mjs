/**
 * Backend showcase: real requests against the running API, one step per Enter key.
 *
 *   cd backend
 *   node scripts/showcase.mjs mariam@timetracker.test
 *
 * SHOWCASE_AUTO=1 runs all steps without waiting, for a check before recording.
 * The password is asked for without being shown, or read from SHOWCASE_PASSWORD. Tokens and keys are
 * never printed. The script only uses the employee's own clock: it creates two short time entries for
 * that employee and deletes nothing.
 */
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

if (existsSync('.env')) process.loadEnvFile('.env');

const API = (process.env.SHOWCASE_API ?? 'http://localhost:4100').replace(/\/$/, '');
const email = process.argv[2];
if (!email) {
  console.error('Usage: node scripts/showcase.mjs <employee email>');
  process.exit(1);
}

const dim = (text) => `\x1b[2m${text}\x1b[0m`;
const bold = (text) => `\x1b[1m${text}\x1b[0m`;
const tone = (status) => (status < 300 ? '\x1b[32m' : status < 500 ? '\x1b[33m' : '\x1b[31m');

/**
 * Reads a password and shows one * per character. Typed and pasted text both work: a paste arrives as one
 * chunk, so the input is read character by character and stops at the first line break. Control keys (such as
 * Ctrl+V, which Windows PowerShell does not turn into a paste here) are ignored. Paste with a right-click.
 */
async function secret(prompt) {
  if (process.env.SHOWCASE_PASSWORD) return process.env.SHOWCASE_PASSWORD.trim();
  if (!process.stdin.isTTY) {
    // Piped input, e.g. `echo pass | node ...`: read the first line.
    const reader = createInterface({ input: process.stdin });
    const [line = ''] = await reader[Symbol.asyncIterator]().next().then(({ value }) => [value]);
    reader.close();
    return line.trim();
  }
  process.stdout.write(prompt);
  return new Promise((resolve) => {
    let value = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const finish = () => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off('data', onData);
      process.stdout.write('\n');
      resolve(value.trim());
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          process.stdin.setRawMode(false);
          process.exit(130);
        }
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u007f' || char === '\b') {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (char >= ' ') {
          value += char;
          process.stdout.write('*');
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

let prompt = null;

/** Waits for Enter. With SHOWCASE_AUTO=1 the steps run straight through, for a quick check. */
async function next(title) {
  if (process.env.SHOWCASE_AUTO) return console.log(`\n${bold(title)}`);
  prompt ??= createInterface({ input: process.stdin, output: process.stdout });
  await prompt.question(dim(`\n[Enter] ${title}`));
  console.log(`\n${bold(title)}`);
}

/** Keeps the fields worth reading on screen. */
function summary(body) {
  if (!body || typeof body !== 'object') return body;
  if ('session' in body) return { session: body.session ? { accessToken: '[hidden]', expiresAt: body.session.expiresAt } : null };
  if ('clockIn' in body) {
    const { id, location, clockIn, clockOut, status, breakMinutes, workedMinutes, breaks } = body;
    return { id: `${id.slice(0, 8)}…`, location, clockIn, clockOut, status, breakMinutes, workedMinutes, breaks: breaks.length };
  }
  if ('startAt' in body) return { id: `${body.id.slice(0, 8)}…`, startAt: body.startAt, endAt: body.endAt };
  return body;
}

let token = null;

async function call(method, path, { auth = true, body, quiet = false } = {}) {
  const response = await fetch(API + path, {
    method,
    headers: {
      ...(auth && token && { authorization: `Bearer ${token}` }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!quiet) {
    console.log(`${dim('→')} ${method} ${path}${auth && token ? dim('   Authorization: Bearer [hidden]') : ''}`);
    console.log(`${tone(response.status)}← ${response.status}\x1b[0m ${JSON.stringify(summary(data))}`);
  }
  return { status: response.status, data };
}

// Sign-in happens before the recording's first step, and prints nothing secret.
const password = await secret(`Password for ${email}: `);
const login = await call('POST', '/auth/login', { auth: false, body: { email, password }, quiet: true });
if (login.status !== 200) {
  console.error(`Sign-in failed (${login.status}): ${login.data?.message}`);
  process.exit(1);
}
token = login.data.session.accessToken;
const { id: userId } = (await call('GET', '/auth/me', { quiet: true })).data;
console.log(dim(`Signed in as ${email}. API: ${API}`));

const current = await call('GET', '/time-entries/current', { quiet: true });
if (current.data?.openEntry) {
  console.error('This employee is clocked in already. Clock out in the app, then start again.');
  process.exit(1);
}

// A. Authentication and role-based access -------------------------------------------------------
await next('A. Authentication and role-based access');
await call('GET', '/auth/me');
await call('GET', '/time-entries');
await call('GET', '/auth/me', { auth: false });

await next('A. Going around the API, straight to the database with the same token');
const direct = await fetch(`${process.env.SUPABASE_URL}/rest/v1/time_entries`, {
  method: 'POST',
  headers: {
    apikey: process.env.SUPABASE_PUBLISHABLE_KEY,
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({ user_id: userId, clock_in: '2026-01-01T08:00:00Z' }),
});
const refused = await direct.json().catch(() => null);
console.log(`${dim('→')} POST <supabase>/rest/v1/time_entries   ${dim('{ clock_in: "2026-01-01T08:00:00Z" }')}`);
console.log(`${tone(direct.status)}← ${direct.status}\x1b[0m ${JSON.stringify({ code: refused?.code, message: refused?.message })}`);

// B. The attendance lifecycle ---------------------------------------------------------------------
await next('B. Clock in');
const entry = await call('POST', '/time-entries/clock-in', { body: {} });

await next('B. Start a break, and try to start a second one');
const pause = await call('POST', `/time-entries/${entry.data.id}/breaks`, { body: {} });
await call('POST', `/time-entries/${entry.data.id}/breaks`, { body: {} });

await next('B. End the break');
await call('PATCH', `/breaks/${pause.data.id}/end`, { body: {} });

await next('B. Clock out, and try again');
await call('POST', '/time-entries/clock-out', { body: {} });
await call('POST', '/time-entries/clock-out', { body: {} });

// C. Data integrity under concurrency -------------------------------------------------------------
await next('C. Five clock-ins at the same moment');
const results = await Promise.all(
  Array.from({ length: 5 }, () => call('POST', '/time-entries/clock-in', { body: {}, quiet: true })),
);
for (const [index, { status, data }] of results.entries()) {
  console.log(`${dim(`request ${index + 1}`)} ${tone(status)}← ${status}\x1b[0m ${status < 300 ? `created entry ${data.id.slice(0, 8)}…` : data.message}`);
}

await next('C. How many entries are open now?');
const after = await call('GET', '/time-entries/current', { quiet: true });
const open = after.data.todayEntries.filter((item) => !item.clockOut).length;
console.log(`${dim('→')} GET /time-entries/current`);
console.log(`${tone(200)}← 200\x1b[0m open entries: ${open}, open entry: ${after.data.openEntry?.id.slice(0, 8)}…`);

await next('C. Clock out to finish');
await call('POST', '/time-entries/clock-out', { body: {} });
console.log(dim('\nDone.'));
prompt?.close();
