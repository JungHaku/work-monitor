// Turns this computer's ActivityWatch log into one day's totals per app and site.
//
//   node collector/daily-totals.mjs              today
//   node collector/daily-totals.mjs 2026-12-31   a past day
//
// Saves data/<date>.json, which git ignores. Nothing is uploaded.
// ActivityWatch returns window titles and full web addresses with every event.
// Only app names, site names and seconds may leave summarize().

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = `${process.env.ACTIVITYWATCH_URL ?? 'http://127.0.0.1:5600'}/api/0`;
const DATA_DIR = join(import.meta.dirname, '..', 'data');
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
  };
}

async function request(path, body) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch (cause) {
    throw new Error("Can't reach ActivityWatch. Open the app, then try again.", { cause });
  }
  if (!response.ok) {
    throw new Error(`ActivityWatch returned an error (${response.status}) for ${path}`);
  }
  return response.json();
}

async function readDay({ start, end }) {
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

function formatDuration(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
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

async function main() {
  // Same day boundary as ActivityWatch's own dashboard, so the numbers can be compared.
  const { startOfDay = '04:00' } = await request('/settings');
  const date = process.argv[2] ?? currentDate(new Date(), startOfDay);
  if (!isRealDate(date)) throw new Error(`"${date}" isn't a date like 2026-12-31.`);

  const range = dayRange(date, startOfDay);
  const totals = {
    date,
    start: range.start.toISOString(),
    end: range.end.toISOString(),
    ...summarize({ ...(await readDay(range)), ...range }),
  };

  await mkdir(DATA_DIR, { recursive: true });
  const file = join(DATA_DIR, `${date}.json`);
  await writeFile(file, `${JSON.stringify(totals, null, 2)}\n`);
  printTotals(totals);
  console.log(`\nSaved to ${file}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
