import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEntry, describeTotals, openingSentence } from './claude.mjs';

const totals = {
  activeSeconds: 2000,
  apps: [{ name: 'Claude', seconds: 1740 }, { name: 'Chrome', seconds: 120 }],
  sites: [{ name: 'vercel.com', seconds: 39 }],
};

test('the first sentence always has the same form', () => {
  assert.equal(openingSentence(totals), '33m active so far today, 87% of it in Claude.');
  const oneApp = { activeSeconds: 60, apps: [{ name: 'Unity', seconds: 60 }] };
  assert.equal(openingSentence(oneApp), '1m active so far today, all of it in Unity.');
});

test('Claude gets the other apps and the sites with ready-made times', () => {
  const text = describeTotals(totals);
  assert.match(text, /Other apps:\n- Chrome: 2m/);
  assert.match(text, /Sites:\n- vercel\.com: 39s/);
  assert.match(describeTotals({ ...totals, sites: [] }), /Sites:\n- none/);
});

test('an entry is the first sentence plus two paragraphs', () => {
  assert.equal(
    buildEntry(totals, 'Chrome came to 2m.\n\nMost site time was on vercel.com, 39s.\n'),
    '33m active so far today, 87% of it in Claude. Chrome came to 2m.\n\nMost site time was on vercel.com, 39s.',
  );
});

test('a finished day is not described as "so far"', () => {
  assert.equal(openingSentence(totals, true), '33m active, 87% of it in Claude.');
  assert.match(buildEntry(totals, 'Chrome came to 2m.\n\nNo sites.', true), /^33m active, 87%/);
});

test('a wrong format or a made-up time is refused', () => {
  assert.throws(() => buildEntry(totals, 'Only one paragraph.'), /format/);
  assert.throws(() => buildEntry(totals, 'Chrome came to 5m.\n\nNo sites.'), /5m/);
  assert.throws(() => buildEntry(totals, 'Chrome came to 1h 2m.\n\nNo sites.'), /1h 2m/);
});
