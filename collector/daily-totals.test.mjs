// Run with: node --test collector/
process.env.TZ = 'America/Los_Angeles';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentDate, dayRange, siteName, summarize } from './daily-totals.mjs';

const range = dayRange('2026-12-31', '04:00');
const at = (minutes, seconds, data) => ({
  timestamp: new Date(range.start.getTime() + minutes * 60_000).toISOString(),
  duration: seconds,
  data,
});
const totalsFor = (windowEvents, tabLogs = []) => summarize({ windowEvents, tabLogs, ...range });

test('adds up time per app, longest first', () => {
  const totals = totalsFor([
    at(0, 60, { app: 'Terminal', title: 'a' }),
    at(1, 300, { app: 'Code.exe', title: 'b' }),
    at(6, 30, { app: 'Terminal', title: 'c' }),
  ]);
  assert.equal(totals.activeSeconds, 390);
  assert.deepEqual(totals.apps, [
    { name: 'Code', seconds: 300 },
    { name: 'Terminal', seconds: 90 },
  ]);
});

test('never lets window titles or full addresses through', () => {
  const totals = totalsFor(
    [
      at(0, 60, { app: 'Google Chrome', title: 'SECRET title', url: 'https://www.example.com/SECRET?q=SECRET' }),
      at(1, 60, { app: 'Firefox', title: 'SECRET title' }),
    ],
    [{ browser: 'firefox', events: [at(1, 60, { url: 'https://user:SECRET@mail.test/SECRET#SECRET', title: 'SECRET' })] }],
  );
  assert.deepEqual(totals.sites.map((site) => site.name), ['example.com', 'mail.test']);
  assert.doesNotMatch(JSON.stringify(totals), /SECRET/);
  assert.deepEqual(Object.keys(totals), ['activeSeconds', 'apps', 'sites', 'timeline']);
});

test('counts private windows as browser time without naming the site', () => {
  const totals = totalsFor(
    [
      at(0, 60, { app: 'Google Chrome', title: '', incognito: true }),
      at(1, 60, { app: 'Firefox', title: '' }),
    ],
    [
      { browser: 'chrome', events: [at(0, 60, { url: 'https://private.test/' })] },
      { browser: 'firefox', events: [at(1, 60, { url: 'https://private.test/', incognito: true })] },
    ],
  );
  assert.equal(totals.activeSeconds, 120);
  assert.deepEqual(totals.sites, []);
});

test('does not count a site twice when both logs have it', () => {
  const totals = totalsFor(
    [at(0, 60, { app: 'Google Chrome', title: '', url: 'https://github.com/a' })],
    [{ browser: 'chrome', events: [at(0, 60, { url: 'https://github.com/a' })] }],
  );
  assert.deepEqual(totals.sites, [{ name: 'github.com', seconds: 60 }]);
});

test('counts extension tabs only while that browser is in front', () => {
  const tabs = [at(0, 600, { url: 'https://github.com/' })];
  const totals = totalsFor(
    [
      at(0, 60, { app: 'chrome.exe', title: '' }),
      at(1, 60, { app: 'Code.exe', title: '' }),
      at(2, 60, { app: 'firefox.exe', title: '' }),
    ],
    [{ browser: 'chrome', events: tabs }],
  );
  assert.deepEqual(totals.sites, [{ name: 'github.com', seconds: 60 }]);
});

test('uses the Chrome log for Arc only when Arc has no log of its own', () => {
  const arc = [at(0, 60, { app: 'Arc', title: '' })];
  const chromeLog = { browser: 'chrome', events: [at(0, 60, { url: 'https://chrome-log.test/' })] };
  const arcLog = { browser: 'arc', events: [at(0, 60, { url: 'https://arc-log.test/' })] };
  assert.equal(totalsFor(arc, [chromeLog]).sites[0].name, 'chrome-log.test');
  assert.deepEqual(totalsFor(arc, [chromeLog, arcLog]).sites, [{ name: 'arc-log.test', seconds: 60 }]);
});

test('ignores the lock screen and anything outside the day', () => {
  const totals = totalsFor([
    at(-1, 90, { app: 'Terminal', title: '' }),
    at(5, 600, { app: 'loginwindow', title: '' }),
    at(24 * 60 - 1, 120, { app: 'Terminal', title: '' }),
  ]);
  assert.deepEqual(totals.apps, [{ name: 'Terminal', seconds: 90 }]);
});

test('splits active time into stretches at pauses of 5 minutes', () => {
  const { timeline } = totalsFor([
    at(600, 20, { app: 'Finder', title: '' }), // too short to show
    at(64, 120, { app: 'Code.exe', title: 'SECRET' }),
    at(60, 60, { app: 'Terminal', title: '' }),
    at(71, 60, { app: 'Terminal', title: '' }),
    at(66, 600, { app: 'loginwindow', title: '' }),
  ]);
  assert.deepEqual(timeline, {
    dayStart: '04:00',
    stretches: [
      { start: '05:00', end: '05:06', seconds: 180, app: 'Code', appSeconds: 120 },
      { start: '05:11', end: '05:12', seconds: 60, app: 'Terminal', appSeconds: 60 },
    ],
  });
});

test('names only real websites', () => {
  assert.equal(siteName('https://www.example.com:8443/path'), 'example.com');
  assert.equal(siteName('http://localhost:3000/'), 'localhost');
  for (const address of ['chrome://newtab/', 'file:///Users/me/taxes.pdf', 'about:blank', 'not a url', '', undefined]) {
    assert.equal(siteName(address), null);
  }
});

test('late-night work counts toward the day before', () => {
  assert.equal(currentDate(new Date(2027, 0, 1, 3, 59), '04:00'), '2026-12-31');
  assert.equal(currentDate(new Date(2027, 0, 1, 4, 0), '04:00'), '2027-01-01');
});

test('days are the right length when the clocks change', () => {
  const hours = (date) => {
    const { start, end } = dayRange(date, '00:00');
    return (end - start) / 3_600_000;
  };
  assert.equal(hours('2026-12-31'), 24);
  assert.equal(hours('2026-03-08'), 23);
  assert.equal(hours('2026-11-01'), 25);
});
