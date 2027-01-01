// What the background job remembers between runs, in data/state.json.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA_DIR } from './daily-totals.mjs';

const FILE = join(DATA_DIR, 'state.json');

export async function readState() {
  return JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'));
}

export async function updateState(changes) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(FILE, JSON.stringify({ ...(await readState()), ...changes }, null, 2));
}
