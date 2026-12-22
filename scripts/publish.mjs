/**
 * Commits everything that .gitignore allows and pushes it to GitHub. Safe to repeat.
 *   node scripts/publish.mjs ["commit message"]
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const REMOTE = 'https://github.com/aymananwar602-cmyk/Time-Tracker.git';

const git = (...args) => spawnSync('git', args, { cwd: root, stdio: 'inherit' }).status;
const quiet = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
function step(text, status) {
  if (status !== 0) {
    console.error(`\nSTOPPED: ${text} failed. See the message above.`);
    process.exit(1);
  }
}

if (!existsSync(`${root}/.git`)) step('git init', git('init', '-b', 'main'));
const first = quiet('rev-parse', 'HEAD').status !== 0;

step('git add', git('add', '-A'));
if (quiet('diff', '--cached', '--quiet').status !== 0) {
  const message = process.argv[2] ?? (first ? 'Time Tracker: mobile app, API, dashboard and database' : 'Update the project');
  step('git commit', git('commit', '-m', message));
} else {
  console.log('Nothing new to commit.');
}

if (quiet('remote', 'get-url', 'origin').status !== 0) step('git remote add', git('remote', 'add', 'origin', REMOTE));
step('git push', git('push', '-u', 'origin', 'main'));
console.log(`\nPublished: ${REMOTE.replace(/\.git$/, '')}`);
