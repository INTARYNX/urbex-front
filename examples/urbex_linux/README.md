# Linux Server

What is wrong on a Linux server, without knowing where each thing is logged.

| Page | Shows |
|---|---|
| overview | failed services, expired certificates, share of robots in the web traffic, bans |
| web | who asks, what is asked most, what scanners look for |
| ssh | bans of fail2ban, accounts tried, logins that succeeded |

## Install

Install the app on the urbex of the server, or on its forwarder, and restart. It reads
`/var/log/nginx/*access*.log`, `/var/log/secure` and `/var/log/fail2ban.log`, and runs two
scripts of `bin/`, which only read: `certificates.sh` (Let's Encrypt certificates, every hour)
and `units.sh` (failed systemd units, every 5 minutes). urbex needs the right to read these.

## Known limits

- The logs hold IP addresses, account names and page addresses, sometimes with a session
  number. Restrict who can read the index `linux`.
- The default nginx format does not say which site was asked.
- Robots are recognized from the name they give themselves.
- The paths are those of AlmaLinux, Rocky and RHEL. Tried on logs copied from AlmaLinux 10, not
  yet installed on a server.
