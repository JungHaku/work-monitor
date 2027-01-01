# work-monitor

A tool that logs our own computer use so we can keep track of our work and productivity.

Status: the daily totals script, the webapp, the journal and the "Summarize today" button work on a Mac. Windows isn't tested yet.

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
- Only app names, website names, time, and when you were active are saved, never window titles or full addresses. Sites in private windows aren't named.
- A day runs from 4am to 4am, like ActivityWatch's own dashboard, so late nights count toward the day before.
- Idle time and the lock screen aren't counted.
- On a Mac, Chrome websites work right away. If sites are missing, add ActivityWatch's [browser extension](https://docs.activitywatch.net/en/latest/getting-started.html).

## Webapp

Two pages, "haku logs" and "sohei logs", behind one shared password. Each shows a day's journal entry, active time, when that person was active, apps and sites, plus the last 14 days. Both people see both pages.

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

This also installs the app for the "Summarize today" button below. Run it again after updating the scripts. Add `--remove` to turn both off.

## Summarize today

The "Summarize today" button on your page sends your latest totals, then has Claude write today's entry from them. Claude runs on your own computer with your own Claude subscription. It only gets app names, site names and time.

On a Mac:

1. Set up uploading, above, including `sh collector/install-mac.sh`.
2. Install [Claude Code](https://claude.com/claude-code), then sign in with your Claude subscription:

```bash
claude auth login
```

3. Press the button on your page. The first time, your browser asks to open Summarize Today. Allow it.

You can also open Summarize Today from Spotlight, or drag it to the Dock from the Applications folder inside your home folder.

On Windows the button doesn't work yet. After the same sign-in, run this instead (not tested on Windows yet):

```bash
node collector/summarize.mjs
```

The button only works on the computer that page belongs to.

## Journal

Every day at 10am California time, Claude writes an entry for the day before on each page. It replaces anything "Summarize today" wrote for that day. It only sees the time per app and site. `journal/journal.mjs` is how it reads them and saves the entries.

## Tests

```bash
npm test
```

## Ground rules

- The full logs stay on each person's own computer. Only the daily totals and the times of active stretches are uploaded.
- Never commit logs or totals. This repo is public, and logs can contain private messages and browsing history. `.gitignore` already skips the usual log and data files.
- Keep API keys in `.env`, which is also ignored.
