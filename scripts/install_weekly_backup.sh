#!/bin/bash
# install_weekly_backup.sh — schedule scripts/weekly_backup.sh with launchd.
#
# Runs every Monday at 09:00. If the Mac is asleep then, macOS runs it when
# the Mac wakes; if the Mac was shut down, that week's run is skipped.
# Safe to re-run: it replaces the existing schedule.
#
#   bash scripts/install_weekly_backup.sh            # install / update
#   bash scripts/install_weekly_backup.sh --remove   # uninstall
#   launchctl kickstart gui/$(id -u)/com.yonder.barnboard-backup   # run now
#
# Log: ~/Library/Logs/barnboard-backup.log
#
# macOS won't let a scheduled job read ~/Documents, so this copies what the
# job needs into ~/BarnBoardBackup (outside Documents) and schedules it there:
# weekly_backup.sh, backup_tables.mjs, its own supabase-js, and backup.env
# with just the two values it needs from .env.local (readable only by you).
# Backups land in ~/BarnBoardBackup/backups/. Re-run this after editing
# either script or changing the Supabase keys.

set -eu
LABEL="com.yonder.barnboard-backup"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/barnboard-backup.log"
DEST="$HOME/BarnBoardBackup"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true

if [ "${1:-}" = "--remove" ]; then
  rm -f "$PLIST"
  echo "Removed $LABEL. Backups in $DEST were left alone."
  exit 0
fi

# Self-contained copy outside ~/Documents.
mkdir -p "$DEST/backups"
cp "$REPO/scripts/weekly_backup.sh" "$REPO/scripts/backup_tables.mjs" "$DEST/"
SUPA_VER="$(cd "$REPO" && node -p "require('./package.json').dependencies['@supabase/supabase-js']")"
[ -f "$DEST/package.json" ] || echo '{ "private": true, "type": "module" }' > "$DEST/package.json"
(cd "$DEST" && npm install --silent --no-audit --no-fund "@supabase/supabase-js@$SUPA_VER")
umask 077
grep -E '^(VITE_SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY)=' "$REPO/.env.local" > "$DEST/backup.env"
chmod 600 "$DEST/backup.env"
[ "$(wc -l < "$DEST/backup.env" | tr -d ' ')" = "2" ] || { echo "Couldn't find both keys in .env.local"; exit 1; }

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$DEST/weekly_backup.sh</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Weekday</key>
    <integer>1</integer>
    <key>Hour</key>
    <integer>9</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>$LOG</string>
  <key>StandardErrorPath</key>
  <string>$LOG</string>
</dict>
</plist>
EOF

launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installed $LABEL: every Monday 09:00 from $DEST. Log: $LOG"
