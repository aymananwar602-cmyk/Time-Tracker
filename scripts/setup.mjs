/**
 * Gets all three projects ready to run: installs packages and writes the .env files. Safe to
 * repeat. Values that you changed stay, only this computer's network address is kept up to date.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error(`Node.js 22 or newer is needed. This is ${process.version}.`);
  process.exit(1);
}

for (const folder of ['backend', 'dashboard', 'mobile']) {
  const lock = `${root}/${folder}/package-lock.json`;
  const installed = `${root}/${folder}/node_modules/.package-lock.json`;
  if (existsSync(installed) && statSync(installed).mtimeMs >= statSync(lock).mtimeMs) {
    console.log(`${folder}: packages are up to date`);
    continue;
  }
  console.log(`\n${folder}: installing packages`);
  execSync('npm install --no-audit --no-fund', { cwd: `${root}/${folder}`, stdio: 'inherit' });
}

/** The address that a phone on the same Wi-Fi can reach, skipping virtual adapters. */
function lanAddress() {
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|wsl|docker|vmware|vbox|hyper-v|loopback|tailscale|^br-/i.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter((entry) => entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.'))
    .map((entry) => entry.address);
  return candidates.find((ip) => ip.startsWith('192.168.') && !ip.startsWith('192.168.56.')) ?? candidates[0] ?? 'localhost';
}

const readValue = (content, key) => new RegExp(`^${key}=(.*)$`, 'm').exec(content)?.[1] ?? '';
const setValue = (content, key, value) => content.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`);

/** Creates .env from .env.example. In an existing file only addresses on the local network change. */
function writeEnv(folder, values) {
  const target = `${root}/${folder}/.env`;
  const isNew = !existsSync(target);
  let content = readFileSync(isNew ? `${target}.example` : target, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    if (isNew || /^http:\/\/(\d+\.\d+\.\d+\.\d+|localhost):/.test(readValue(content, key))) content = setValue(content, key, value);
  }
  writeFileSync(target, content);
  console.log(`${folder}/.env ${isNew ? 'written' : 'checked'}`);
}

const { url, publishableKey } = JSON.parse(readFileSync(`${root}/database/hosted.json`, 'utf8'));
const lan = lanAddress();

console.log();
writeEnv('backend', {
  SUPABASE_URL: url,
  SUPABASE_PUBLISHABLE_KEY: publishableKey,
  // A network address, so the link in the reset email also opens on a phone.
  PASSWORD_RESET_REDIRECT_URL: `http://${lan}:5174/reset-password`,
});
writeEnv('dashboard', { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey });
writeEnv('mobile', { EXPO_PUBLIC_API_URL: `http://${lan}:4100` });
console.log(`\nReady. Phones reach the API at http://${lan}:4100`);
