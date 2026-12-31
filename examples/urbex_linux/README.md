# Linux Server

What is wrong on a Linux server, without knowing where each thing is logged.

| Page | Shows |
|---|---|
| overview | failed services, expired certificates, age of the backups, share of robots in the web traffic, bans |
| web | who asks, what is asked most, what scanners look for |
| ssh | bans of fail2ban, accounts tried, logins that succeeded |

## Install

Install the app on the urbex of the server, or on its forwarder, and restart. It reads
`/var/log/nginx/*access*.log`, `/var/log/secure` and `/var/log/fail2ban.log`, and runs two
scripts of `bin/`, which only read: `certificates.sh` (Let's Encrypt certificates, every hour)
`units.sh` (failed systemd units, every 5 minutes) and `backups.sh` (age of the newest file
of each folder under `/opt/backup`, `/var/backups` and `/opt/*_backup`, every hour). urbex needs the right to read these.

The two maps place addresses with `iplocation`, which needs a database that urbex does not ship:
the free [DB-IP country file](https://db-ip.com/db/lite.php) (CC BY 4.0) is enough. Name it in
`etc/system/local/limits.conf`, stanza `[iplocation]`, key `db_path`.

One alert comes with it: a backup older than 26 hours.

## Known limits

- A backup that is recent is not a backup that restores: nothing here tries to.

- The logs hold IP addresses, account names and page addresses, sometimes with a session
  number. Restrict who can read the index `linux`.
- The default nginx format does not say which site was asked.
- Robots are recognized from the name they give themselves.
- The paths are those of AlmaLinux, Rocky and RHEL. Tried on logs copied from AlmaLinux 10, not
  yet installed on a server.
