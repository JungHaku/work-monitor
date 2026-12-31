# work-monitor

A tool that logs our own computer use so we can keep track of our work and productivity.

Status: the daily totals script works. The webapp and uploading aren't built yet.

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

The repo is private, so sign in with the GitHub account that was invited. If the command won't let you sign in, use [GitHub Desktop](https://desktop.github.com/) instead.

## Daily totals

`collector/daily-totals.mjs` adds up one day of your computer use per app and website. Run it from the `work-monitor` folder:

```bash
node collector/daily-totals.mjs
```

Add a date for a past day, such as `node collector/daily-totals.mjs 2026-12-31`.

- Totals are saved to `data/<date>.json` on your own computer. Nothing is uploaded.
- Only app names, website names and time are saved, never window titles or full addresses. Sites in private windows aren't named.
- A day runs from 4am to 4am, like ActivityWatch's own dashboard, so late nights count toward the day before.
- Idle time and the lock screen aren't counted.
- On a Mac, Chrome websites work right away. If sites are missing, add ActivityWatch's [browser extension](https://docs.activitywatch.net/en/latest/getting-started.html).

To run the tests: `node --test collector/`

## Ground rules

- Each person's logs stay on their own computer. Never commit them: they can contain private messages, passwords and browsing history. `.gitignore` already skips the usual log and data files.
- Keep API keys in `.env`, which is also ignored.
