import { formatAgo, formatDate, shiftDate } from './format.ts';
import type { Person } from './people.ts';

const CLAUDE_STATES = ['ready', 'missing', 'signed-out', 'api-billing', 'failing'] as const;

/** What a computer last said about itself. */
export type Health = {
  at: number;
  recording: boolean;
  startsAtLogin: boolean | null; // null if it can't tell
  claude: (typeof CLAUDE_STATES)[number];
};

/** Copies only the agreed fields, like parseTotals. */
export function parseHealth(value: unknown, now = Date.now()): Health | null {
  const { recording, startsAtLogin, claude } = (value ?? {}) as Record<string, unknown>;
  const state = CLAUDE_STATES.find((name) => name === claude);
  if (typeof recording !== 'boolean' || !state) return null;
  if (typeof startsAtLogin !== 'boolean' && startsAtLogin !== null) return null;
  return { at: now, recording, startsAtLogin, claude: state };
}

export type Check = {
  label: string;
  state: 'ok' | 'waiting' | 'attention';
  status: string;
  detail?: string;
};

/** The day the next or latest finished journal entry is for, and whether its time has passed. */
export function journalDay(now = Date.now()): { date: string; isDue: boolean } {
  const [today, time] = new Date(now).toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' }).split(' ');
  return { date: shiftDate(today, -1), isDue: Number(time.slice(0, 2)) >= 10 };
}

const HOUR = 60 * 60_000;

type Facts = {
  health: Health | null;
  summary: { at: number; isFinal: boolean } | null; // for the latest day
  journal: { isWritten: boolean; hasTotals: boolean };
};

export function checksFor(person: Person, { health, summary, journal }: Facts, now = Date.now()): Check[] {
  if (!health) {
    const detail = `Nothing has come in from ${person}’s computer. Follow the setup guide there.`;
    return [{ label: 'Computer', state: 'attention', status: 'Not set up yet', detail }];
  }
  const checks: Check[] = [];

  const quiet = now - health.at;
  const updated = `Updated ${formatAgo(health.at, now)}`;
  if (quiet < HOUR / 3) checks.push({ label: 'Uploads', state: 'ok', status: updated });
  else {
    const detail = 'Nothing since then. The computer may be asleep, off or offline.';
    checks.push({ label: 'Uploads', state: quiet < 72 * HOUR ? 'waiting' : 'attention', status: updated, detail });
  }

  checks.push(
    health.recording
      ? { label: 'Recording', state: 'ok', status: 'Working' }
      : { label: 'Recording', state: 'attention', status: 'Stopped', detail: `Open ActivityWatch on ${person}’s computer.` },
  );
  if (health.startsAtLogin === false) {
    const detail = 'Recording stops after a restart. Run the installer again to fix it.';
    checks.push({ label: 'Starts by itself', state: 'attention', status: 'Off', detail });
  } else if (health.startsAtLogin) checks.push({ label: 'Starts by itself', state: 'ok', status: 'On' });

  const signIn = `Run this in Terminal on ${person}’s computer: claude auth login`;
  const claude: Record<Health['claude'], Omit<Check, 'label'>> = {
    ready: { state: 'ok', status: 'Signed in' },
    missing: { state: 'attention', status: 'Not installed', detail: 'Summaries need Claude Code. The setup guide shows how.' },
    'signed-out': { state: 'attention', status: 'Signed out', detail: signIn },
    'api-billing': { state: 'attention', status: 'Signed in without a subscription', detail: signIn },
    failing: {
      state: 'attention',
      status: 'Couldn’t write the last entry',
      detail: 'It tries again every half hour. The usage limit may be reached.',
    },
  };
  checks.push({ label: 'Claude', ...claude[health.claude] });

  checks.push(
    summary
      ? { label: 'Latest summary', state: 'ok', status: `Written ${formatAgo(summary.at, now)}` }
      : { label: 'Latest summary', state: 'waiting', status: 'Not yet', detail: 'The first one comes after 10 active minutes.' },
  );

  const { date, isDue } = journalDay(now);
  const day = formatDate(date, { month: 'long', day: 'numeric' });
  if (journal.isWritten) checks.push({ label: 'Daily journal', state: 'ok', status: `${day} is written` });
  else if (!journal.hasTotals) checks.push({ label: 'Daily journal', state: 'waiting', status: `Nothing was recorded on ${day}` });
  else {
    const detail = isDue ? 'It gets written once haku’s computer is awake.' : 'Due at 10 AM California time.';
    checks.push({ label: 'Daily journal', state: 'waiting', status: `${day} isn’t written yet`, detail });
  }
  return checks;
}
