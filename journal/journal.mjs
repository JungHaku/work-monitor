// Reads a day's totals and saves its finished journal entries on the webapp.
// The background job does this by itself. To do it by hand:
//
//   node journal/journal.mjs read <date>
//   node journal/journal.mjs save <person> <date> < entry.txt
//
// Needs .env.journal with WORK_MONITOR_URL and JOURNAL_KEY.

import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';

process.loadEnvFile(join(import.meta.dirname, '..', '.env.journal'));
const { WORK_MONITOR_URL, JOURNAL_KEY } = process.env;

async function request(path, options = {}) {
  const response = await fetch(new URL(path, WORK_MONITOR_URL), {
    ...options,
    headers: { Authorization: `Bearer ${JOURNAL_KEY}`, 'Content-Type': 'application/json' },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `The webapp returned an error (${response.status}).`);
  return body;
}

export const readDay = (date) => request(`/api/journal?date=${encodeURIComponent(date)}`);

export const saveEntry = (person, date, entry) =>
  request('/api/journal', { method: 'PUT', body: JSON.stringify({ person, date, entry }) });

async function main([command, ...args]) {
  if (command === 'read' && args.length === 1) {
    console.log(JSON.stringify(await readDay(args[0]), null, 2));
  } else if (command === 'save' && args.length === 2) {
    const { saved } = await saveEntry(...args, await text(process.stdin));
    console.log(`Saved ${saved}`);
  } else {
    throw new Error('Use: read <date>, or save <person> <date> < entry.txt');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
