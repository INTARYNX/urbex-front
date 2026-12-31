# Oracle

How full the database is, how fast it grows, who is at work, and who signs in to APEX.

## Install

1. In the pluggable database to watch, create a read-only account with `setup/oracle.sql`.
2. In urbex, Databases tab, create the connection `oracle_monitor` (type Oracle service name).
   Set the time zone of the connection to UTC, so that dates fall in the right place.
   Over a network you do not trust, go through an SSH tunnel.
3. Install the app and restart urbex, which creates the index `oracle`.

Two alerts come with it: a tablespace over 80 %, data files over 10 GB. They show in the Alerts
tab; they send nothing until you add an action. Without APEX, turn off the input
`oracle_apex_signins`.

## Known limits

- The ORA- errors of the alert log are not collected.
- Oracle Free counts user data, a little less than the size of the data files shown.
- Tried on Oracle 26ai Free.
