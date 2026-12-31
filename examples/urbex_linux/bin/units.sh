#!/bin/sh
# One line per systemd unit that failed; nothing when all is well.
systemctl --failed --plain --no-legend --no-pager | while read -r unit _; do
  echo "$(date -Iseconds) unit=\"$unit\" state=\"failed\""
done
