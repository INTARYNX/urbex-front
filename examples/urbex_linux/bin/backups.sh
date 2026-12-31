#!/bin/sh
# One line per backup folder: how old its newest file is. A folder of database names under
# /opt/backup, /var/backups, or a folder /opt/*_backup. Reads names, dates and sizes only.
now=$(date +%s)
for dir in /opt/backup/* /opt/*_backup /var/backups/*; do
  [ -d "$dir" ] || continue
  find "$dir" -type f -printf '%T@ %s\n' | sort -rn | head -1 | while read -r at bytes; do
    echo "$(date -Iseconds) backup=\"$dir\" age_hours=$(( (now - ${at%.*}) / 3600 )) bytes=$bytes"
  done
done
