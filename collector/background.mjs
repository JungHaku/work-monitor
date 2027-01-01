// Everything that happens by itself. install-mac.sh runs this every 5 minutes:
//
//   1. collect what's new and send the latest totals
//   2. have Claude rewrite today's summary, if enough has changed
//   3. from 10am California time, write the finished entries for past days
//      (only on the computer that has .env.journal)
//   4. have Claude suggest how to spend the time better, every few hours
//   5. tell the webapp's Status page how it went
//
// Each run takes a fraction of a second, plus a few seconds of waiting when Claude writes.

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { writeAdvice } from './advice.mjs';
import { claudeState, writeEntry } from './claude.mjs';
import { isRecording, loadConfig, NotRecordingError, shiftDate } from './daily-totals.mjs';
import { uploadAll } from './details.mjs';
import { readState, updateState } from './state.mjs';
import { sendToWebapp } from './webapp.mjs';

const MINUTE = 60_000;
const SUMMARY_EVERY = 30 * MINUTE;
const SUMMARY_NEEDS = 10 * 60; // new active seconds
const ADVICE_EVERY = 3 * 60 * MINUTE;
const ADVICE_NEEDS = { activeSeconds: 20 * 60, prompts: 10 }; // either one
const CHECK_AGAIN = 60 * MINUTE;
const RETRY_CLAUDE_AFTER = 30 * MINUTE;
const JOURNAL_HOUR = 10;
const JOURNAL_DAYS = 7;
const JOURNAL_CONFIG = join(import.meta.dirname, '..', '.env.journal');

export function isSummaryDue({ date, activeSeconds }, last, now) {
  const isNewDay = last?.date !== date;
  const newSeconds = activeSeconds - (isNewDay ? 0 : last.activeSeconds);
  return newSeconds >= SUMMARY_NEEDS && (isNewDay || now - last.at >= SUMMARY_EVERY);
}

/** today: { date, activeSeconds, prompts } */
export function isAdviceDue(today, last, now) {
  const isNewDay = last?.date !== today.date;
  const isEnough = Object.entries(ADVICE_NEEDS).some(([name, needed]) => today[name] - (isNewDay ? 0 : last[name]) >= needed);
  return isEnough && (!last || now - last.at >= ADVICE_EVERY);
}

/** The days to write finished entries for, or none before 10am California time. */
export function journalDates(now) {
  const [date, hour] = new Date(now)
    .toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' })
    .split(' ')
    .map((part, i) => (i === 0 ? part : Number(part.slice(0, 2))));
  if (hour < JOURNAL_HOUR) return [];
  return Array.from({ length: JOURNAL_DAYS }, (_, i) => shiftDate(date, -i - 1));
}

async function checkRecording() {
  // Right after the computer wakes up, the watchers need a moment to catch up.
  for (const wait of [0, 20_000]) {
    await sleep(wait);
    if (await isRecording()) return true;
  }
  return false;
}

async function writeJournal(dates) {
  const { readDay, saveEntry } = await import('../journal/journal.mjs');
  for (const { date, people } of await Promise.all(dates.map(readDay))) {
    for (const [person, { totals, entry }] of Object.entries(people)) {
      if (!totals?.activeSeconds || entry?.isFinal) continue;
      await saveEntry(person, date, await writeEntry(totals, true));
      console.log(`Wrote the ${date} journal entry for ${person}`);
    }
  }
}

// Claude's part never stops the uploads. Returns what the Status page should say about it.
async function runClaude(today, days, now) {
  const state = await readState();
  const isWorking = state.claude === 'ready' && now - state.claudeCheckedAt < CHECK_AGAIN;
  const claude = isWorking ? 'ready' : await claudeState();
  if (claude !== 'ready') {
    await updateState({ claude });
    return claude;
  }
  if (!isWorking) await updateState({ claude, claudeCheckedAt: now });
  if (now - (state.claudeFailedAt ?? 0) < RETRY_CLAUDE_AFTER) return 'failing';

  try {
    if (today && isSummaryDue(today.totals, state.summary, now)) {
      const { person, totals } = today;
      await sendToWebapp('/api/journal', { person, date: totals.date, entry: await writeEntry(totals) });
      await updateState({ summary: { date: totals.date, activeSeconds: totals.activeSeconds, at: now } });
    }
    const dates = existsSync(JOURNAL_CONFIG) ? journalDates(now) : [];
    if (dates.length > 0 && now - (state.journalCheckedAt ?? 0) >= CHECK_AGAIN) {
      await writeJournal(dates);
      await updateState({ journalCheckedAt: now });
    }
    if (today) {
      const { date, activeSeconds } = today.totals;
      const latest = { date, activeSeconds, prompts: days.at(-1).claude.prompts.length };
      if (isAdviceDue(latest, state.advice, now)) {
        const advice = await writeAdvice(days);
        if (advice) await sendToWebapp('/api/advice', { date, ...advice });
        await updateState({ advice: { ...latest, at: now } });
      }
    }
    if (state.claudeFailedAt) await updateState({ claudeFailedAt: undefined });
    return 'ready';
  } catch (error) {
    console.error(error.message);
    await updateState({ claudeFailedAt: now });
    return 'failing';
  }
}

function startsAtLogin() {
  if (process.platform !== 'darwin') return null;
  return existsSync(join(homedir(), 'Library', 'LaunchAgents', 'work-monitor.activitywatch.plist'));
}

async function main() {
  loadConfig();
  const now = Date.now();
  let today = null;
  let days = [];
  let recording = false;
  try {
    ({ today, days } = await uploadAll());
    recording = await checkRecording();
  } catch (error) {
    if (!(error instanceof NotRecordingError)) throw error;
  }
  const claude = await runClaude(today, days, now);
  await sendToWebapp('/api/status', { recording, startsAtLogin: startsAtLogin(), claude });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
