# Databases Health

Oracle and PostgreSQL: how full, how fast it grows, who is there, and whether the backups are fresh.

## Install

1. Create a read-only account on each database: `setup/oracle.sql`, `setup/postgres.sql`.
2. In urbex, Databases tab, create the connections `oracle_monitor` (type Oracle service name)
   and `postgres_monitor` (database `postgres`). Over a network you do not trust, go through
   an SSH tunnel.
3. Install the app and restart urbex, which creates the index `databases`.

The script `bin/backups.sh` must run on the server: installed on the urbex of that server, or
on its forwarder, as a user who can read the backup folders. It reads names, dates and sizes.

Three alerts come with it: a tablespace over 80 %, Oracle data files over 10 GB, a backup older
than 26 hours. They show in the Alerts tab; they send nothing until you add an action.

## Known limits

- A backup that is recent is not a backup that restores: nothing here tries to.
- The ORA- errors of the alert log are not collected.
- Oracle Free counts user data, a little less than the size of the data files shown.
- Tried on Oracle 26ai Free and PostgreSQL 16.
