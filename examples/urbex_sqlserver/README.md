# SQL Server Monitor

What SQL Server is doing right now, and what it was doing at any second before.

It needs **urbex**: the inputs store what cumulative counters gained between two reads
(`delta_columns`), which DB Connect cannot do.

## Install

1. On each SQL Server (2016 or later), run `setup/monitor.sql` as a sysadmin, after changing the
   password. It creates a login that can only read server state, and a small event session for what
   ends between two samples.
2. In urbex, create the connection `mssql_monitor` with that login (Databases tab), database `master`.
3. Install the app and restart urbex, which creates the index `mssql`.

The inputs run as soon as the app is installed. For a second server, copy the inputs under other
names with another `connection`; every event carries the name of its `instance`.

## Now

The page `now` stores nothing: each refresh, every 5 s, asks SQL Server through `dbxquery` who is
blocked and who is at work. Click a value of a row to draw the plan that session is running, with
the rows it has read so far. Whoever opens the page needs the right to use the connection (roles
`admin`, `db_connect_admin` and `db_connect_user` by default).

## What is collected

| Source type | Every | Content |
|---|---|---|
| `mssql:request` | 1 s | sessions at work, idle sessions that block others, their statement |
| `mssql:cpu` | 1 s | CPU used by SQL Server |
| `mssql:wait`, `mssql:rate` | 5 s | waits, batches, transactions, page reads |
| `mssql:file`, `mssql:gauge` | 10 s | latency of each file, memory, log space |
| `mssql:query` | 15 s | cost of each statement and plan |
| `mssql:plan` | 60 s | the plans of the 50 costliest statements, stored when they enter that list |
| `mssql:slow`, `mssql:deadlock` | 5 s | batches over 0.5 s, deadlock graphs |

## Known limits

- Statement texts are stored in the index, with the values written in them. Restrict who can read
  the index `mssql` if they are sensitive.
- What a plan did after the last read, just before leaving the cache, is not counted.
- A statement that ran for less than a second may appear in no sample; its cost is still in
  `mssql:query`.
- Tested on SQL Server 2022 only.
