// Has Claude summarize today so far and saves it as today's journal entry.
// The background job does this by itself. This is for doing it right away.
//
//   node collector/summarize.mjs          write it, then open your page
//   node collector/summarize.mjs <link>   the same for the webapp's button, which refreshes itself

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { CLAUDE_HELP, claudeState, writeEntry } from './claude.mjs';
import { loadConfig } from './daily-totals.mjs';
import { uploadAll } from './details.mjs';
import { updateState } from './state.mjs';
import { sendToWebapp } from './webapp.mjs';

async function main() {
  loadConfig();
  const link = process.argv[2] && new URL(process.argv[2]);
  const { today } = await uploadAll();
  if (!today) throw new Error('Nothing is recorded for today yet.');

  const { person, totals } = today;
  if (link && link.searchParams.get('person') !== person) {
    throw new Error(`This computer belongs to ${person}. Use the button on the ${person} logs page.`);
  }
  const claude = await claudeState();
  if (claude !== 'ready') throw new Error(CLAUDE_HELP[claude]);

  const entry = await writeEntry(totals);
  await sendToWebapp('/api/journal', { person, date: totals.date, entry });
  await updateState({ summary: { date: totals.date, activeSeconds: totals.activeSeconds, at: Date.now() } });

  console.log(entry);
  if (!link && process.platform === 'darwin') {
    await promisify(execFile)('open', [new URL(`/${person}`, process.env.WORK_MONITOR_URL).href]);
  }
}

main().catch((error) => {
  console.error(error.message === 'fetch failed' ? "Can't reach the webapp. Check your internet connection." : error.message);
  process.exitCode = 1;
});
