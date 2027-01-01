process.env.TZ = 'America/Los_Angeles';

import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { isQuoting, removeSecrets } from './private.mjs';

const folder = mkdtempSync(join(tmpdir(), 'work-monitor-'));
process.env.CLAUDE_CONFIG_DIR = folder;
const { emptyDay, readClaudeLogs } = await import('./claude-log.mjs');
const { countsFor } = await import('./details.mjs');

const start = new Date(2026, 11, 31, 4).getTime();
const at = (minutes) => new Date(start + minutes * 60_000).toISOString();
const human = { kind: 'human' };
const typed = (id, minutes, text, more = {}) => ({
  type: 'user', uuid: id, timestamp: at(minutes), sessionId: 's1', cwd: '/x/game', origin: human, message: { content: text }, ...more,
});
const step = (minutes, tools = []) => ({
  type: 'assistant', timestamp: at(minutes), sessionId: 's1',
  message: { content: tools.map(([id, name, input]) => ({ type: 'tool_use', id, name, input })) },
});

test('reads typed prompts, agents and working time, and only what is new', async () => {
  mkdirSync(join(folder, 'projects', 'p', 's1', 'subagents'), { recursive: true });
  const file = join(folder, 'projects', 'p', 's1.jsonl');
  const save = (entries) => entries.map((entry) => `${JSON.stringify(entry)}\n`).join('');
  writeFileSync(file, save([
    typed('a', -10, 'yesterday'),
    typed('b', 60, [{ type: 'text', text: 'make the jump higher' }, { type: 'image' }]),
    typed('c', 61, 'not typed', { origin: { kind: 'task-notification' } }),
    typed('d', 61, 'an agent was told this', { isSidechain: true }),
    step(61, [['t1', 'Bash', {}], ['t2', 'Agent', { subagent_type: 'Explore' }]]),
    step(64), // 3 minutes later: same work
    step(74), // 10 minutes later: a new piece of work
    { type: 'attachment', timestamp: at(75), sessionId: 's1', attachment: { type: 'queued_command', source_uuid: 'e', origin: human, prompt: 'also add sound' } },
    { type: 'custom-title', sessionId: 's1', customTitle: 'Jump' },
  ]));
  // A copied session repeats the same entries.
  writeFileSync(join(folder, 'projects', 'p', 's2.jsonl'), save([typed('b', 60, 'make the jump higher'), step(61, [['t2', 'Agent', { subagent_type: 'Explore' }]])]));

  const day = { start, end: start + 86_400_000, claude: emptyDay() };
  const log = { files: {}, titles: {} };
  await readClaudeLogs([day], log);
  assert.deepEqual(day.claude.prompts.map(({ text }) => text), ['make the jump higher', 'also add sound']);
  assert.deepEqual(day.claude.tools, { t1: 'Bash', t2: 'agent:Explore' });
  assert.equal(log.titles.s1, 'Jump');

  const counts = countsFor({ ...day, trackedFrom: 0, videos: [] }, { dayStart: '04:00', stretches: [{ start: '05:00', end: '05:02' }] });
  // Worked in minutes 61-64 and 74; active in minutes 60-62.
  assert.deepEqual(counts, { claude: { prompts: 2, sessions: 1, agents: 1, seconds: 300, awaySeconds: 180 } });

  const { claude } = countsFor({ ...day, trackedFrom: start + 70 * 60_000, videos: [] }, { dayStart: '04:00', stretches: [] });
  assert.equal(claude.awaySeconds, 60); // only minute 74 was tracked

  appendFileSync(file, `${JSON.stringify(typed('f', 90, 'one more'))}\n{"type":"user","origin":{"kind":"human"`); // half-written line
  await readClaudeLogs([day], log);
  assert.equal(day.claude.prompts.length, 3);
  appendFileSync(file, `},"uuid":"g","timestamp":"${at(91)}","sessionId":"s1","message":{"content":"finished line"}}\n`);
  await readClaudeLogs([day], log);
  assert.equal(day.claude.prompts.at(-1).text, 'finished line');
});

test('removes secrets but keeps ordinary text', () => {
  const secrets = [
    'my key is sk-ant-api03-abcdefghijklmnop1234',
    'password: hunter2hunter2',
    'the password is correcthorse',
    'SITE_PASSWORD=abc',
    'mail me at someone@example.com',
    'postgres://user:secretpw@host/db',
    `token ${'a1b2'.repeat(10)}`,
    'card 4242 4242 4242 4242',
  ];
  for (const text of secrets) assert.match(removeSecrets(text), /\[removed\]/, text);
  assert.doesNotMatch(secrets.map(removeSecrets).join(' '), /hunter2|correcthorse|secretpw|abcdefghij|4242|someone@|=abc/);
  const ordinary = 'make the password page blue, 300 boxes, draft_v4 at 48:24 on December 31 2026';
  assert.equal(removeSecrets(ordinary), ordinary);
});

test('spots quotes from prompts and video titles', () => {
  const prompts = ['can you make the red button bigger on the page'];
  assert.equal(isQuoting('They asked to make the red button bigger on it.', prompts, []), true);
  assert.equal(isQuoting('Several requests were about button size.', prompts, []), false);
  assert.equal(isQuoting('Watched How to bake sourdough bread today.', [], ['How To Bake Sourdough Bread at Home']), true);
  assert.equal(isQuoting('Watched Cat Videos twice.', [], ['Cat Videos']), true);
  assert.equal(isQuoting('Watched a cooking video.', [], ['How To Bake Sourdough Bread at Home', 'Bread']), false);
});
