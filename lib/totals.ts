export type Item = { name: string; seconds: number };
/** Clock times are local to the person's computer, like "13:49". */
export type Stretch = { start: string; end: string; seconds: number; app: string; appSeconds: number };
/** awaySeconds: the part of Claude's working time when the person wasn't active. */
export type ClaudeCounts = Record<(typeof CLAUDE_COUNTS)[number], number>;
export type YouTubeCounts = Record<(typeof YOUTUBE_COUNTS)[number], number>;
export type Timeline = { dayStart: string; stretches: Stretch[] };
export type Totals = {
  date: string;
  start: string;
  end: string;
  activeSeconds: number;
  apps: Item[];
  sites: Item[];
  // Missing from days without any, and from days sent before these existed.
  timeline?: Timeline;
  claude?: ClaudeCounts;
  youtube?: YouTubeCounts;
};

const CLAUDE_COUNTS = ['prompts', 'sessions', 'agents', 'seconds', 'awaySeconds'] as const;
const YOUTUBE_COUNTS = ['videos', 'seconds'] as const;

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

/** Whole numbers only, so no text can come along. */
function parseCounts<Name extends string>(value: unknown, names: readonly Name[]): Record<Name, number> | null {
  const counts = (value ?? {}) as Record<string, unknown>;
  if (!names.every((name) => isSeconds(counts[name]))) return null;
  return Object.fromEntries(names.map((name) => [name, counts[name]])) as Record<Name, number>;
}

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
  const { date, start, end, activeSeconds, apps, sites, timeline, claude, youtube } = value as Record<string, unknown>;
  const appItems = parseItems(apps);
  const siteItems = parseItems(sites);
  if (!isDate(date) || !isTime(start) || !isTime(end) || !isSeconds(activeSeconds)) return null;
  if (!appItems || !siteItems) return null;
  const totals: Totals = { date, start, end, activeSeconds, apps: appItems, sites: siteItems };
  if (timeline !== undefined) {
    const parsed = parseTimeline(timeline);
    if (!parsed) return null;
    totals.timeline = parsed;
  }
  if (claude !== undefined) {
    const parsed = parseCounts(claude, CLAUDE_COUNTS);
    if (!parsed) return null;
    totals.claude = parsed;
  }
  if (youtube !== undefined) {
    const parsed = parseCounts(youtube, YOUTUBE_COUNTS);
    if (!parsed) return null;
    totals.youtube = parsed;
  }
  return totals;
}
