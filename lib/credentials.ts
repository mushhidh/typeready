import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
  const [salt, expected] = stored?.split(':') ?? ['00000000000000000000000000000000', '0'.repeat(128)];
  const key = await derive(password, salt, 64) as Buffer;
  return Boolean(stored) && timingSafeEqual(key, Buffer.from(expected, 'hex'));
}
