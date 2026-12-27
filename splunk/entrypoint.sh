#!/bin/bash
set -euo pipefail

if [ "${SPLUNK_ACCEPT_LICENSE:-}" != "yes" ]; then
  echo "Licence Splunk non acceptée (SPLUNK_ACCEPT_LICENSE=yes requis)." >&2
  exit 1
fi

# Premier démarrage : compte admin, index de démo et collecte HEC.
if [ ! -f "$SPLUNK_HOME/etc/passwd" ]; then
  : "${SPLUNK_PASSWORD:?mot de passe admin requis (8 caractères minimum)}"
  : "${SPLUNK_HEC_TOKEN:?jeton HEC requis}"

  cat > "$SPLUNK_HOME/etc/system/local/user-seed.conf" <<EOF
[user_info]
USERNAME = admin
PASSWORD = $SPLUNK_PASSWORD
EOF

  app="$SPLUNK_HOME/etc/apps/demo_inputs/local"
  mkdir -p "$app"
  cat > "$app/indexes.conf" <<'EOF'
[demo]
homePath = $SPLUNK_DB/demo/db
coldPath = $SPLUNK_DB/demo/colddb
thawedPath = $SPLUNK_DB/demo/thaweddb
EOF
  cat > "$app/inputs.conf" <<EOF
[http]
disabled = 0
port = 8088
enableSSL = 1

[http://demo]
token = $SPLUNK_HEC_TOKEN
index = demo
disabled = 0
EOF
fi

splunk="$SPLUNK_HOME/bin/splunk"
trap '"$splunk" stop; exit 0' TERM INT

"$splunk" start --accept-license --answer-yes --no-prompt
tail -n 0 -F "$SPLUNK_HOME/var/log/splunk/splunkd.log" &
wait $!
