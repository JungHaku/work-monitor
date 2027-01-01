// Turns this computer's ActivityWatch log into one day's totals per app and site.
//
//   node collector/daily-totals.mjs              today
//   node collector/daily-totals.mjs 2026-12-31   a past day
//
// Saves data/<date>.json, which git ignores. This doesn't upload anything; background.mjs does.
// ActivityWatch returns window titles and full web addresses with every event.
// Only app names, site names, seconds and the clock times of active stretches
// may leave summarize().

import { existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sendToWebapp } from './webapp.mjs';

const API = `${process.env.ACTIVITYWATCH_URL ?? 'http://127.0.0.1:5600'}/api/0`;
export const DATA_DIR = join(import.meta.dirname, '..', 'data');
const CONFIG_FILE = join(import.meta.dirname, '..', '.env.collector');
export const CATCH_UP_DAYS = 7;
const LONGEST_PAUSE = 5 * 60_000; // a longer one ends an active stretch
const SHORTEST_STRETCH = 30; // seconds
const LOCK_SCREENS = new Set(['loginwindow', 'ScreenSaverEngine', 'LockApp']);
// Browsers that run Chrome's extension, so their tabs are logged as "chrome".
const CHROME_FORKS = /^(chromium|arc|dia|vivaldi|opera|thorium|helium)\b/i;

const appName = (app) => app.replace(/\.exe$/i, '');

export function siteName(address) {
  const url = URL.parse(address ?? '');
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  return url.hostname.replace(/^www\./, '');
}

/** The day runs from startOfDay ("04:00") to the same time on the next date. */
export function dayRange(date, startOfDay) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = startOfDay.split(':').map(Number);
  return {
    start: new Date(year, month - 1, day, hour, minute),
    end: new Date(year, month - 1, day + 1, hour, minute),
  };
}

export function currentDate(now, startOfDay) {
  const [hour, minute] = startOfDay.split(':').map(Number);
  const beforeStart = now.getHours() * 60 + now.getMinutes() < hour * 60 + minute;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (beforeStart ? 1 : 0));
  const pad = (n) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

export function shiftDate(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function toSpan(event) {
  const from = Date.parse(event.timestamp);
  return { from, to: from + event.duration * 1000 };
}

function overlapSeconds(a, b) {
  return Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from)) / 1000;
}

function tabLogsFor(app, tabLogs) {
  const own = tabLogs.filter((log) => app.toLowerCase().includes(log.browser));
  if (own.length > 0 || !CHROME_FORKS.test(app)) return own;
  return tabLogs.filter((log) => log.browser === 'chrome');
}

function toSortedList(totals) {
  return [...totals]
    .map(([name, seconds]) => ({ name, seconds: Math.round(seconds) }))
    .filter((item) => item.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name));
}

