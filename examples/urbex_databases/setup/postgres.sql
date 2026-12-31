-- Run as a superuser. Change the password first.
CREATE ROLE urbex_mon LOGIN PASSWORD '<change me>';
GRANT pg_monitor TO urbex_mon;
