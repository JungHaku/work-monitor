export type Item = { name: string; seconds: number };
export type Totals = {
  date: string;
  start: string;
  end: string;
  activeSeconds: number;
  apps: Item[];
  sites: Item[];
};

const MAX_SECONDS = 25 * 60 * 60; // the longest day, when the clocks go back
const MAX_ITEMS = 2000;
const MAX_NAME = 200;

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const isSeconds = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_SECONDS;

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && value.length < 40 && !Number.isNaN(Date.parse(value));

function parseItems(value: unknown): Item[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const items: Item[] = [];
  for (const item of value) {
    const { name, seconds } = item ?? {};
    if (typeof name !== 'string' || !name || name.length > MAX_NAME || !isSeconds(seconds)) return null;
    items.push({ name, seconds });
  }
  return items;
}

/** Copies only the fields we agreed to share, so nothing else can be stored by mistake. */
export function parseTotals(value: unknown): Totals | null {
  if (typeof value !== 'object' || value === null) return null;
  const { date, start, end, activeSeconds, apps, sites } = value as Record<string, unknown>;
  const appItems = parseItems(apps);
  const siteItems = parseItems(sites);
  if (!isDate(date) || !isTime(start) || !isTime(end) || !isSeconds(activeSeconds)) return null;
  if (!appItems || !siteItems) return null;
  return { date, start, end, activeSeconds, apps: appItems, sites: siteItems };
}
