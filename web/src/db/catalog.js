// Tables et colonnes d'une base, lues dans son catalogue par `dbxquery` : chacun voit ce que le compte de la connexion peut lire.
import * as splunk from '../splunk.js';
import { dbxquery } from './input.js';

const text = (value) => `'${value.replaceAll("'", "''")}'`;
// ClickHouse lit aussi les `\` d'un texte et d'un nom entre accents graves.
const escaped = (value, mark) => value.replaceAll('\\', '\\\\').replaceAll(mark, `\\${mark}`);
const backquoted = (column) => `concat('\`', replaceAll(replaceAll(${column}, '\\\\', '\\\\\\\\'), '\`', '\\\\\`'), '\`')`;

// `full_name` et `quoted` portent déjà les guillemets que demande la base.
const CATALOGS = {
  postgres: {
    tables: `SELECT n.nspname::text AS schema_name, c.relname::text AS table_name, CASE WHEN c.relkind IN ('v', 'm') THEN 'view' ELSE 'table' END AS kind,
quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS full_name, c.reltuples::bigint AS row_count
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p', 'f', 'v', 'm') AND NOT c.relispartition AND n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'
AND has_schema_privilege(n.oid, 'USAGE') AND has_any_column_privilege(c.oid, 'SELECT') ORDER BY 1, 2`,
    columns: (table) => `SELECT a.attname::text AS column_name, format_type(a.atttypid, a.atttypmod) AS type_name, CASE WHEN a.attnotnull THEN 0 ELSE 1 END AS nullable,
CASE WHEN EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = a.attrelid AND i.indisprimary AND a.attnum = ANY(i.indkey)) THEN 1 ELSE 0 END AS primary_key,
quote_ident(a.attname) AS quoted
FROM pg_attribute a WHERE a.attrelid = ${text(table)}::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`,
  },
  mssql: {
    tables: `SELECT s.name AS schema_name, o.name AS table_name, CASE WHEN o.type = 'V' THEN 'view' ELSE 'table' END AS kind,
QUOTENAME(s.name) + '.' + QUOTENAME(o.name) AS full_name,
(SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = o.object_id AND p.index_id IN (0, 1)) AS row_count
FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id
WHERE o.type IN ('U', 'V') AND o.is_ms_shipped = 0 AND HAS_PERMS_BY_NAME(QUOTENAME(s.name) + '.' + QUOTENAME(o.name), 'OBJECT', 'SELECT') = 1 ORDER BY s.name, o.name`,
    columns: (table) => `SELECT c.name AS column_name, TYPE_NAME(c.user_type_id) AS type_name, CAST(c.is_nullable AS int) AS nullable,
CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns k JOIN sys.indexes i ON i.object_id = k.object_id AND i.index_id = k.index_id WHERE i.is_primary_key = 1 AND k.object_id = c.object_id AND k.column_id = c.column_id) THEN 1 ELSE 0 END AS primary_key,
QUOTENAME(c.name) AS quoted
FROM sys.columns c WHERE c.object_id = OBJECT_ID(N${text(table)}) ORDER BY c.column_id`,
  },
  clickhouse: {
    tables: `SELECT database AS schema_name, name AS table_name, if(engine LIKE '%View', 'view', 'table') AS kind,
concat(${backquoted('database')}, '.', ${backquoted('name')}) AS full_name, total_rows AS row_count
FROM system.tables WHERE database NOT IN ('system', 'information_schema', 'INFORMATION_SCHEMA') AND NOT is_temporary ORDER BY database, name`,
    // La clé primaire de ClickHouse n'est pas unique : aucune colonne n'est donnée comme clé.
    columns: (table) => `SELECT name AS column_name, type AS type_name, toInt32(startsWith(type, 'Nullable(') OR startsWith(type, 'LowCardinality(Nullable(')) AS nullable,
0 AS primary_key, ${backquoted('name')} AS quoted
FROM system.columns WHERE concat(${backquoted('database')}, '.', ${backquoted('table')}) = '${escaped(table, "'")}' ORDER BY position`,
  },
  oracle: {
    tables: `SELECT owner AS "schema_name", table_name AS "table_name", kind AS "kind", '"' || owner || '"."' || table_name || '"' AS "full_name", num_rows AS "row_count"
FROM (SELECT owner, table_name, 'table' AS kind, num_rows FROM all_tables WHERE nested = 'NO' AND secondary = 'N' AND dropped = 'NO' AND NVL(iot_type, 'IOT') = 'IOT'
UNION ALL SELECT owner, view_name, 'view', NULL FROM all_views)
WHERE owner NOT IN (SELECT username FROM all_users WHERE oracle_maintained = 'Y') ORDER BY owner, table_name`,
    columns: (_, { schema, name }) => `SELECT c.column_name AS "column_name", c.data_type || CASE WHEN c.data_type = 'NUMBER' AND c.data_scale = 0 THEN '(' || NVL(c.data_precision, 38) || ')'
WHEN c.data_type = 'NUMBER' AND c.data_precision IS NOT NULL THEN '(' || c.data_precision || ',' || c.data_scale || ')'
WHEN c.data_type LIKE '%CHAR%' THEN '(' || c.char_length || ')' END AS "type_name", CASE c.nullable WHEN 'Y' THEN 1 ELSE 0 END AS "nullable",
CASE WHEN EXISTS (SELECT 1 FROM all_constraints p JOIN all_cons_columns k ON k.owner = p.owner AND k.constraint_name = p.constraint_name
WHERE p.constraint_type = 'P' AND p.owner = c.owner AND p.table_name = c.table_name AND k.column_name = c.column_name) THEN 1 ELSE 0 END AS "primary_key",
'"' || c.column_name || '"' AS "quoted"
FROM all_tab_columns c WHERE c.owner = ${text(schema)} AND c.table_name = ${text(name)} ORDER BY c.column_id`,
  },
};
CATALOGS.oracle_service = CATALOGS.oracle;
const catalog = (connection) => CATALOGS[connection.connection_type] ?? CATALOGS.mssql;

