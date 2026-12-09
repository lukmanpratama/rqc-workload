// Membuat file .env lokal dari .env.example. File yang sudah ada tidak diubah.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const targets = ['.env', 'apps/api/.env', 'apps/web/.env'].map((file) => join(root, file));

function readExistingDbPassword() {
  for (const file of targets) {
    if (!existsSync(file)) continue;
    const content = readFileSync(file, 'utf8');
    const direct = content.match(/^DB_PASSWORD=(.+)$/m)?.[1];
    if (direct) return direct.trim();
    const fromUrl = content.match(/^DATABASE_URL=postgresql:\/\/[^:]+:([^@]+)@/m)?.[1];
    if (fromUrl) return fromUrl;
  }
  return null;
}

const dbPassword = readExistingDbPassword() ?? randomBytes(24).toString('hex');
const sessionSecret = randomBytes(48).toString('base64url');

for (const target of targets) {
  const name = relative(root, target);
  if (existsSync(target)) {
    console.log(`lewati  ${name} (sudah ada)`);
    continue;
  }
  const content = readFileSync(`${target}.example`, 'utf8')
    .replaceAll('CHANGE_ME', dbPassword)
    .replace(/^SESSION_SECRET=GENERATE_A_RANDOM_SECRET$/m, `SESSION_SECRET=${sessionSecret}`);
  writeFileSync(target, content, { flag: 'wx' });
  console.log(`dibuat  ${name}`);
}
