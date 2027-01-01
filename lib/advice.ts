import { isDate } from './totals.ts';

/** What Claude suggests after looking at someone's last days. */
export type Advice = {
  date: string;
  at: number;
  days: number; // how many days it's based on
  workedOn: string[];
  advice: { action: string; reason: string }[];
};

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 300;

function isList(value: unknown, max: number): value is unknown[] {
  return Array.isArray(value) && value.length > 0 && value.length <= max;
}

/** Copies only the agreed fields, like parseTotals. */
export function parseAdvice(value: unknown, now = Date.now()): Advice | null {
  const { date, days, workedOn, advice } = (value ?? {}) as Record<string, unknown>;
  if (!isDate(date) || !Number.isInteger(days) || (days as number) < 1 || (days as number) > 31) return null;
  if (!isList(workedOn, 4) || !workedOn.every(isText) || !isList(advice, 3)) return null;
  const items: Advice['advice'] = [];
  for (const item of advice) {
    const { action, reason } = (item ?? {}) as Record<string, unknown>;
    if (!isText(action) || !isText(reason)) return null;
    items.push({ action, reason });
  }
  return { date, at: now, days: days as number, workedOn, advice: items };
}
