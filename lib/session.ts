import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PEOPLE, type Person } from './people.ts';

export const SESSION_COOKIE = 'session';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

function secret(name: string, minLength: number): string {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(`${name} must be set to at least ${minLength} characters.`);
  }
  return value;
}

function isSame(a: string, b: string): boolean {
  const hash = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}

// The password is part of the signature, so changing it signs everyone out.
function sign(expires: string): string {
  return createHmac('sha256', secret('SESSION_SECRET', 32))
    .update(`${expires}:${secret('SITE_PASSWORD', 16)}`)
    .digest('hex');
}

export function isPassword(guess: string): boolean {
  return isSame(guess, secret('SITE_PASSWORD', 16));
}

export function createSession(now = Date.now()): string {
  const expires = String(now + SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires)}`;
}

export function isSession(value: string | undefined, now = Date.now()): boolean {
  const [expires, signature] = (value ?? '').split('.');
  return Boolean(signature) && Number(expires) > now && isSame(signature, sign(expires));
}

/** Lets the journal writer read both people's totals and save entries, nothing else. */
export function isJournalKey(key: string): boolean {
  return process.env.JOURNAL_KEY !== undefined && isSame(key, secret('JOURNAL_KEY', 32));
}

export function bearerKey(request: Request): string {
  return request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
}

/** Each person has their own upload key, so nobody can write to the other's page. */
export function personForKey(key: string): Person | null {
  return (
    PEOPLE.find((person) => {
      const name = `UPLOAD_KEY_${person.toUpperCase()}`;
      return process.env[name] !== undefined && isSame(key, secret(name, 32));
    }) ?? null
  );
}
