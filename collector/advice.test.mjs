import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAdvice } from './advice.mjs';

const days = [
  {
    claude: { prompts: [{ text: 'can you make the red button bigger on the page' }] },
    videos: [{ title: 'How To Bake Sourdough Bread at Home' }],
    titles: { s1: 'Secret Dragon Game Plan' },
  },
];
const record = 'Active: 1h 5m. Videos: 12m';
const check = (reason, workedOn = ['A web page']) => () => checkAdvice({ workedOn, advice: [{ action: 'Plan first.', reason }] }, record, days);

test('ordinary advice passes, including apostrophes', () => {
  assert.doesNotThrow(check("You were active 1h 5m and didn't plan. It's the page's layout you changed most."));
});

test('refuses quotes, private titles, secrets and made-up times', () => {
  const bad = [
    'You asked to make the red button bigger on it.',
    "You said 'bigger' again and again.",
    'You said “bigger” again and again.',
    'You watched how to bake sourdough for a while.',
    'You were active 2h 5m.',
    'Your password is hunter2.',
  ];
  for (const reason of bad) assert.throws(check(reason), undefined, reason);
  assert.throws(check('You planned well.', ['The secret dragon game plan']));
});
