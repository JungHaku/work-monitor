// The private details of each day: prompts sent to Claude Code and videos watched.
// They're kept in data/details/ on this computer. Only counts are uploaded.

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyDay, readClaudeLogs } from './claude-log.mjs';
import {
  CATCH_UP_DAYS,
  currentDate,
  DATA_DIR,
  dayRange,
  readStartOfDay,
  readVideos,
  shiftDate,
  trackedSince,
  uploadRecent,
} from './daily-totals.mjs';

const DETAILS = join(DATA_DIR, 'details');
const LOG_FILE = join(DATA_DIR, 'claude-log.json');
const KEEP_DAYS = 30;

const readJson = async (file, fallback) => JSON.parse(await readFile(file, 'utf8').catch(() => JSON.stringify(fallback)));
const writePrivate = (file, text) => writeFile(file, text, { mode: 0o600 });

/** The last 8 days with details, oldest first: { date, start, end, trackedFrom, claude, videos, titles }. */
export async function collectDetails() {
  const [startOfDay, trackedFrom] = await Promise.all([readStartOfDay(), trackedSince()]);
  const today = currentDate(new Date(), startOfDay);
  const days = await Promise.all(
    Array.from({ length: CATCH_UP_DAYS + 1 }, async (_, i) => {
      const date = shiftDate(today, i - CATCH_UP_DAYS);
      const { start, end } = dayRange(date, startOfDay);
      const saved = await readJson(join(DETAILS, `${date}.json`), { claude: emptyDay(), videos: [] });
      return { ...saved, date, start: start.getTime(), end: end.getTime() };
    }),
  );
  // Yesterday is read again too, for what happened after the last run of that day.
  for (const day of days.slice(-2)) {
    if (day.videosReadAt >= day.end) continue;
    day.videos = await readVideos({ start: new Date(day.start), end: new Date(day.end) });
    day.videosReadAt = Date.now();
  }
  const log = await readJson(LOG_FILE, { files: {}, titles: {} });
  await readClaudeLogs(days, log);

  await mkdir(DETAILS, { recursive: true, mode: 0o700 });
  for (const { date, start, end, ...details } of days) {
    await writePrivate(join(DETAILS, `${date}.json`), JSON.stringify(details));
  }
  await writePrivate(LOG_FILE, JSON.stringify(log));
  const oldest = shiftDate(today, -KEEP_DAYS);
  for (const name of await readdir(DETAILS)) {
    if (/^\d{4}-\d{2}-\d{2}\.json$/.test(name) && name < oldest) await rm(join(DETAILS, name));
  }
  return days.map((day) => ({ ...day, trackedFrom, titles: log.titles }));
}

/** Which minutes of the day someone was active, like a day's Claude minutes. */
function activeMinutes({ dayStart, stretches }, length) {
  const minutes = Array(length).fill(false);
  const into = (clock) => {
    const [from, to] = [dayStart, clock].map((text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3)));
    return (to - from + 1440) % 1440;
  };
  for (const { start, end } of stretches) minutes.fill(true, into(start), (into(end) || into(start)) + 1);
  return minutes;
}

/** What the webapp gets to know about a day's details: numbers only. */
export function countsFor({ start, trackedFrom, claude, videos }, timeline) {
  const isActive = activeMinutes(timeline, claude.minutes.length);
  const worked = [...claude.minutes].map((minute) => minute === '1');
  const tools = Object.values(claude.tools);
  // Before tracking started, nobody knows if they were at the computer.
  const firstTracked = Math.ceil((trackedFrom - start) / 60_000);
  const counts = {};
  if (worked.includes(true)) {
    counts.claude = {
      prompts: claude.prompts.length,
      sessions: new Set(claude.prompts.map(({ session }) => session)).size,
      agents: tools.filter((name) => name.startsWith('agent:')).length,
      seconds: worked.filter(Boolean).length * 60,
      awaySeconds: worked.filter((isWorking, i) => isWorking && !isActive[i] && i >= firstTracked).length * 60,
    };
  }
  if (videos.length > 0) {
    counts.youtube = { videos: videos.length, seconds: videos.reduce((sum, { seconds }) => sum + seconds, 0) };
  }
  return counts;
}

/** Collects the latest details and sends the totals with their counts. */
export async function uploadAll() {
  const days = await collectDetails();
  const sent = await uploadRecent((totals) => {
    const details = days.find(({ date }) => date === totals.date);
    return details ? { ...totals, ...countsFor(details, totals.timeline) } : totals;
  });
  return { ...sent, days };
}
