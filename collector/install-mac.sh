#!/bin/sh
# Sets up everything that happens by itself on a Mac:
#   - ActivityWatch starts at login
#   - background.mjs runs every 5 minutes, at low priority
#   - the Summarize Today app, which the webapp's buttons open
# Run it again after updating the scripts or .env.collector.
#
#   sh collector/install-mac.sh            turn it on
#   sh collector/install-mac.sh --remove   turn it off
#
# It runs from a copy in your Library folder, because macOS can block
# background programs from reading the Desktop, Documents and Downloads.
set -eu
umask 077

AGENTS="$HOME/Library/LaunchAgents"
COPY="$HOME/Library/Application Support/work-monitor"
LOG="$HOME/Library/Logs/work-monitor.log"
APP="$HOME/Applications/Summarize Today.app"

stop() {
  launchctl bootout "gui/$(id -u)/$1" 2>/dev/null || true
}

# start <label>, with the rest of the job's settings on standard input
start() {
  plist="$AGENTS/$1.plist"
  cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$1</string>
  <key>RunAtLoad</key><true/>
$(cat)
</dict>
</plist>
PLIST
  plutil -lint -s "$plist"
  # launchd can still be closing the old copy for a moment.
  for attempt in 1 2 3 4 5; do
    launchctl bootstrap "gui/$(id -u)" "$plist" 2>/dev/null && return
    sleep 1
  done
  echo "macOS didn't accept $1. Try again in a minute."
  exit 1
}

stop work-monitor.upload
stop work-monitor.activitywatch
if [ "${1:-}" = --remove ]; then
  rm -f "$AGENTS/work-monitor.upload.plist" "$AGENTS/work-monitor.activitywatch.plist"
  rm -rf "$APP"
  echo "Everything automatic is off. ActivityWatch itself is still installed."
  exit 0
fi

cd "$(dirname "$0")/.."
[ -f .env.collector ] || { echo "Create .env.collector first. The README shows how."; exit 1; }
NODE=$(command -v node) || { echo "Install Node.js first."; exit 1; }
CLAUDE=$(command -v claude || true)
# Background programs don't get the Terminal's search path, so list where Node and Claude can be.
SEARCH="$(dirname "$NODE"):${CLAUDE:+$(dirname "$CLAUDE"):}$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

mkdir -p "$COPY/collector" "$COPY/journal" "$AGENTS" "$HOME/Applications"
for file in advice background claude claude-log daily-totals details private show-details state summarize webapp; do
  cp "collector/$file.mjs" "$COPY/collector/"
done
cp journal/journal.mjs "$COPY/journal/"
cp .env.collector "$COPY/"
if [ -f .env.journal ]; then cp .env.journal "$COPY/"; fi

open -g -a ActivityWatch || { echo "Install ActivityWatch first. The README shows how."; exit 1; }
start work-monitor.activitywatch <<JOB
  <key>ProgramArguments</key>
  <array><string>/usr/bin/open</string><string>-g</string><string>-a</string><string>ActivityWatch</string></array>
JOB
echo "ActivityWatch starts when you log in."

start work-monitor.upload <<JOB
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>$COPY/collector/background.mjs</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$SEARCH</string></dict>
  <key>StartInterval</key><integer>300</integer>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
JOB
echo "Your page updates every 5 minutes. Problems go to $LOG"

rm -f "$COPY/summarize.sh" # its name before it could run more than one script
cat > "$COPY/run.sh" <<RUNNER
export PATH="$SEARCH"
cd "$COPY"
script=\$1
shift
exec node "collector/\$script.mjs" "\$@"
RUNNER

rm -rf "$APP"
osacompile -o "$APP" collector/summarize.applescript
INFO="$APP/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string work-monitor.summarize "$INFO"
plutil -replace LSUIElement -bool true "$INFO"
plutil -replace CFBundleURLTypes -json '[{"CFBundleURLName":"work-monitor","CFBundleURLSchemes":["work-monitor"]}]' "$INFO"
codesign --force --sign - "$APP" 2>/dev/null
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"
echo "The Summarize Today app is in $HOME/Applications."

if [ -z "$CLAUDE" ]; then
  echo "For summaries, install Claude Code (https://claude.com/claude-code), then run: claude auth login"
elif ! claude auth status >/dev/null 2>&1; then
  echo "For summaries, sign in with your Claude subscription: claude auth login"
fi
