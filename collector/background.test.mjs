import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAdviceDue, isSummaryDue, journalDates } from './background.mjs';

const MINUTE = 60_000;

test('today is summarized again only after half an hour and 10 new active minutes', () => {
  const day = (activeSeconds) => ({ date: '2026-12-31', activeSeconds });
  const last = { date: '2026-12-31', activeSeconds: 3000, at: 0 };
  assert.equal(isSummaryDue(day(3600), last, 30 * MINUTE), true);
  assert.equal(isSummaryDue(day(3600), last, 29 * MINUTE), false);
  assert.equal(isSummaryDue(day(3599), last, 300 * MINUTE), false);
});

test('a new day is summarized after its first 10 active minutes', () => {
  const last = { date: '2026-12-30', activeSeconds: 30_000, at: 0 };
  assert.equal(isSummaryDue({ date: '2026-12-31', activeSeconds: 600 }, last, 1), true);
  assert.equal(isSummaryDue({ date: '2026-12-31', activeSeconds: 599 }, last, 1), false);
  assert.equal(isSummaryDue({ date: '2026-12-31', activeSeconds: 600 }, undefined, 1), true);
});

test('advice comes every 3 hours, if there is something new to go on', () => {
  const HOUR = 60 * MINUTE;
  const last = { date: '2026-12-31', activeSeconds: 3000, prompts: 40, at: 0 };
  const day = (activeSeconds, prompts, date = '2026-12-31') => ({ date, activeSeconds, prompts });
  assert.equal(isAdviceDue(day(4200, 40), last, 3 * HOUR), true);
  assert.equal(isAdviceDue(day(3000, 50), last, 3 * HOUR), true);
  assert.equal(isAdviceDue(day(4199, 49), last, 9 * HOUR), false);
  assert.equal(isAdviceDue(day(9000, 90), last, 3 * HOUR - 1), false);
  assert.equal(isAdviceDue(day(1200, 0, '2027-01-01'), last, 9 * HOUR), true);
  assert.equal(isAdviceDue(day(1200, 0), undefined, 0), true);
});

test('finished entries start at 10am California time, in winter and summer', () => {
  assert.deepEqual(journalDates(Date.parse('2027-01-01T17:59:00Z')), []);
  const dates = journalDates(Date.parse('2027-01-01T18:00:00Z'));
  assert.equal(dates.length, 7);
  assert.deepEqual([dates[0], dates[6]], ['2026-12-31', '2026-12-25']);
  assert.deepEqual(journalDates(Date.parse('2027-07-01T16:59:00Z')), []);
  assert.equal(journalDates(Date.parse('2027-07-01T17:00:00Z'))[0], '2027-06-30');
  assert.deepEqual(journalDates(Date.parse('2027-01-01T08:30:00Z')), []); // half past midnight
});
