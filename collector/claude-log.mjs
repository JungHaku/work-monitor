// Reads what was asked of Claude Code from the logs it keeps on this computer.
//
// The logs can be gigabytes, so each run only reads what was added since the last one.
// Chats on claude.ai and in the Claude app's Chat tab aren't in these logs.

import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { removeSecrets } from './private.mjs';

const LOGS = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
const MAX_PROMPT = 500;
const LONGEST_PAUSE = 5 * 60_000; // between two of Claude's steps, as part of the same work
const MINUTES = 25 * 60; // the longest day, when the clocks go back

export const emptyDay = () => ({ prompts: [], tools: {}, folders: {}, minutes: '0'.repeat(MINUTES) });

async function* linesFrom(file, start) {
  let parts = [];
  let offset = start;
  for await (let chunk of createReadStream(file, { start, highWaterMark: 1 << 20 })) {
    for (let end = chunk.indexOf(10); end >= 0; end = chunk.indexOf(10)) {
      parts.push(chunk.subarray(0, end));
      const line = parts.length === 1 ? parts[0] : Buffer.concat(parts);
      offset += line.length + 1;
      yield { line, offset };
      parts = [];
      chunk = chunk.subarray(end + 1);
    }
    if (chunk.length > 0) parts.push(chunk);
  }
}

function textOf(content) {
  const text = typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join(' ');
  return removeSecrets(text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>|\[Image[^\]]*\]/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROMPT);
}

/** A message someone typed, whether it started a turn or was sent while Claude was working. */
function promptIn(entry) {
  if (entry.isSidechain || entry.isMeta) return null;
  if (entry.type === 'user' && entry.origin?.kind === 'human') {
    return { id: entry.uuid, text: textOf(entry.message?.content) };
  }
  const queued = entry.type === 'attachment' ? entry.attachment : null;
  if (queued?.type === 'queued_command' && queued.origin?.kind === 'human') {
    return { id: queued.source_uuid ?? entry.uuid, text: textOf(queued.prompt) };
  }
  return null;
}

function markMinutes(day, from, to) {
  const first = Math.floor((from - day.start) / 60_000);
  const last = Math.floor((to - day.start) / 60_000);
  const { minutes } = day.claude;
  day.claude.minutes = minutes.slice(0, first) + '1'.repeat(last - first + 1) + minutes.slice(last + 1);
}

function addEntry(entry, file, days, titles) {
  if (entry.type === 'custom-title') {
    titles[entry.sessionId] = textOf(entry.customTitle);
    return;
  }
  const time = Date.parse(entry.timestamp);
  const day = days.find(({ start, end }) => time >= start && time < end);
  if (!day) return;
  const session = entry.sessionId;

  const prompt = promptIn(entry);
  if (prompt?.text && !day.claude.prompts.some(({ id }) => id === prompt.id)) {
    day.claude.prompts.push({ ...prompt, at: time, session });
    day.claude.folders[session] = basename(entry.cwd ?? '');
  }
  if (entry.type !== 'assistant') return;

  // A copied session repeats old steps, so tools are kept by id to count each once.
  for (const part of entry.message?.content ?? []) {
    if (part.type !== 'tool_use') continue;
    const isAgent = part.name === 'Agent' || part.name === 'Task';
    day.claude.tools[part.id] = isAgent ? `agent:${part.input?.subagent_type ?? 'general-purpose'}` : part.name;
  }
  const continues = file.last >= day.start && time >= file.last && time - file.last <= LONGEST_PAUSE;
  markMinutes(day, continues ? file.last : time, time);
  file.last = time;
}

/**
 * Adds everything new in the logs to days ([{ start, end, claude }], in order).
 * log is { files, titles } and remembers how far each file was read.
 */
export async function readClaudeLogs(days, log) {
  const names = await readdir(LOGS, { recursive: true }).catch(() => []);
  for (const name of names.filter((path) => path.endsWith('.jsonl'))) {
    const path = join(LOGS, name);
    const { size, mtimeMs } = await stat(path);
    const file = log.files[name] ?? { offset: 0, last: 0 };
    if (mtimeMs < days[0].start || size <= file.offset) continue;
    for await (const { line, offset } of linesFrom(path, file.offset)) {
      file.offset = offset;
      // Most of a log is tool output and images. Only parse the few lines that matter.
      const isUseful =
        line.includes('"type":"assistant"') || line.includes('"origin":{"kind":"human"') || line.includes('"type":"custom-title"');
      if (!isUseful) continue;
      try {
        addEntry(JSON.parse(line), file, days, log.titles);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    }
    log.files[name] = file;
  }
}
