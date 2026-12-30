-- Run once as a sysadmin on each SQL Server to watch (2016 or later).
-- Change the password first.
USE master;
CREATE LOGIN urbex_monitor WITH PASSWORD = '<change me>', CHECK_POLICY = ON;
GRANT VIEW SERVER STATE TO urbex_monitor;

-- What ends between two samples: every statement slower than 0.5 second.
CREATE EVENT SESSION urbex_monitor ON SERVER
ADD EVENT sqlserver.sql_batch_completed (
    ACTION (sqlserver.client_app_name, sqlserver.client_hostname, sqlserver.database_name,
            sqlserver.query_hash, sqlserver.server_principal_name, sqlserver.session_id)
    WHERE duration >= 500000),
ADD EVENT sqlserver.rpc_completed (
    ACTION (sqlserver.client_app_name, sqlserver.client_hostname, sqlserver.database_name,
            sqlserver.query_hash, sqlserver.server_principal_name, sqlserver.session_id)
    WHERE duration >= 500000),
ADD EVENT sqlserver.xml_deadlock_report
ADD TARGET package0.event_file (SET filename = N'urbex_monitor.xel', max_file_size = 10, max_rollover_files = 4)
WITH (MAX_DISPATCH_LATENCY = 1 SECONDS, EVENT_RETENTION_MODE = ALLOW_SINGLE_EVENT_LOSS, STARTUP_STATE = ON);
ALTER EVENT SESSION urbex_monitor ON SERVER STATE = START;
