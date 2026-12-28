// Une Suite s'enregistre dans une vue classique valide : Splunk Web l'ouvre et en montre le texte.
const MARK = 'urbex-suite';
const escape = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export function wrap(title, source) {
  const text = source.replace(/\r\n?/g, '\n').replaceAll(']]>', ']]]]><![CDATA[>');
  return `<dashboard version="1.1">
  <label>${escape(title)}</label>
  <row>
    <panel>
      <html>
        <p>This view holds a Suite: linked pages written as searches. Open it in urbex-front.</p>
        <pre class="${MARK}"><![CDATA[${text}]]></pre>
      </html>
    </panel>
  </row>
</dashboard>
`;
}

/** Texte de la Suite que porte une vue ; null si c'est un tableau ordinaire. */
export function unwrap(xml) {
  if (!xml.includes(MARK)) return null;
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return doc.querySelector(`dashboard > row > panel > html > pre.${MARK}`)?.textContent ?? null;
}
