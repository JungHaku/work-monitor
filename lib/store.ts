import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Advice } from './advice.ts';
import { PEOPLE, type Person } from './people.ts';
import type { Health } from './status.ts';
import type { Totals } from './totals.ts';

// On Vercel, everything is kept in Redis: one hash of days, one of journal
// entries and one of advice per person, keyed by date, plus one of each computer's status. Without a database (on your own computer),
// the same shape is kept in data/webapp/, which git ignores.

const REDIS_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

export type Entry = {
  text: string;
  at: number; // when it was saved
  isFinal: boolean; // written after the day ended
};

type Hash = `${'days' | 'entries' | 'advice'}:${Person}` | 'status';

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

async function read(hash: Hash, keys: readonly string[]): Promise<(string | null)[]> {
  if (keys.length === 0) return [];
  if (REDIS_URL) return redis('HMGET', hash, ...keys);
  const values = await readLocal(hash);
  return keys.map((key) => values[key] ?? null);
}

async function write(hash: Hash, key: string, value: string): Promise<void> {
  if (REDIS_URL) {
    await redis('HSET', hash, key, value);
    return;
  }
  const values = { ...(await readLocal(hash)), [key]: value };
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

export async function getEntry(person: Person, date: string): Promise<Entry | null> {
  const [value] = await read(`entries:${person}`, [date]);
  return value ? JSON.parse(value) : null;
}

export async function saveEntry(person: Person, date: string, entry: Entry): Promise<void> {
  await write(`entries:${person}`, date, JSON.stringify(entry));
}

export async function getAdvice(person: Person, date: string): Promise<Advice | null> {
  const [value] = await read(`advice:${person}`, [date]);
  return value ? JSON.parse(value) : null;
}

export async function saveAdvice(person: Person, advice: Advice): Promise<void> {
  await write(`advice:${person}`, advice.date, JSON.stringify(advice));
}

export async function getHealth(): Promise<Record<Person, Health | null>> {
  const values = await read('status', PEOPLE);
  const pairs = PEOPLE.map((person, i) => [person, values[i] ? JSON.parse(values[i]) : null]);
  return Object.fromEntries(pairs);
}

export async function saveHealth(person: Person, health: Health): Promise<void> {
  await write('status', person, JSON.stringify(health));
}

export async function saveDay(person: Person, totals: Totals): Promise<void> {
  await write(`days:${person}`, totals.date, JSON.stringify(totals));
}