/** Local time to the minute, such as "13:49". */
function clock(time) {
  const date = new Date(time);
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Joins focused time with short pauses into stretches, each with its most used app. */
function toStretches(focused) {
  const stretches = [];
  for (const { app, from, to } of focused.toSorted((a, b) => a.from - b.from)) {
    let stretch = stretches.at(-1);
    if (!stretch || from - stretch.to >= LONGEST_PAUSE) {
      stretch = { from, to, seconds: 0, apps: new Map() };
      stretches.push(stretch);
    }
    const seconds = (to - from) / 1000;
    stretch.to = Math.max(stretch.to, to);
    stretch.seconds += seconds;
    stretch.apps.set(app, (stretch.apps.get(app) ?? 0) + seconds);
  }
  return stretches
    .filter(({ seconds }) => seconds >= SHORTEST_STRETCH)
    .map(({ from, to, seconds, apps }) => {
      const [top] = toSortedList(apps);
      return { start: clock(from), end: clock(to), seconds: Math.round(seconds), app: top.name, appSeconds: top.seconds };
    });
}

/**
 * windowEvents: focused windows, with idle time already removed.
 * tabLogs: [{ browser, events }] from the browser extension, if installed.
 */
export function summarize({ windowEvents, tabLogs, start, end }) {
  const day = { from: start.getTime(), to: end.getTime() };
  // Read each address once here, not once per window: it's the slowest step on a busy day.
  const tabsByBrowser = tabLogs.map(({ browser, events }) => ({
    browser,
    tabs: events
      .map((event) => ({ ...toSpan(event), site: event.data.incognito ? null : siteName(event.data.url) }))
      .filter((tab) => tab.site),
  }));
  const apps = new Map();
  const sites = new Map();
  const focused = [];
  const add = (totals, name, seconds) => totals.set(name, (totals.get(name) ?? 0) + seconds);
  let activeSeconds = 0;

  for (const event of windowEvents) {
    const app = appName(event.data.app);
    const span = toSpan(event);
    const focus = { from: Math.max(span.from, day.from), to: Math.min(span.to, day.to) };
    if (focus.to <= focus.from || LOCK_SCREENS.has(app)) continue;

    const seconds = (focus.to - focus.from) / 1000;
    activeSeconds += seconds;
    add(apps, app, seconds);
    focused.push({ app, ...focus });

    // Private windows count as browser time, but their sites are never named.
    if (event.data.incognito) continue;

    // On a Mac the window log often has the address already. Use the extension
    // only when it doesn't, so the same minute is never counted twice.
    if (event.data.url) {
      const site = siteName(event.data.url);
      if (site) add(sites, site, seconds);
      continue;
    }
    for (const log of tabLogsFor(app, tabsByBrowser)) {
      for (const tab of log.tabs) {
        const tabSeconds = overlapSeconds(tab, focus);
        if (tabSeconds > 0) add(sites, tab.site, tabSeconds);
      }
    }
  }

  return {
    activeSeconds: Math.round(activeSeconds),
    apps: toSortedList(apps),
    sites: toSortedList(sites),
    timeline: { dayStart: clock(day.from), stretches: toStretches(focused) },
  };
}

/** ActivityWatch is closed or has stopped recording. */
export class NotRecordingError extends Error {}

async function request(path, body) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch (cause) {
    throw new NotRecordingError("Can't reach ActivityWatch. Open the app, then try again.", { cause });
  }
  if (!response.ok) {
    throw new Error(`ActivityWatch returned an error (${response.status}) for ${path}`);
  }
  return response.json();
}

async function openLogs({ start, end }) {
  // Logs synced from another computer belong to that computer's own totals.
  const buckets = Object.entries(await request('/buckets/'))
    .map(([id, bucket]) => ({ id, type: bucket.type, hostname: bucket.hostname }))
    .filter(({ id }) => !id.includes('-synced-from-'));
  const ofType = (type) => buckets.filter((bucket) => bucket.type === type);

  const query = async (lines) => {
    const timeperiods = [`${start.toISOString()}/${end.toISOString()}`];
    const [events] = await request('/query/', { timeperiods, query: lines });
    return events;
  };
  const load = (id) => `flood(query_bucket(${JSON.stringify(id)}))`;
  return { ofType, query, load };
}

async function readDay(range) {
  const { ofType, query, load } = await openLogs(range);

  // A Mac can change its network name, which starts a new pair of logs, so read them all.
  const windowLogs = ofType('currentwindow');
  if (windowLogs.length === 0) throw new Error('ActivityWatch has no window log yet.');
  const windowEvents = await Promise.all(
    windowLogs.map(({ id, hostname }) => {
      const idle = ofType('afkstatus').find((bucket) => bucket.hostname === hostname);
      if (!idle) {
        console.warn(`No idle log for ${hostname}, so its idle time is counted as active.`);
        return query([`RETURN = ${load(id)};`]);
      }
      return query([
        `active = filter_keyvals(${load(idle.id)}, "status", ["not-afk"]);`,
        `RETURN = filter_period_intersect(${load(id)}, active);`,
      ]);
    }),
  );

  const tabLogs = await Promise.all(
    ofType('web.tab.current').map(async ({ id }) => ({
      browser: id.match(/^aw-watcher-web-([a-z]+)/i)?.[1].toLowerCase() ?? 'chrome',
      events: await query([`RETURN = ${load(id)};`]),
    })),
  );

  return { windowEvents: windowEvents.flat(), tabLogs };
}

