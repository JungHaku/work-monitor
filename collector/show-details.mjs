// Opens a page with your private details: the prompts and videos of the last 8 days.
// The page is a file on this computer and isn't uploaded anywhere.
//
//   node collector/show-details.mjs

import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DATA_DIR, formatDuration } from './daily-totals.mjs';
import { collectDetails } from './details.mjs';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text) => String(text).replace(/[&<>"]/g, (character) => ESCAPES[character]);
const clock = (time) => new Date(time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function countBy(items) {
  const counts = Map.groupBy(items, (item) => item);
  return [...counts].map(([name, { length }]) => ({ name, count: length })).sort((a, b) => b.count - a.count);
}

const row = (name, value) => `<li><span>${escape(name)}</span><span class="muted">${escape(value)}</span></li>`;

function dayHtml({ start, claude, videos, titles }, isOpen) {
  const sessions = [...Map.groupBy(claude.prompts, ({ session }) => session)].sort((a, b) => b[1].at(-1).at - a[1].at(-1).at);
  const tools = Object.values(claude.tools);
  const agents = countBy(tools.filter((name) => name.startsWith('agent:')).map((name) => name.slice(6)));
  const others = countBy(
    tools.filter((name) => !name.startsWith('agent:')).map((name) => name.replace(/^mcp__[0-9a-f-]{36}__/, '').replace(/^mcp__/, '').replaceAll('__', ': ')),
  );
  const heading = new Date(start).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const parts = sessions.map(
    ([session, prompts]) => `<h3>${escape(titles[session] || claude.folders[session] || 'Untitled session')}</h3>
<ol>${prompts.map(({ at, text }) => `<li><time>${clock(at)}</time><p>${escape(text)}</p></li>`).join('')}</ol>`,
  );
  if (videos.length > 0) {
    parts.push(`<h3>YouTube</h3><ul>${videos.map(({ title, seconds }) => row(title, formatDuration(seconds))).join('')}</ul>`);
  }
  if (agents.length > 0) parts.push(`<h3>Helper agents</h3><ul>${agents.map(({ name, count }) => row(name, count)).join('')}</ul>`);
  if (others.length > 0) {
    parts.push(`<h3>Claude’s most used tools</h3><ul>${others.slice(0, 12).map(({ name, count }) => row(name, count)).join('')}</ul>`);
  }
  const summary = `${claude.prompts.length} prompts, ${videos.length} videos`;
  return `<details${isOpen ? ' open' : ''}><summary><h2>${heading}</h2> <span class="muted">${summary}</span></summary>${parts.join('\n')}</details>`;
}

const days = (await collectDetails()).toReversed().filter(({ claude, videos }) => claude.prompts.length > 0 || videos.length > 0);
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Your private details</title>
<style>
:root{color-scheme:light dark;--line:light-dark(#e4e4e4,#333);--muted:light-dark(#666,#9c9c9c)}
body{margin:0 auto;max-width:50rem;padding:2.5rem 1.25rem 4rem;background:light-dark(#fff,#191919);color:light-dark(#191919,#efefef);font:1rem/1.5 system-ui,sans-serif}
h1,h2,h3,p,ol,ul{margin:0;padding:0;list-style:none}h1{font-size:1.5rem}h2{display:inline;font-size:1.125rem}h3{margin:1.75rem 0 .5rem;font-size:.9375rem}
.muted,time{color:var(--muted)}details{margin-top:1.5rem;padding-bottom:1.5rem;border-bottom:1px solid var(--line)}summary{cursor:pointer}
li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1rem;padding:.375rem 0;overflow-wrap:anywhere}ol li{grid-template-columns:5rem minmax(0,1fr)}time{font-variant-numeric:tabular-nums}
</style></head><body>
<h1>Your private details</h1>
<p class="muted">Only on this computer. Long prompts are cut short, and anything that looks like a password or key is removed.</p>
${days.map((day, i) => dayHtml(day, i === 0)).join('\n') || '<p>Nothing yet.</p>'}
</body></html>
`;
const file = join(DATA_DIR, 'details.html');
await writeFile(file, html, { mode: 0o600 });
if (process.platform === 'darwin') await promisify(execFile)('open', [file]);
else console.log(file);
