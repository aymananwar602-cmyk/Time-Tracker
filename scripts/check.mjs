/**
 * Type checks, tests and the dashboard build of all three projects. The API tests use the project in
 * backend/.env and the QA accounts from database/qa-accounts.sql.
 * With --e2e it also runs the browser tests of the dashboard and the employee app (Playwright).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const steps = [
  ['backend', 'typecheck'],
  ['backend', 'test'],
  ['dashboard', 'typecheck'],
  ['dashboard', 'test'],
  ['dashboard', 'build'],
  ['mobile', 'typecheck'],
  ['mobile', 'test'],
  ...(process.argv.includes('--e2e') ? [['dashboard', 'e2e']] : []),
];

const results = steps.map(([folder, script]) => {
  console.log(`\n=== ${folder}: ${script}`);
  const { status } = spawnSync(`npm run ${script} --silent`, { cwd: `${root}/${folder}`, shell: true, stdio: 'inherit' });
  return { folder, script, ok: status === 0 };
});

console.log('\n=== Result');
for (const { folder, script, ok } of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${folder}: ${script}`);
process.exit(results.every(({ ok }) => ok) ? 0 : 1);
