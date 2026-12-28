// Une lecture planifiée : de `db_inputs.conf` au formulaire, et retour.

const isOn = (v) => [true, 1, '1', 'true'].includes(v);

const readStart = (raw) => {
  try {
    return String(JSON.parse(raw).value ?? '');
  } catch {
    return '';
  }
};

export function toForm(conf = {}) {
  return {
    name: conf.name ?? '',
    connection: conf.connection ?? '',
    query: conf.query ?? '',
    rising: conf.mode === 'rising',
    column: conf.tail_rising_column_name ?? '',
    start: conf.name ? readStart(conf.tail_rising_column_init_ckpt_value) : '0',
    interval: conf.interval ?? '3600',
    index: conf.index && conf.index !== 'default' ? conf.index : 'main',
    sourcetype: conf.sourcetype ?? '',
    dated: conf.index_time_mode === 'dbColumn',
    dateColumn: conf.input_timestamp_column_name ?? '',
    dateFormat: conf.input_timestamp_format ?? '',
  };
}

/** Clés à écrire. Celles que l'écran ne montre pas restent dans le fichier. */
export function toConf(form, conf = {}) {
  const values = {
    connection: form.connection,
    query: form.query.trim(),
    mode: form.rising ? 'rising' : 'batch',
    interval: String(form.interval).trim(),
    index: form.index,
    sourcetype: form.sourcetype.trim(),
    index_time_mode: form.dated ? 'dbColumn' : 'current',
  };
  if (!conf.name) values.name = form.name.trim();
  if (form.rising) {
    values.tail_rising_column_name = form.column.trim();
    // Le même départ garde son écriture : le serveur relit tout s'il change.
    const old = conf.tail_rising_column_init_ckpt_value;
    if (!old || readStart(old) !== form.start) values.tail_rising_column_init_ckpt_value = JSON.stringify({ value: form.start });
  }
  if (form.dated) {
    values.input_timestamp_column_name = form.dateColumn.trim();
    if (form.dateFormat.trim() || conf.input_timestamp_format) values.input_timestamp_format = form.dateFormat.trim();
  }
  return values;
}

/** Vrai si l'enregistrement fera relire la base depuis la valeur de départ. */
export function restarts(form, conf) {
  if (!conf?.name || !form.rising) return false;
  const old = toForm(conf);
  return ['connection', 'rising', 'column', 'start'].some((k) => old[k] !== form[k]);
}

export const quote = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** `dbxquery` avec ses options : `params`, `maxrows`. */
export const dbxquery = (connection, query, { params, maxrows } = {}) =>
  `| dbxquery connection=${quote(connection)} query=${quote(query)}${params === undefined ? '' : ` params=${quote(params)}`}${maxrows ? ` maxrows=${maxrows}` : ''}`;

/** Recherche qui montre les premières lignes. */
export function previewSearch({ connection, query, rising, start }, rows = 10) {
  const value = /[,"]/.test(start) ? `"${start.replaceAll('"', '')}"` : start;
  return dbxquery(connection, query.trim(), { params: rising ? value : undefined, maxrows: rows });
}

/** Ses événements : la source est le nom de l'entrée, sauf mention contraire. */
export const eventsSearch = (conf) => `index=${quote(conf.index && conf.index !== 'default' ? conf.index : 'main')} source=${quote(conf.source || conf.name)}`;

export const paused = (conf) => isOn(conf.disabled);
