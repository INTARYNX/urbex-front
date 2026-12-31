#!/bin/sh
# One line per Let's Encrypt certificate, with the days it has left.
now=$(date +%s)
for f in /etc/letsencrypt/live/*/cert.pem; do
  [ -r "$f" ] || continue
  end=$(openssl x509 -enddate -noout -in "$f" | cut -d= -f2)
  end_s=$(date -d "$end" +%s)
  echo "$(date -Iseconds) certificate=\"$(basename "$(dirname "$f")")\" days_left=$(( (end_s - now) / 86400 )) not_after=\"$(date -d "$end" +%F)\""
done
