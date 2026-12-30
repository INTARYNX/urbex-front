// Machines that send their data, and settings to copy to connect one.
// The server writes this line for each connection every 30 s; through the HTTP collector, urbex-forwarder sends the same. For Splunk, it is a "uf" of which only `build` differs.
export const SENDERS = `search index=_internal sourcetype=splunkd group=tcpin_connections fwdType=* | eval fwdType=if(build="urbex", "urbex", fwdType) | stats latest(_time) as last latest(hostname) as hostname latest(sourceIp) as ip latest(fwdType) as type latest(version) as version latest(os) as os latest(arch) as arch latest(ssl) as ssl sum(kb) as kb by guid`;

/** Without news for this long, a machine is said silent: three missed lines, and the writing margin. */
const SILENCE = 120;

/** Rows of the search: the silent ones first, then by name. */
export const senders = (rows, now) =>
  rows
    .map((r) => ({ ...r, last: Number(r.last), mb: Number(r.kb) / 1024 || 0, silent: now - Number(r.last) > SILENCE }))
    .sort((a, b) => b.silent - a.silent || a.hostname.localeCompare(b.hostname));

const stanza = (name, keys) => [`[${name}]`, ...Object.entries(keys).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k} = ${v}`)].join('\n');
const bracket = (host) => (host.includes(':') && !host.startsWith('[') ? `[${host}]` : host);

/**
 * Files to put in the machine's `etc/system/local`.
 * `kind`: `urbex` (HTTP collector and token) or `splunk` (forwarder receiving port).
 */
export function setup({ kind, host, port, ssl, token, verify, path, index, sourcetype }) {
  const server = `${bracket(host.trim())}:${port}`;
  const outputs = kind === 'urbex'
    ? stanza('httpout', { httpEventCollectorToken: token, uri: `${ssl ? 'https' : 'http'}://${server}`, ...(ssl && (verify ? { sslRootCAPath: '$SPLUNK_HOME/etc/auth/indexer.pem' } : { sslVerifyServerCert: 'false' })) })
    : `${stanza('tcpout', { defaultGroup: 'indexers' })}\n\n${stanza('tcpout:indexers', { server, useACK: 'true' })}`;
  return { outputs: `${outputs}\n`, inputs: `${stanza(`monitor://${path.trim()}`, { index, sourcetype: sourcetype.trim() })}\n` };
}
