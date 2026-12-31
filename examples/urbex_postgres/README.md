# PostgreSQL

Size and growth of each database, connections, transactions, deadlocks.

## Install

1. Create a read-only account with `setup/postgres.sql`.
2. In urbex, Databases tab, create the connection `postgres_monitor` (database `postgres`). Over a
   network you do not trust, go through an SSH tunnel.
3. Install the app and restart urbex, which creates the index `postgres`.

One alert comes with it: a transaction left open over 5 minutes.

## Known limits

- Statements and their cost are not collected.
- Tried on PostgreSQL 16.
