// Reads a day's totals and saves its journal entries on the webapp.
//
//   node journal/journal.mjs read [date]                         the day before, unless you add a date
//   node journal/journal.mjs save <person> <date> < entry.txt
//
// Needs .env.journal with WORK_MONITOR_URL and JOURNAL_KEY.

import { join } from 'node:path';
import { text } from 'node:stream/consumers';

process.loadEnvFile(join(import.meta.dirname, '..', '.env.journal'));
const { WORK_MONITOR_URL, JOURNAL_KEY } = process.env;

function yesterdayInCalifornia() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

async function request(path, options = {}) {
  const response = await fetch(new URL(path, WORK_MONITOR_URL), {
    ...options,
    headers: { Authorization: `Bearer ${JOURNAL_KEY}`, 'Content-Type': 'application/json' },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `The webapp returned an error (${response.status}).`);
  return body;
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'read') {
    const date = args[0] ?? yesterdayInCalifornia();
    console.log(JSON.stringify(await request(`/api/journal?date=${encodeURIComponent(date)}`), null, 2));
  } else if (command === 'save' && args.length === 2) {
    const [person, date] = args;
    const entry = await text(process.stdin);
    const { saved } = await request('/api/journal', { method: 'PUT', body: JSON.stringify({ person, date, entry }) });
    console.log(`Saved ${saved}`);
  } else {
    throw new Error('Use: read [date], or save <person> <date> < entry.txt');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