export function formatDuration(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/**
 * YouTube videos by how long they were in front. Unlike active time, this counts
 * time without touching the computer, because that's how people watch.
 * Titles stay on this computer: this never goes into a day's totals.
 */
export async function readVideos(range) {
  const { ofType, query, load } = await openLogs(range);
  const pattern = JSON.stringify('youtube[.]com/(watch|shorts/)');
  const logs = ofType('currentwindow').map(({ id }) => query([`RETURN = filter_keyvals_regex(${load(id)}, "url", ${pattern});`]));
  const videos = new Map();
  for (const { data, duration } of (await Promise.all(logs)).flat()) {
    const url = URL.parse(data.url);
    const id = url?.searchParams.get('v') ?? url?.pathname.match(/^\/shorts\/([\w-]+)/)?.[1];
    if (!id || data.incognito) continue;
    const video = videos.get(id) ?? { title: '', seconds: 0 };
    video.seconds += duration;
    // "(3) A title - YouTube - Google Chrome". The title is just "YouTube" while it loads.
    video.title = data.title.match(/^(?:\(\d+\) )?(.+?) - YouTube\b/)?.[1] ?? video.title;
    videos.set(id, video);
  }
  return [...videos.values()]
    .map(({ title, seconds }) => ({ title: title || 'Untitled video', seconds: Math.round(seconds) }))
    .filter(({ seconds }) => seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);
}

function printTotals(totals) {
  console.log(`${totals.date}: ${formatDuration(totals.activeSeconds)} active`);
  for (const [heading, items] of [['Apps', totals.apps], ['Sites', totals.sites]]) {
    console.log(`\n${heading}`);
    if (items.length === 0) console.log('  none');
    for (const { name, seconds } of items.slice(0, 10)) {
      console.log(`  ${formatDuration(seconds).padStart(7)}  ${name}`);
    }
    if (items.length > 10) console.log(`  and ${items.length - 10} more in the file`);
  }
}

function isRealDate(text) {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(`${text}T`);
}

async function totalsFor(date, startOfDay) {
  const range = dayRange(date, startOfDay);
  return {
    date,
    start: range.start.toISOString(),
    end: range.end.toISOString(),
    ...summarize({ ...(await readDay(range)), ...range }),
  };
}

const fileFor = (date) => join(DATA_DIR, `${date}.json`);

async function save(totals) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(fileFor(totals.date), `${JSON.stringify(totals, null, 2)}\n`);
}

// A day's file is final once it was saved after the day ended. It's only saved
// after its upload worked, so days missed while offline are sent next time.
async function isFinal(date, startOfDay) {
  const saved = await stat(fileFor(date)).catch(() => null);
  return saved !== null && saved.mtime >= dayRange(date, startOfDay).end;
}

// Same day boundary as ActivityWatch's own dashboard, so the numbers can be compared.
export async function readStartOfDay() {
  const { startOfDay = '04:00' } = await request('/settings');
  return startOfDay;
}

export function loadConfig() {
  if (existsSync(CONFIG_FILE)) process.loadEnvFile(CONFIG_FILE);
}

/**
 * Sends today and any of the last 7 days not sent since they ended. Returns
 * what was sent as [{ person, totals }], and today's on its own (null if empty).
 * addCounts puts the day's Claude and YouTube counts in.
 */
export async function uploadRecent(addCounts) {
  const startOfDay = await readStartOfDay();
  const today = currentDate(new Date(), startOfDay);
  const dates = Array.from({ length: CATCH_UP_DAYS + 1 }, (_, back) => shiftDate(today, -back));
  const uploaded = [];
  for (const date of dates.reverse()) {
    if (date !== today && (await isFinal(date, startOfDay))) continue;
    const totals = await addCounts(await totalsFor(date, startOfDay));
    if (totals.activeSeconds > 0) uploaded.push({ person: (await sendToWebapp('/api/days', totals)).person, totals });
    await save(totals);
  }
  return { uploaded, today: uploaded.find(({ totals }) => totals.date === today) ?? null };
}

/** When ActivityWatch was first used on this computer. */
export async function trackedSince() {
  const buckets = Object.values(await request('/buckets/')).filter((bucket) => bucket.type === 'currentwindow');
  return Math.min(...buckets.map((bucket) => Date.parse(bucket.created)));
}

/** True if both of ActivityWatch's watchers wrote something in the last 10 minutes. */
export async function isRecording(now = Date.now()) {
  const buckets = Object.values(await request('/buckets/'));
  return ['currentwindow', 'afkstatus'].every((type) =>
    buckets.some((bucket) => bucket.type === type && now - Date.parse(bucket.last_updated) < 10 * 60_000),
  );
}

async function main() {
  const startOfDay = await readStartOfDay();
  const today = currentDate(new Date(), startOfDay);
  const date = process.argv[2] ?? today;
  if (!isRealDate(date)) throw new Error(`"${date}" isn't a date like 2026-12-31.`);
  const totals = await totalsFor(date, startOfDay);
  printTotals(totals);
  // Don't touch the saved file of a past day: uploads use it to track what was sent.
  if (date === today) {
    await save(totals);
    console.log(`\nSaved to ${fileFor(date)}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
