// Réglages des fichiers .conf, décrits une fois pour Splunk et pour urbex : mêmes fichiers, mêmes clés.
// Page : `sections` (stanzas uniques) et/ou `list` (stanzas d'un même genre). `only` : urbex, splunk ou windows.
// Une clé absente d'ici se règle quand même, sous « Autres réglages ».
import { tr } from '../i18n.js';

const bool = (key, label, more) => ({ key, label, type: 'bool', ...more });
const number = (key, label, more) => ({ key, label, type: 'number', ...more });
const long = (key, label, more) => ({ key, label, type: 'long', ...more });
const text = (key, label, more) => ({ key, label, ...more });
const select = (key, label, options, more) => ({ key, label, type: 'select', options, ...more });
const from = (key, label, source, more) => ({ key, label, type: 'select', from: source, ...more });

const clustered = (v) => ['manager', 'master', 'peer', 'slave', 'searchhead'].includes(v.mode);
const manages = (v) => ['manager', 'master'].includes(v.mode);
const receiver = [from('index', tr('Index'), 'indexes'), text('sourcetype', tr('Source type'), { hint: tr('Automatic') }), text('host', tr('Host name'), { hint: tr('Server name') })];
const provided = (...types) => (v) => types.includes(v.type);

export const pages = [
  {
    id: 'server', group: tr('Server'), title: tr('General'), restart: true,
    sections: [
      { file: 'server', stanza: 'general', title: tr('Server'), fields: [
        text('serverName', tr('Server name'), { hint: tr('Name of the machine') }),
        text('sessionTimeout', tr('Close idle sessions after'), { hint: '1h', help: tr('30m, 1h, 1d…') }),
      ] },
      { file: 'web', stanza: 'settings', title: tr('Addresses'), fields: [
        text('mgmtHostPort', tr('Management address and port'), { hint: '127.0.0.1:8089', help: tr('This interface talks to this address: change its own settings too.') }),
        number('httpport', tr('Port of Splunk Web'), { only: 'splunk' }),
        bool('enableSplunkWebSSL', tr('Encrypt Splunk Web'), { only: 'splunk' }),
      ] },
      { file: 'server', stanza: 'sslConfig', title: tr('Encryption'), fields: [
        bool('enableSplunkdSSL', tr('Encrypt the management port (TLS)')),
        bool('sslVerifyServerCert', tr('Check the certificates of other servers')),
        text('serverCert', tr('Certificate and key of the server'), { hint: '$SPLUNK_HOME/etc/auth/server.pem', wide: true }),
        text('sslRootCAPath', tr('Authority of the other servers'), { hint: '$SPLUNK_HOME/etc/auth/cacert.pem', wide: true }),
      ] },
      { file: 'limits', stanza: 'iplocation', title: tr('Locating IP addresses'), fields: [
        text('db_path', tr('MMDB database (absolute path)'), { wide: true, help: tr('Used by the iplocation command.') }),
      ] },
    ],
  },
  {
    id: 'signin', group: tr('Server'), title: tr('Sign-in'), signin: true,
    help: tr('Accounts of this server always work. To let in those of an LDAP directory: describe the directory, switch the sign-in to LDAP, then give roles to its groups.'),
    sections: [
      { file: 'authentication', stanza: 'authentication', title: tr('Who may sign in'), fields: [
        select('authType', tr('Accounts'), [['Splunk', tr('Accounts of this server')], ['LDAP', tr('This server, then LDAP')], ['SAML', tr('This server, or a SAML provider')]]),
        text('authSettings', tr('Directories in order, or provider'), { hint: 'corp', when: (v) => ['LDAP', 'SAML'].includes(v.authType), help: tr('Names given to them, separated by commas.') }),
      ] },
    ],
    list: { file: 'authentication', app: 'system', add: tr('New directory'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['host', 'userBaseDN'], match: (n, c) => 'userBaseDN' in c, fields: [
      text('host', tr('Server'), { required: true, hint: 'ldap.example.org' }),
      number('port', tr('Port'), { hint: '389 / 636' }),
      bool('SSLEnabled', tr('Encrypted (LDAPS)')),
      bool('sslVerifyServerCert', tr('Check its certificate'), { when: (v) => v.SSLEnabled === '1', help: tr('By default, urbex checks it and Splunk does not.') }),
      text('sslRootCAPath', tr('Authority of its certificate'), { when: (v) => v.SSLEnabled === '1' }),
      text('bindDN', tr('Account that reads the directory'), { hint: 'cn=reader,dc=example,dc=org', wide: true }),
      text('bindDNpassword', tr('Its password')),
      text('userBaseDN', tr('Where the users are'), { required: true, hint: 'ou=people,dc=example,dc=org', wide: true }),
      text('userBaseFilter', tr('Only these users (LDAP filter)'), { hint: '(objectClass=person)', wide: true }),
      text('userNameAttribute', tr('Attribute of the user name'), { required: true, hint: 'uid, sAMAccountName' }),
      text('realNameAttribute', tr('Attribute of the full name'), { required: true, hint: 'cn' }),
      text('emailAttribute', tr('Attribute of the email'), { hint: 'mail' }),
      text('groupBaseDN', tr('Where the groups are'), { required: true, hint: 'ou=groups,dc=example,dc=org', wide: true }),
      text('groupBaseFilter', tr('Only these groups (LDAP filter)'), { wide: true }),
      text('groupNameAttribute', tr('Attribute of the group name'), { required: true, hint: 'cn' }),
      text('groupMemberAttribute', tr('Attribute of the members'), { required: true, hint: 'member, memberUid' }),
      text('groupMappingAttribute', tr('What groups quote of a user'), { hint: 'dn', help: tr('dn, or uid when the groups list user names.') }),
      bool('nestedGroups', tr('Follow groups inside groups')),
    ] },
  },
  {
    id: 'saml', group: tr('Server'), title: tr('SAML sign-on'), signin: true, saml: true,
    help: tr('Lets people sign in with the accounts of an identity provider. Import its metadata, declare this service there, give roles to its groups, then choose SAML on the Sign-in page.'),
    list: { file: 'authentication', app: 'system', add: tr('New provider'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['issuerId', 'fqdn'], match: (n, c) => 'entityId' in c, fields: [
      text('entityId', tr('Identifier of this service (entityId)'), { required: true, hint: 'urbex' }),
      text('fqdn', tr('Address of this interface'), { required: true, hint: 'https://urbex.example.org', help: tr('The provider sends people back to this address, followed by /saml/acs.') }),
      text('issuerId', tr('Identifier of the provider'), { required: true, wide: true }),
      text('idpSSOUrl', tr('Sign-in address of the provider'), { required: true, wide: true }),
      text('idpCertPath', tr('Certificate of the provider'), { help: tr('File or folder under etc/auth/idpCerts.') }),
      select('ssoBinding', tr('Send requests by'), [['HTTP-POST', tr('Form (POST)')], ['HTTP-Redirect', tr('Redirect')]]),
      bool('signAuthnRequest', tr('Sign the requests')),
      text('clientCert', tr('Certificate that signs the requests'), { hint: '$SPLUNK_HOME/etc/auth/…', help: tr('PEM file with its key, in RSA. Empty: the one of the server, or one made for this.') }),
      bool('enableAutoMappedRoles', tr('A group named like a role gives it')),
      text('defaultRoleIfMissing', tr('Role of people without a group')),
      text('excludedUsers', tr('People to refuse'), { help: tr('Separated by commas.') }),
      number('assertionTimeSkew', tr('Clock difference allowed (seconds)'), { hint: '120' }),
    ] },
  },
  {
    id: 'cluster', group: tr('Server'), title: tr('Cluster and distributed search'), restart: true,
    sections: [
      { file: 'server', stanza: 'clustering', title: tr('Indexer cluster'), fields: [
        select('mode', tr('Role of this server'), [['disabled', tr('Outside any cluster')], ['manager', tr('Manager')], ['peer', tr('Indexer')], ['searchhead', tr('Search head')]]),
        text('manager_uri', tr('Address of the manager'), { hint: 'https://manager:8089', when: (v) => clustered(v) && !manages(v) }),
        text('pass4SymmKey', tr('Secret shared by the cluster'), { when: clustered }),
        number('replication_factor', tr('Copies of each bucket'), { hint: '3', when: manages }),
        number('search_factor', tr('Searchable copies'), { hint: '2', when: manages }),
        number('heartbeat_timeout', tr('Silence before a server counts as lost (seconds)'), { hint: '60', when: manages }),
        text('register_search_address', tr('Address announced to the search heads'), { when: (v) => v.mode === 'peer' || v.mode === 'slave' }),
      ] },
      { file: 'distsearch', stanza: 'distributedSearch', title: tr('Distributed search without a cluster'), fields: [
        long('servers', tr('Indexers to query, separated by commas'), { hint: 'https://idx1:8089, https://idx2:8089' }),
      ] },
    ],
  },
  {
    id: 'email', group: tr('Alerts'), title: tr('Email'),
    sections: [
      { file: 'alert_actions', stanza: 'email', title: tr('Sending'), fields: [
        text('mailserver', tr('Mail server and port'), { hint: 'smtp.example.org:587' }),
        bool('use_tls', tr('Encrypt with STARTTLS')),
        bool('use_ssl', tr('Encrypt from the start (TLS)')),
        text('auth_username', tr('User name')),
        text('auth_password', tr('Password')),
        text('from', tr('Sender')),
        text('allowedDomainList', tr('Only to these domains'), { hint: tr('Any domain') }),
        text('hostname', tr('Address of this interface, for links'), { hint: 'https://…' }),
        select('content_type', tr('Format'), [['html', 'HTML'], ['plain', tr('Plain text')]]),
        number('maxresults', tr('Results at most')),
        text('subject.alert', tr('Subject of an alert'), { wide: true }),
        text('subject.report', tr('Subject of a report'), { wide: true }),
        long('message.alert', tr('Message of an alert')),
        long('message.report', tr('Message of a report')),
        long('footer.text', tr('Footer')),
      ] },
    ],
  },
  {
    id: 'actions', group: tr('Alerts'), title: tr('Alert actions'),
    list: { file: 'alert_actions', add: tr('New action'), naming: tr('Name'), columns: ['maxtime', 'ttl'], match: (n) => n !== 'email', fields: [
      text('maxtime', tr('Time allowed'), { hint: '5m' }),
      text('ttl', tr('Keep the results'), { help: tr('Seconds, or 10p: ten times the interval of the search.') }),
      bool('is_custom', tr('Program of an app')),
    ], families: [{ prefix: 'param.', label: tr('Parameter') }, { prefix: 'allowlist.', label: tr('Allowed address (webhook)') }] },
  },
  {
    id: 'sourcetypes', group: tr('Data'), title: tr('Source types'), restart: 'splunk',
    help: tr('How events are cut, dated and turned into fields. Cutting and dating only apply to the events received afterwards. A name can also be host::<pattern> or source::<pattern>.'),
    list: { file: 'props', add: tr('New source type'), naming: tr('Name'), columns: ['category', 'TIME_FORMAT', 'KV_MODE'], fields: [
      text('description', tr('Description')),
      text('category', tr('Category')),
      text('LINE_BREAKER', tr('Line separator (regular expression)'), { hint: '([\\r\\n]+)' }),
      bool('SHOULD_LINEMERGE', tr('Join several lines into one event')),
      text('BREAK_ONLY_BEFORE', tr('A new event starts at (regular expression)'), { when: (v) => v.SHOULD_LINEMERGE !== '0' }),
      number('TRUNCATE', tr('Longest line (bytes)'), { hint: '10000' }),
      text('TIME_PREFIX', tr('What comes before the date (regular expression)')),
      text('TIME_FORMAT', tr('Date format'), { hint: '%Y-%m-%dT%H:%M:%S%z' }),
      number('MAX_TIMESTAMP_LOOKAHEAD', tr('Characters read to find the date'), { hint: '128' }),
      text('TZ', tr('Time zone of dates without one'), { hint: 'Europe/Paris' }),
      text('CHARSET', tr('Encoding of the files'), { hint: 'UTF-8' }),
      select('INDEXED_EXTRACTIONS', tr('Structured files'), ['csv', 'tsv', 'psv', 'w3c', 'json']),
      select('KV_MODE', tr('Automatic fields'), [['auto', tr('key=value and JSON')], ['json', 'JSON'], ['xml', 'XML'], ['none', tr('None')]]),
    ], families: [
      { prefix: 'EXTRACT-', label: tr('Extract fields (regular expression)'), hint: '(?<user>\\w+) logged in' },
      { prefix: 'REPORT-', label: tr('Extract fields (transform)') },
      { prefix: 'FIELDALIAS-', label: tr('Field alias'), hint: 'src AS source_ip' },
      { prefix: 'EVAL-', label: tr('Calculated field'), hint: 'round(bytes/1024, 1)' },
      { prefix: 'LOOKUP-', label: tr('Automatic lookup'), hint: 'table key OUTPUT field' },
      { prefix: 'SEDCMD-', label: tr('Rewrite before indexing'), hint: 's/\\d{16}/XXXX/g' },
      { prefix: 'TRANSFORMS-', label: tr('Transform before indexing') },
    ] },
  },
  {
    id: 'transforms', group: tr('Data'), title: tr('Transforms'), restart: 'splunk',
    help: tr('Rules that source types call by name: extract fields, mask, route to another index, or declare a lookup table.'),
    list: { file: 'transforms', add: tr('New transform'), naming: tr('Name'), columns: ['REGEX', 'DEST_KEY', 'filename'], fields: [
      long('REGEX', tr('Regular expression')),
      text('FORMAT', tr('What it writes'), { hint: '$1::$2' }),
      text('SOURCE_KEY', tr('Read from'), { hint: '_raw' }),
      select('DEST_KEY', tr('Write to'), ['_raw', '_meta', '_time', 'queue', '_MetaData:Index', 'MetaData:Host', 'MetaData:Source', 'MetaData:Sourcetype']),
      bool('WRITE_META', tr('Write indexed fields')),
      bool('MV_ADD', tr('Keep every value of a field')),
      text('DELIMS', tr('Separators')),
      text('FIELDS', tr('Names of the fields')),
      text('INGEST_EVAL', tr('Calculate before indexing'), { wide: true }),
      text('filename', tr('Lookup file'), { hint: 'table.csv' }),
    ] },
  },
  {
    id: 'tcp-ssl', group: tr('Data'), title: tr('Encrypted TCP ports'), restart: 'splunk',
    sections: [
      { file: 'inputs', stanza: 'SSL', title: tr('For every encrypted port'), fields: [
        text('serverCert', tr('Certificate and key'), { hint: tr('Certificate of the server'), wide: true }),
        text('sslPassword', tr('Password of the key'), { only: 'splunk' }),
        text('sslVersions', tr('TLS versions'), { hint: 'tls1.2, tls1.3' }),
        bool('requireClientCert', tr('Require a client certificate')),
      ] },
    ],
    list: { file: 'inputs', prefix: 'tcp-ssl:', add: tr('New encrypted port'), naming: tr('Port'), pattern: '\\d{1,5}', columns: ['index', 'sourcetype'], toggles: true, fields: [
      ...receiver,
      select('connection_host', tr('Host name taken from'), [['ip', tr('Sender address')], ['dns', tr('Sender DNS name')], ['none', tr('Fixed value')]]),
      text('acceptFrom', tr('Accept only'), { hint: '10.0.0.0/8, !10.0.0.7' }),
      text('serverCert', tr('Certificate and key'), { hint: tr('Certificate of the server') }),
      bool('requireClientCert', tr('Require a client certificate')),
      text('sslCommonNameToCheck', tr('Accepted client names')),
    ] },
  },
  {
    id: 'windows', group: tr('Data'), title: tr('Windows event logs'), only: 'windows', restart: 'splunk',
    list: { file: 'inputs', prefix: 'WinEventLog://', add: tr('New event log'), naming: tr('Log'), example: 'Security', columns: ['index', 'whitelist'], toggles: true, fields: [
      ...receiver.filter((f) => f.key !== 'sourcetype'),
      bool('current_only', tr('Only what happens from now on')),
      bool('renderXml', tr('Keep the XML of Windows')),
      text('whitelist', tr('Only these event numbers'), { hint: '4624, 4625, 4700-4799' }),
      text('blacklist', tr('Except these event numbers')),
    ] },
  },
  {
    id: 'macros', group: tr('Knowledge'), title: tr('Macros'),
    help: tr('A piece of search called between backquotes. The name gives the number of arguments: errors(1).'),
    list: { file: 'macros', add: tr('New macro'), naming: tr('Name'), example: 'errors(1)', columns: ['definition'], fields: [
      long('definition', tr('Definition'), { required: true, hint: 'sourcetype=access_combined status>=$min$' }),
      text('args', tr('Arguments'), { hint: 'min' }),
      bool('iseval', tr('The definition is an expression to calculate')),
      text('validation', tr('Check of the arguments'), { hint: 'isnum(min)' }),
      text('errormsg', tr('Message when the check fails')),
      text('description', tr('Description'), { wide: true }),
    ] },
  },
  {
    id: 'eventtypes', group: tr('Knowledge'), title: tr('Event types'),
    help: tr('A name given to the events that a search finds.'),
    list: { file: 'eventtypes', add: tr('New event type'), naming: tr('Name'), columns: ['search'], toggles: true, fields: [
      long('search', tr('Search'), { required: true, hint: 'sourcetype=access_combined status>=500' }),
      number('priority', tr('Priority (1 first)')),
      text('color', tr('Color'), { hint: 'et_red' }),
      text('description', tr('Description'), { wide: true }),
    ] },
  },
  {
    id: 'tags', group: tr('Knowledge'), title: tr('Tags'),
    help: tr('Words given to a value of a field: tag=production then finds every such value.'),
    list: { file: 'tags', tags: true, add: tr('New tagged value'), naming: tr('Field and value'), example: 'host=web-01', pattern: '[^=]+=.+', columns: [] },
  },
  {
    id: 'providers', group: tr('Remote sources'), title: tr('Providers'), only: 'urbex',
    help: tr('Where the remote data lives. An index of this kind is then searched with index=federated:<name>.'),
    list: { file: 'federated', prefix: 'provider://', app: 'system', add: tr('New provider'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['type', 'hostPort', 'connection'], fields: [
      select('type', tr('Kind'), [['db', tr('SQL database')], ['splunk', tr('Splunk or urbex')], ['opensearch', 'OpenSearch'], ['elasticsearch', 'Elasticsearch'], ['mongodb', 'MongoDB']], { required: true }),
      from('connection', tr('Connection'), 'connections', { when: provided('db'), help: tr('Created in the Databases tab.') }),
      text('hostPort', tr('Address and port'), { hint: 'search.internal:9200', when: provided('splunk', 'opensearch', 'elasticsearch', 'mongodb'), help: tr('MongoDB takes several addresses separated by commas, with the name of the replica set.') }),
      text('replicaSet', tr('Replica set'), { hint: 'rs0', when: provided('mongodb') }),
      from('identity', tr('Account'), 'identities', { when: provided('opensearch', 'elasticsearch', 'mongodb'), help: tr('Created in the Databases tab.') }),
      text('authDatabase', tr('Database of the account'), { hint: 'admin', when: provided('mongodb') }),
      text('serviceAccount', tr('Service account'), { when: provided('splunk'), help: tr('An account of the remote server. It reads for everyone who may search this source.') }),
      text('password', tr('Password'), { when: provided('splunk') }),
      text('appContext', tr('App'), { hint: 'search', when: provided('splunk'), help: tr('The remote application whose fields, tags and event types apply.') }),
      bool('useSSL', tr('Encrypted (TLS)'), { when: provided('splunk', 'opensearch', 'elasticsearch', 'mongodb') }),
      bool('sslVerifyServerCert', tr('Check its certificate'), { when: provided('splunk'), help: tr('The certificate delivered with Splunk fails this check.') }),
      text('sslRootCAPath', tr('Authority of its certificate'), { when: provided('splunk', 'opensearch', 'elasticsearch', 'mongodb') }),
    ] },
  },
  {
    id: 'federated', group: tr('Remote sources'), title: tr('Remote indexes'), only: 'urbex',
    list: { file: 'indexes', prefix: 'federated:', app: 'system', add: tr('New remote index'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['federated.provider', 'federated.dataset'], search: (name) => `index=${name}`, fields: [
      from('federated.provider', tr('Provider'), 'providers', { required: true }),
      text('federated.dataset', tr('Table, indexes or collection'), { required: true, hint: 'index:logs-*', help: tr('table:<schema>.<table>, index:<pattern>, collection:<database>.<collection>, or index:<name> on a Splunk') }),
      text('federated.timefield', tr('Field of the date'), { hint: '@timestamp' }),
      text('federated.rawfield', tr('Field of the text'), { hint: 'message' }),
      text('federated.hostfield', tr('Field of the host')),
      text('federated.sourcetypefield', tr('Field of the source type')),
    ] },
  },
  {
    id: 'db_outputs', group: tr('Databases'), title: tr('Database outputs'), only: 'urbex',
    help: tr('Tables that the dbxoutput command writes.'),
    list: { file: 'db_outputs', app: 'splunk_app_db_connect', add: tr('New output'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['connection', 'table_name'], fields: [
      from('connection', tr('Connection'), 'connections', { required: true }),
      text('table_name', tr('Table'), { required: true, hint: '"public"."orders"' }),
      long('customized_mappings', tr('Fields and columns'), { hint: 'client:client_id:4,total:amount:3' }),
      bool('using_upsert', tr('Replace the row with the same key')),
      text('unique_key', tr('Key column'), { when: (v) => v.using_upsert === '1' }),
      number('batch_size', tr('Rows per transaction')),
      number('query_timeout', tr('Time limit (seconds)')),
    ] },
  },
  {
    id: 'db_lookups', group: tr('Databases'), title: tr('Database lookups'), only: 'urbex',
    help: tr('Queries that dbxlookup lookup=<name> uses to enrich events.'),
    list: { file: 'db_lookups', app: 'splunk_app_db_connect', add: tr('New lookup'), naming: tr('Name'), pattern: '[\\w.\\-]+', columns: ['connection', 'lookupSQL'], fields: [
      from('connection', tr('Connection'), 'connections', { required: true }),
      long('lookupSQL', tr('Query'), { required: true, hint: 'SELECT * FROM clients' }),
      long('input_column_map', tr('Fields searched'), { hint: '[{"name":"client","alias":"id"}]' }),
      long('output_column_map', tr('Fields added'), { hint: '[{"name":"name","alias":"client_name"}]' }),
    ] },
  },
  { id: 'files', group: tr('Everything else'), title: tr('All .conf files'), restart: 'splunk', files: true,
    help: tr('Every stanza of every file, key by key. The server does not check the meaning of a key it does not know.') },
];
