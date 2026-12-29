// Aides communes aux visualisations de urbex_viz : textes, nombres, dessin, clic et couleurs.
//   urbex.render((recu) => { const { t, num, svg, pickable } = commun(recu); … });
window.commun = ({ options, tokens, theme, locale }) => {
  // Barres de défilement et champs suivent le thème du front, pas celui du système.
  document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
  /** Le mot dans la langue de la personne. */
  const t = (fr, en) => (String(locale).startsWith('fr') ? fr : en);
  const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  /** Premier nombre d'un champ, qui peut avoir plusieurs valeurs. */
  const one = (v) => [v].flat().map(num).find((x) => x !== null) ?? null;
  const txt = (v) => [v].flat().filter((x) => x !== undefined && x !== null).join(', ');
  /** Réglage oui ou non ; `def` quand l'auteur n'a rien écrit. */
  const flag = (v, def) => (v === undefined || v === null || v === '' ? def : !(v === false || v === 0 || v === '0' || v === 'false'));

  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const cf = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const fmt = (v) => (Math.abs(v) >= 1e4 ? cf : nf).format(v);
  const pctText = (p) => `${nf.format(Math.round(p * 10) / 10)} %`;

  const fillIn = (node, kids) => {
    node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
    return node;
  };
  const given = (attrs) => Object.entries(attrs ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== false);
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of given(attrs)) if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v);
    return fillIn(n, kids);
  };
  const svg = (tag, attrs, ...kids) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of given(attrs)) n.setAttribute(k, v);
    return fillIn(n, kids);
  };
  /** Remplace le dessin par une phrase. */
  const empty = (text) => document.querySelector('#out').replaceChildren(el('p', { class: 'empty' }, text));

  /** Remplit le jeton que l'auteur a confié avec l'option `set`. */
  const filter = (value) => {
    const name = options.set;
    if (name && Object.hasOwn(tokens, name)) urbex.set(name, String(value));
  };
  /** Rend un élément cliquable, au clavier aussi ; `category` : valeur du jeton confié. */
  const pickable = (node, row, field, category) => {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    const go = () => {
      urbex.click(row, field);
      if (category !== undefined) filter(category);
    };
    node.addEventListener('click', go);
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    return node;
  };

  const rgb = (c) => {
    const s = String(c).trim();
    if (s[0] === '#') {
      const h = s.length === 4 ? [...s.slice(1)].map((x) => x + x).join('') : s.slice(1, 7);
      return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    }
    const m = s.match(/[\d.]+/g);
    return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
  /** Couleur entre `a` (k = 0) et `b` (k = 1). */
  const mix = (a, b, k) => {
    const [x, y] = [rgb(a), rgb(b)];
    return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
  };
  /** Clarté d'une couleur, de 0 à 1 : choisit un texte noir ou blanc. */
  const lum = (c) => {
    const [r, g, b] = rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /** Graduations rondes qui couvrent de `lo` à `hi`. */
  const niceTicks = (lo, hi, count) => {
    if (!(hi > lo)) hi = lo + 1;
    const raw = (hi - lo) / Math.max(1, count);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const norm = raw / mag;
    const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    const start = Math.floor(lo / step) * step;
    const end = Math.ceil(hi / step) * step;
    const ticks = [];
    for (let v = start; v <= end + step * 1e-6; v += step) ticks.push(Number(v.toPrecision(12)));
    return { ticks, min: ticks[0], max: ticks[ticks.length - 1], step };
  };

  return { t, num, one, txt, flag, nf, cf, fmt, pctText, el, svg, empty, filter, pickable, rgb, mix, lum, niceTicks };
};
