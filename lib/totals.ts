export type Item = { name: string; seconds: number };
/** Clock times are local to the person's computer, like "13:49". */
export type Stretch = { start: string; end: string; seconds: number; app: string; appSeconds: number };
export type Timeline = { dayStart: string; stretches: Stretch[] };
export type Totals = {
  date: string;
  start: string;
  end: string;
  activeSeconds: number;
  apps: Item[];
  sites: Item[];
  timeline?: Timeline; // missing from days sent before the timeline existed
};

const MAX_SECONDS = 25 * 60 * 60; // the longest day, when the clocks go back
const MAX_ITEMS = 2000;
const MAX_NAME = 200;
const MAX_STRETCHES = 300; // a day only fits 300 with the pauses between them

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const isSeconds = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_SECONDS;

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && value.length < 40 && !Number.isNaN(Date.parse(value));

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_NAME;

const isClock = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

function parseTimeline(value: unknown): Timeline | null {
  const { dayStart, stretches } = (value ?? {}) as Record<string, unknown>;
  if (!isClock(dayStart) || !Array.isArray(stretches) || stretches.length > MAX_STRETCHES) return null;
  const parsed: Stretch[] = [];
  for (const stretch of stretches) {
    const { start, end, seconds, app, appSeconds } = stretch ?? {};
    if (!isClock(start) || !isClock(end) || !isSeconds(seconds) || !isName(app) || !isSeconds(appSeconds)) return null;
    parsed.push({ start, end, seconds, app, appSeconds });
  }
  return { dayStart, stretches: parsed };
}

function parseItems(value: unknown): Item[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const items: Item[] = [];
  for (const item of value) {
    const { name, seconds } = item ?? {};
    if (!isName(name) || !isSeconds(seconds)) return null;
    items.push({ name, seconds });
  }
  return items;
}

/** Copies only the fields we agreed to share, so nothing else can be stored by mistake. */
export function parseTotals(value: unknown): Totals | null {
  if (typeof value !== 'object' || value === null) return null;
  const { date, start, end, activeSeconds, apps, sites, timeline } = value as Record<string, unknown>;
  const appItems = parseItems(apps);
  const siteItems = parseItems(sites);
  if (!isDate(date) || !isTime(start) || !isTime(end) || !isSeconds(activeSeconds)) return null;
  if (!appItems || !siteItems) return null;
  const totals = { date, start, end, activeSeconds, apps: appItems, sites: siteItems };
  if (timeline === undefined) return totals;
  const parsedTimeline = parseTimeline(timeline);
  return parsedTimeline && { ...totals, timeline: parsedTimeline };
}
