#!/bin/sh
# Sends this Mac's totals to the webapp every 15 minutes, at low priority, and
# installs the Summarize Today app that the webapp's button opens.
# Run it again after updating the scripts or .env.collector.
#
#   sh collector/install-mac.sh            turn it on
#   sh collector/install-mac.sh --remove   turn it off
#
# It runs from a copy in your Library folder, because macOS can block
# background programs from reading the Desktop, Documents and Downloads.
set -eu
umask 077

LABEL=work-monitor.upload
SERVICE="gui/$(id -u)/$LABEL"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
COPY="$HOME/Library/Application Support/work-monitor"
LOG="$HOME/Library/Logs/work-monitor.log"
APP="$HOME/Applications/Summarize Today.app"

launchctl bootout "$SERVICE" 2>/dev/null || true
if [ "${1:-}" = --remove ]; then
  rm -f "$PLIST"
  rm -rf "$APP"
  echo "Automatic uploads are off, and the Summarize Today app is removed."
  exit 0
fi

cd "$(dirname "$0")/.."
[ -f .env.collector ] || { echo "Create .env.collector first. The README shows how."; exit 1; }
NODE=$(command -v node) || { echo "Install Node.js first."; exit 1; }

mkdir -p "$COPY/collector" "$HOME/Library/LaunchAgents" "$HOME/Applications"
cp collector/daily-totals.mjs collector/summarize.mjs "$COPY/collector/"
cp .env.collector "$COPY/"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$COPY/collector/daily-totals.mjs</string>
    <string>--upload</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>900</integer>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
plutil -lint -s "$PLIST"

# launchd can still be closing the old copy for a moment.
for attempt in 1 2 3 4 5; do
  launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null && break
  [ "$attempt" = 5 ] && { echo "macOS didn't accept the schedule. Try again in a minute."; exit 1; }
  sleep 1
done
echo "Automatic uploads are on, every 15 minutes. Log: $LOG"

# Apps don't get the Terminal's search path, so list where Node and Claude can be.
CLAUDE=$(command -v claude || true)
cat > "$COPY/summarize.sh" <<RUNNER
export PATH="$(dirname "$NODE"):${CLAUDE:+$(dirname "$CLAUDE"):}$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
cd "$COPY"
exec node collector/summarize.mjs "\$@"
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
  echo "To use it, install Claude Code (https://claude.com/claude-code), then run: claude auth login"
elif ! claude auth status >/dev/null 2>&1; then
  echo "To use it, sign in with your Claude subscription: claude auth login"
fi
