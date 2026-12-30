// Machines qui envoient leurs données, et réglages à copier pour en raccorder une.
// Le serveur écrit cette ligne pour chaque connexion toutes les 30 s ; par la collecte HTTP, urbex-forwarder envoie la même. Pour Splunk, il est un « uf » dont seul `build` diffère.
export const SENDERS = `search index=_internal sourcetype=splunkd group=tcpin_connections fwdType=* | eval fwdType=if(build="urbex", "urbex", fwdType) | stats latest(_time) as last latest(hostname) as hostname latest(sourceIp) as ip latest(fwdType) as type latest(version) as version latest(os) as os latest(arch) as arch latest(ssl) as ssl sum(kb) as kb by guid`;

/** Sans nouvelle depuis ce délai, une machine est dite silencieuse : trois lignes manquées, et la marge d'écriture. */
const SILENCE = 120;

/** Lignes de la recherche : les silencieuses d'abord, puis par nom. */
export const senders = (rows, now) =>
  rows
    .map((r) => ({ ...r, last: Number(r.last), mb: Number(r.kb) / 1024 || 0, silent: now - Number(r.last) > SILENCE }))
    .sort((a, b) => b.silent - a.silent || a.hostname.localeCompare(b.hostname));

const stanza = (name, keys) => [`[${name}]`, ...Object.entries(keys).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k} = ${v}`)].join('\n');
const bracket = (host) => (host.includes(':') && !host.startsWith('[') ? `[${host}]` : host);

/**
 * Fichiers à poser dans `etc/system/local` de la machine.
 * `kind` : `urbex` (collecte HTTP et jeton) ou `splunk` (port de réception des forwarders).
 */
export function setup({ kind, host, port, ssl, token, verify, path, index, sourcetype }) {
  const server = `${bracket(host.trim())}:${port}`;
  const outputs = kind === 'urbex'
    ? stanza('httpout', { httpEventCollectorToken: token, uri: `${ssl ? 'https' : 'http'}://${server}`, ...(ssl && (verify ? { sslRootCAPath: '$SPLUNK_HOME/etc/auth/indexer.pem' } : { sslVerifyServerCert: 'false' })) })
    : `${stanza('tcpout', { defaultGroup: 'indexers' })}\n\n${stanza('tcpout:indexers', { server, useACK: 'true' })}`;
  return { outputs: `${outputs}\n`, inputs: `${stanza(`monitor://${path.trim()}`, { index, sourcetype: sourcetype.trim() })}\n` };
}
