import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Person } from './people.ts';
import type { Totals } from './totals.ts';

// On Vercel, everything is kept in Redis: one hash of days and one of journal
// entries per person, keyed by date. Without a database (on your own computer),
// the same shape is kept in data/webapp/, which git ignores.

const REDIS_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

type Hash = `${'days' | 'journals'}:${Person}`;

async function redis<T>(...command: string[]): Promise<T> {
  const response = await fetch(REDIS_URL!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  const { result, error } = await response.json();
  if (!response.ok || error) throw new Error(`Database error: ${error ?? response.status}`);
  return result;
}

function localFile(hash: Hash): string {
  if (process.env.VERCEL) throw new Error('Connect the Redis database to this Vercel project.');
  return join(/* turbopackIgnore: true */ process.cwd(), 'data', 'webapp', `${hash.replace(':', '-')}.json`);
}

async function readLocal(hash: Hash): Promise<Record<string, string>> {
  try {
    return JSON.parse(await readFile(localFile(hash), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

async function read(hash: Hash, dates: string[]): Promise<(string | null)[]> {
  if (dates.length === 0) return [];
  if (REDIS_URL) return redis('HMGET', hash, ...dates);
  const values = await readLocal(hash);
  return dates.map((date) => values[date] ?? null);
}

async function write(hash: Hash, date: string, value: string): Promise<void> {
  if (REDIS_URL) {
    await redis('HSET', hash, date, value);
    return;
  }
  const values = { ...(await readLocal(hash)), [date]: value };
  const file = localFile(hash);
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, JSON.stringify(values, null, 2));
}

/** Every date this person has totals for, oldest first. */
export async function listDates(person: Person): Promise<string[]> {
  const hash: Hash = `days:${person}`;
  const dates = REDIS_URL ? await redis<string[]>('HKEYS', hash) : Object.keys(await readLocal(hash));
  return dates.sort();
}

export async function getDays(person: Person, dates: string[]): Promise<(Totals | null)[]> {
  const values = await read(`days:${person}`, dates);
  return values.map((value) => (value ? JSON.parse(value) : null));
}

export async function getJournal(person: Person, date: string): Promise<string | null> {
  const [entry] = await read(`journals:${person}`, [date]);
  return entry;
}

export async function saveJournal(person: Person, date: string, entry: string): Promise<void> {
  await write(`journals:${person}`, date, entry);
}

export async function saveDay(person: Person, totals: Totals): Promise<void> {
  await write(`days:${person}`, totals.date, JSON.stringify(totals));
}
