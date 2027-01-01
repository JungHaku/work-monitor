import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAgo } from './format.ts';
import { checksFor, journalDay, parseHealth } from './status.ts';

const NOW = Date.parse('2027-01-01T19:00:00Z'); // 11am in California
const MINUTE = 60_000;
const healthy = { at: NOW - 3 * MINUTE, recording: true, startsAtLogin: true, claude: 'ready' };
const facts = { health: healthy, summary: { at: NOW, isFinal: false }, journal: { isWritten: true, hasTotals: true } };
const statesOf = (changes) =>
  Object.fromEntries(checksFor('haku', { ...facts, ...changes }, NOW).map(({ label, state }) => [label, state]));

test('a healthy computer needs no attention', () => {
  assert.deepEqual(new Set(Object.values(statesOf({}))), new Set(['ok']));
});

test('points out what needs fixing', () => {
  assert.equal(statesOf({ health: null }).Computer, 'attention');
  assert.equal(statesOf({ health: { ...healthy, recording: false } }).Recording, 'attention');
  assert.equal(statesOf({ health: { ...healthy, startsAtLogin: false } })['Starts by itself'], 'attention');
  for (const claude of ['missing', 'signed-out', 'api-billing', 'failing']) {
    assert.equal(statesOf({ health: { ...healthy, claude } }).Claude, 'attention');
  }
});

test('a sleeping computer is not a problem until it has been days', () => {
  const quietFor = (minutes) => statesOf({ health: { ...healthy, at: NOW - minutes * MINUTE } }).Uploads;
  assert.deepEqual([quietFor(19), quietFor(20), quietFor(71 * 60), quietFor(73 * 60)], ['ok', 'waiting', 'waiting', 'attention']);
});

test('the journal is for yesterday in California and due at 10am', () => {
  assert.deepEqual(journalDay(NOW), { date: '2026-12-31', isDue: true });
  assert.deepEqual(journalDay(NOW - 61 * MINUTE), { date: '2026-12-31', isDue: false });
});

test('stores only the agreed status fields', () => {
  const sent = { recording: true, startsAtLogin: null, claude: 'ready' };
  assert.deepEqual(parseHealth({ ...sent, at: 5, title: 'SECRET' }, NOW), { ...sent, at: NOW });
  for (const bad of [null, {}, { ...sent, recording: 1 }, { ...sent, claude: 'SECRET' }, { ...sent, startsAtLogin: undefined }]) {
    assert.equal(parseHealth(bad), null);
  }
});

test('says how long ago something was', () => {
  const ago = (minutes) => formatAgo(NOW - minutes * MINUTE, NOW);
  assert.deepEqual([ago(0), ago(1), ago(59), ago(60), ago(47 * 60), ago(48 * 60)], [
    'just now',
    '1 minute ago',
    '59 minutes ago',
    '1 hour ago',
    '47 hours ago',
    '2 days ago',
  ]);
});
