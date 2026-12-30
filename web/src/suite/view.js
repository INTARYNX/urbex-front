// A Suite is saved in a valid classic view: Splunk Web opens it and shows its text.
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

/** Text of the Suite a view carries; null if it is an ordinary dashboard. */
export function unwrap(xml) {
  if (!xml.includes(MARK)) return null;
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return doc.querySelector(`dashboard > row > panel > html > pre.${MARK}`)?.textContent ?? null;
}