/** Port qu'urbex prend quand la connexion n'en dit pas. */
const PORTS = { postgres: [5432, 5432], clickhouse: [8123, 8443], oracle: [1521, 2484], oracle_service: [1521, 2484] };
export const defaultPort = (type, ssl) => (PORTS[type] ?? [1433, 1433])[ssl ? 1 : 0];

/** Une base en a parfois davantage : la liste le dit. */
export const MOST_TABLES = 5000;

async function rows(connection, query, count, signal) {
  const { sid } = await splunk.runSearch(dbxquery(connection.name, query, { maxrows: count }), { earliest: '0', latest: 'now' }, { signal });
  return splunk.getResults(sid, count, signal);
}

export const listTables = async (connection, signal) =>
  (await rows(connection, catalog(connection).tables, MOST_TABLES, signal)).rows.map((r) => ({
    schema: r.schema_name, name: r.table_name, full: r.full_name, view: r.kind === 'view',
    // PostgreSQL compte -1 tant que la table n'a pas été analysée, et n'estime pas les vues.
    count: r.kind === 'view' || !(Number(r.row_count) >= 0) || r.row_count === undefined ? null : Number(r.row_count),
  }));

export const listColumns = async (connection, table, signal) =>
  (await rows(connection, catalog(connection).columns(table.full, table), 2000, signal)).rows.map((r) => ({
    name: r.column_name, type: r.type_name, quoted: r.quoted, nullable: r.nullable === '1', key: r.primary_key === '1',
  }));

export const firstRows = (connection, table, signal) => rows(connection, `SELECT * FROM ${table.full}`, 10, signal);

/** Recherche sur la table, bornée : la commande suivante la remplace ou l'affine. */
export const tableSearch = (connection, table) => `${dbxquery(connection.name, `SELECT * FROM ${table.full}`)} | head 100`;

/** Formulaire d'une lecture planifiée : les nouvelles lignes si la clé est un seul nombre entier, sinon toutes. */
export function draftRead(connection, table, columns) {
  const keys = columns.filter((c) => c.key);
  const grows = keys.length === 1 && /^((big|small|tiny)?int(eger)?|number(\(\d+\))?)$/i.test(keys[0].type);
  const plain = (t) => t.normalize('NFD').replace(/[^\w.-]+/g, '_').replace(/^[._]+|_+$/g, '');
  return {
    connection: connection.name,
    name: plain(table.name),
    sourcetype: `${connection.name}:${plain(table.name)}`,
    rising: grows,
    column: grows ? keys[0].name : '',
    query: `SELECT * FROM ${table.full}${grows ? ` WHERE ${keys[0].quoted} > ? ORDER BY ${keys[0].quoted}` : ''}`,
  };
}
