// Argon2id bawaan Node. Format: argon2id$m,t,p$salt$hash
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

interface Cost {
  memory: number;
  passes: number;
  parallelism: number;
}

// Rekomendasi OWASP untuk Argon2id: 19 MiB, 2 iterasi.
const COST: Cost = { memory: 19_456, passes: 2, parallelism: 1 };

function derive(password: string, salt: Buffer, cost: Cost): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      { message: password, nonce: salt, tagLength: 32, ...cost },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  const cost = `${COST.memory},${COST.passes},${COST.parallelism}`;

  return `argon2id$${cost}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, cost, salt, hash] = stored.split('$');
  if (algorithm !== 'argon2id' || !cost || !salt || !hash) return false;

  const [memory, passes, parallelism] = cost.split(',').map(Number);
  const expected = Buffer.from(hash, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), {
    memory: memory!,
    passes: passes!,
    parallelism: parallelism!,
  });

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
