import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSession, isJournalKey, isPassword, isSession, personForKey, SESSION_SECONDS } from './session.ts';
import { formatClock, minutesInto } from './format.ts';
import { parseTotals } from './totals.ts';

Object.assign(process.env, {
  SITE_PASSWORD: 'a-test-only-password',
  SESSION_SECRET: 'a-test-only-session-secret-0123456789',
  UPLOAD_KEY_HAKU: 'a-test-only-upload-key-for-haku-012345',
});

const day = {
  date: '2026-12-31',
  start: '2026-12-31T12:00:00.000Z',
  end: '2027-01-01T12:00:00.000Z',
  activeSeconds: 60,
  apps: [{ name: 'Claude', seconds: 60 }],
  sites: [],
};

test('stores only the agreed fields', () => {
  const extra = { ...day, title: 'SECRET', apps: [{ name: 'Claude', seconds: 60, title: 'SECRET', url: 'SECRET' }] };
  assert.deepEqual(parseTotals(extra), day);
});

const stretch = { start: '13:49', end: '14:00', seconds: 60, app: 'Claude', appSeconds: 60 };

test('stores only the agreed timeline fields', () => {
  const timeline = { dayStart: '04:00', stretches: [stretch] };
  const extra = { ...timeline, title: 'SECRET', stretches: [{ ...stretch, title: 'SECRET' }] };
  assert.deepEqual(parseTotals({ ...day, timeline: extra }), { ...day, timeline });
});

test('rejects malformed uploads', () => {
  const bad = [
    null,
    [],
    { ...day, date: '2026-02-30' },
    { ...day, date: '__proto__' },
    { ...day, activeSeconds: -1 },
    { ...day, activeSeconds: 1e9 },
    { ...day, apps: 'Claude' },
    { ...day, apps: [null] },
    { ...day, apps: [{ name: '', seconds: 1 }] },
    { ...day, sites: [{ name: 'x'.repeat(201), seconds: 1 }] },
    { ...day, sites: undefined },
    { ...day, timeline: null },
    { ...day, timeline: { dayStart: '4am', stretches: [] } },
    { ...day, timeline: { dayStart: '04:00', stretches: [{ ...stretch, end: '24:00' }] } },
    { ...day, timeline: { dayStart: '04:00', stretches: [{ ...stretch, app: '' }] } },
    { ...day, timeline: { dayStart: '04:00', stretches: Array(301).fill(stretch) } },
  ];
  for (const value of bad) assert.equal(parseTotals(value), null);
});

test('places clock times on a day that starts at 4am', () => {
  assert.equal(minutesInto('04:00', '04:00'), 0);
  assert.equal(minutesInto('04:00', '13:49'), 589);
  assert.equal(minutesInto('04:00', '03:59'), 1439);
  assert.equal(formatClock('00:05'), '12:05\u00a0AM');
  assert.equal(formatClock('13:49'), '1:49\u00a0PM');
});

test('accepts a real session and refuses fakes and expired ones', () => {
  const now = Date.now();
  const session = createSession(now);
  assert.equal(isSession(session, now), true);
  assert.equal(isSession(session, now + SESSION_SECONDS * 1000 + 1), false);
  const [expires, signature] = session.split('.');
  assert.equal(isSession(`${Number(expires) + 1000}.${signature}`, now), false);
  for (const fake of [undefined, '', '.', expires, `${expires}.`, 'NaN.x']) assert.equal(isSession(fake, now), false);
});

test('changing the password signs everyone out', () => {
  const session = createSession();
  const original = process.env.SITE_PASSWORD;
  process.env.SITE_PASSWORD = 'a-different-test-password';
  assert.equal(isSession(session), false);
  process.env.SITE_PASSWORD = original;
});

test('checks the password and refuses to run with a short one', () => {
  assert.equal(isPassword('a-test-only-password'), true);
  assert.equal(isPassword('wrong'), false);
  const original = process.env.SITE_PASSWORD;
  process.env.SITE_PASSWORD = 'short';
  assert.throws(() => isPassword('short'), /at least 16/);
  process.env.SITE_PASSWORD = original;
});

test('the journal key and upload keys are not interchangeable', () => {
  assert.equal(isJournalKey('anything'), false);
  process.env.JOURNAL_KEY = 'a-test-only-journal-key-0123456789abc';
  assert.equal(isJournalKey('a-test-only-journal-key-0123456789abc'), true);
  assert.equal(isJournalKey('a-test-only-upload-key-for-haku-012345'), false);
  assert.equal(isJournalKey(''), false);
  assert.equal(personForKey('a-test-only-journal-key-0123456789abc'), null);
});

test('an upload key only opens its own page', () => {
  assert.equal(personForKey('a-test-only-upload-key-for-haku-012345'), 'haku');
  assert.equal(personForKey('wrong'), null);
  assert.equal(personForKey(''), null);
});
