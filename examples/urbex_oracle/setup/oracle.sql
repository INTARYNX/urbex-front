-- Run as SYSDBA in the pluggable database to watch. Change the password first.
CREATE USER urbex_mon IDENTIFIED BY "<change me>";
GRANT CREATE SESSION, SELECT_CATALOG_ROLE TO urbex_mon;
-- Only with APEX.
GRANT APEX_ADMINISTRATOR_READ_ROLE TO urbex_mon;
