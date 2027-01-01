# work-monitor

A tool that logs our own computer use so we can keep track of our work and productivity.

Status: the daily totals script, the webapp and the journal work.

## Set up your computer

1. Install [ActivityWatch](https://activitywatch.net/downloads/). It does the recording, and its data stays on your computer.
   - Mac: pick the `.dmg` for your chip (Apple menu > About This Mac). Open it once, then allow it under System Settings > Privacy & Security > Accessibility.
   - Windows: pick the setup `.exe`. Windows may warn you because the installer isn't signed. Only continue if you got it from the link above.
2. Click the ActivityWatch icon in the menu bar or taskbar and turn on "Start at login". Leave sync off.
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
- Only app names, website names and time are saved, never window titles or full addresses. Sites in private windows aren't named.
- A day runs from 4am to 4am, like ActivityWatch's own dashboard, so late nights count toward the day before.
- Idle time and the lock screen aren't counted.
- On a Mac, Chrome websites work right away. If sites are missing, add ActivityWatch's [browser extension](https://docs.activitywatch.net/en/latest/getting-started.html).

## Webapp

Two pages, "haku logs" and "sohei logs", behind one shared password. Each shows a day's journal entry, active time, apps and sites, plus the last 14 days.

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

Then run `node collector/daily-totals.mjs --upload`. It sends today's totals, plus any of the last 7 days that weren't sent after they ended. Each key can only write to its owner's page.

To do this every 15 minutes on a Mac, at low priority:

```bash
sh collector/install-mac.sh
```

Run it again after updating the script. Add `--remove` to turn it off.

## Journal

Every day at 10am California time, Claude writes an entry for the day before on each page. It only sees the daily totals. `journal/journal.mjs` is how it reads them and saves the entries.

## Tests

```bash
npm test
```

## Ground rules

- The full logs stay on each person's own computer. Only the daily totals are uploaded.
- Never commit logs or totals. This repo is public, and logs can contain private messages and browsing history. `.gitignore` already skips the usual log and data files.
- Keep API keys in `.env`, which is also ignored.
