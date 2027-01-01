# work-monitor

A tool that logs our own computer use so we can keep track of our work and productivity.

Status: everything works on a Mac. On Windows, automatic uploads aren't built yet and the rest isn't tested.

## Set up your computer

1. Install [ActivityWatch](https://activitywatch.net/downloads/). It does the recording, and its data stays on your computer.
   - Mac: pick the `.dmg` for your chip (Apple menu > About This Mac). Open it once, then allow it under System Settings > Privacy & Security > Accessibility.
   - Windows: pick the setup `.exe`. Windows may warn you because the installer isn't signed. Only continue if you got it from the link above.
2. On Windows, click the ActivityWatch icon in the taskbar and turn on "Start at login". On a Mac, the installer below takes care of it. Leave sync off.
3. Install [Node.js](https://nodejs.org/) 24 or newer.
4. Download this repo:

```bash
git clone https://github.com/JungHaku/work-monitor.git
```

Anyone can download it. To push changes, sign in with the GitHub account that was invited.

## Daily totals

`collector/daily-totals.mjs` adds up one day of your computer use per app and website. Run it from the `work-monitor` folder:

```bash
node collector/daily-totals.mjs
```

Add a date for a past day, such as `node collector/daily-totals.mjs 2026-12-31`.

- Today's totals are saved to `data/<date>.json` on your own computer. Nothing is uploaded unless you add `--upload`.
- Only app names, website names, time, and when you were active are saved, never window titles or full addresses. Sites in private windows aren't named.
- A day runs from 4am to 4am, like ActivityWatch's own dashboard, so late nights count toward the day before.
- Idle time and the lock screen aren't counted.
- On a Mac, Chrome websites work right away. If sites are missing, add ActivityWatch's [browser extension](https://docs.activitywatch.net/en/latest/getting-started.html).

## Webapp

Two pages, "haku logs" and "sohei logs", plus a Status page, behind one shared password. Each person's page shows a day's journal entry, active time, when that person was active, apps and sites, plus the last 14 days. Both people see both pages.

To run it on your own computer, copy `.env.example` to `.env.local`, fill it in, then:

```bash
npm install
npm run dev
```

Without a database, it keeps its data in `data/webapp/`, which git ignores.

## Uploading

Create a file named `.env.collector` in this folder with the webapp's address and your own upload key:

```
WORK_MONITOR_URL=https://the-webapp-address
WORK_MONITOR_KEY=your-upload-key
```

Each key can only write to its owner's page.

On a Mac, this turns on everything that happens by itself:

```bash
sh collector/install-mac.sh
```

Run it again after updating the scripts. Add `--remove` to turn it all off.

On Windows, automatic uploads aren't built yet. Send totals by hand with `node collector/daily-totals.mjs --upload`.

## What happens by itself

- ActivityWatch starts when you log in. If you quit it, it stays closed until you open it or log in again, so quitting it is how you pause tracking.
- Every 5 minutes, your computer sends its latest totals, plus any of the last 7 days that weren't sent after they ended.
- While you're active, Claude rewrites today's summary about every half hour, after at least 10 new active minutes.
- From 10am California time, Claude writes the finished entry for the day before on both pages. This runs on the one computer that has `.env.journal`.
- Open pages refresh themselves every minute.

If a computer is asleep or offline, it catches up when it's back.

Claude runs on each person's own computer with their own Claude subscription. It only gets the time per app and site. To turn it on, install [Claude Code](https://claude.com/claude-code), then sign in:

```bash
claude auth login
```

Until you do, everything except the summaries still works.

## Status page

Shows whether each computer is sending, recording and able to write summaries, and how to fix what isn't. For this, each computer also sends whether ActivityWatch is recording, whether it starts at login, and whether Claude is signed in.

## Summarize today

The "Summarize today" button is for when you don't want to wait for the next automatic summary. It works on a Mac, on the computer that page belongs to. The first time, your browser asks to open Summarize Today. Allow it.

You can also open Summarize Today from Spotlight. On Windows, run `node collector/summarize.mjs` instead (not tested there yet).

## Tests

```bash
npm test
```

## Ground rules

- The full logs stay on each person's own computer. Only the daily totals and the times of active stretches are uploaded.
- Never commit logs or totals. This repo is public, and logs can contain private messages and browsing history. `.gitignore` already skips the usual log and data files.
- Keep API keys in `.env`, which is also ignored.
