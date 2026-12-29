# Contrat des visualisations de `urbex_viz`

Chaque visualisation de cette application est **un seul fichier HTML** :
`appserver/static/extensions/<nom>.html`, appelé dans un tableau classique par
`<viz type="urbex_viz.<nom>">` et dans une Suite par `--- extension name=urbex_viz.<nom>`.
Le fichier se relit à chaque ouverture : pas d'étape de construction.

Le cadre d'exécution est décrit dans [docs/extensions.md](../../docs/extensions.md) ; ce document
dit ce que toutes les visualisations de l'application ont en commun, pour qu'elles se ressemblent
et se comportent comme les affichages natifs du front.

## Ce que reçoit une visualisation

```js
urbex.render(({ fields, rows, options, tokens, theme, locale, timeZone }) => { /* dessine tout */ });
```

| Clé | Contenu |
|---|---|
| `fields` | noms des colonnes, dans l'ordre |
| `rows` | au plus 1000 lignes ; **les valeurs sont du texte**, même les nombres |
| `options` | réglages écrits par l'auteur du tableau, jetons déjà remplacés, préfixe `urbex_viz.<nom>.` retiré |
| `tokens` | jetons confiés par l'auteur (`<option name="urbex.tokens">`) |
| `theme` | `dark` (booléen) et `colors` : `page`, `surface`, `ink`, `ink-soft`, `grid`, `axis`, `accent`, `critical`, `series-1` … `series-8` |
| `locale`, `timeZone` | pour `Intl` |

- Un champ à plusieurs valeurs est une **liste** ; une valeur absente manque dans la ligne.
- `_time` est une date ISO : `new Date(row._time)`.
- `rows` peut être vide, et une colonne peut ne contenir aucune valeur numérique.
- La fonction est rappelée à chaque nouveau résultat, option, thème ou **largeur** : elle redessine tout.

## Règles

1. **Les données s'écrivent avec `textContent`**, jamais `innerHTML` : elles viennent de journaux.
2. **Tout ce qui se clique répond aussi au clavier** : un `<button>`, ou `role="button"`,
   `tabindex="0"`, `Entrée` et `Espace`.
3. **Une couleur ne dit jamais seule un état** : ajouter un mot, un signe ou une icône.
4. **Pas de `urbex.set` dans la fonction qui dessine** : la recherche repartirait sans fin.
5. **Ni module, ni police externe, ni réseau** : le cadre les refuse. Un fichier de la même
   application se charge par une adresse relative (`<script src="world.js">`).
6. **Pas de mesure de texte** (`getBBox`, `getComputedTextLength`, `measureText`) : estimer la
   place avec le nombre de caractères, environ 6,2 px par caractère en 11 px.
7. **Les couleurs calculées viennent de `theme.colors`**, les couleurs écrites dans un style
   viennent des variables CSS (`var(--series-1)`).
8. **La hauteur est naturelle** : le cadre s'adapte au contenu. L'option `fill` fait occuper la
   hauteur que l'auteur a fixée (`innerHeight`).
9. **Les mots affichés suivent la langue** : `t('français', 'English')`.

## Le bloc d'aides commun

Copié tel quel dans chaque fichier, avant le dessin :

```js
const t = (fr, en) => (String(locale).startsWith('fr') ? fr : en);
const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const txt = (v) => [v].flat().filter((x) => x !== undefined && x !== null).join(', ');
const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const cf = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
const fmt = (v) => (Math.abs(v) >= 1e4 ? cf : nf).format(v);
const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const svg = (tag, attrs, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v);
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const pickable = (node, row, field) => {
  node.setAttribute('role', 'button');
  node.setAttribute('tabindex', '0');
  const go = () => urbex.click(row, field);
  node.addEventListener('click', go);
  node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  return node;
};
```

`el` et `svg` acceptent `null` et `false` parmi les enfants (ils sont ignorés), ce qui évite les
`if` dans les listes. Pour un `<button>` HTML, un simple `onclick` suffit : le clavier vient avec.

## Le style commun

```css
html { background: var(--surface); }
svg { display: block; }
.lbl { fill: var(--ink-soft); font-size: 11px; }
.val { fill: var(--ink); font-size: 11px; font-variant-numeric: tabular-nums; }
.grid { stroke: var(--grid); }
.axis { stroke: var(--axis); }
.pick { cursor: pointer; }
.pick:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.empty { color: var(--ink-soft); }
.legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 8px 0 0; padding: 0; list-style: none; font-size: 12px; color: var(--ink-soft); }
.legend .key { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
```

## Options communes

| Option | Effet |
|---|---|
| `unit` | écrit après les valeurs |
| `color` | 1 à 8 : couleur de la série ou de la gamme |
| `min`, `max` | bornes d'une gamme de couleurs ou d'un axe |
| `fill` | `1` : occuper la hauteur fixée par l'auteur |

## Filtrer au clic (facultatif)

L'auteur du tableau peut confier un jeton à la visualisation :

```xml
<option name="urbex.tokens">hote</option>
<option name="urbex_viz.treemap.set">hote</option>
```

Quand `options.set` nomme un jeton que `tokens` contient, un clic sur une catégorie appelle
`urbex.set(options.set, valeur)` **en plus** de `urbex.click(row, champ)`. La valeur est celle de la
catégorie cliquée, en texte. Jamais depuis la fonction qui dessine : seulement depuis le geste.

```js
const filter = (value) => {
  const name = options.set;
  if (name && Object.hasOwn(tokens, name)) urbex.set(name, String(value));
};
```

La fonction qui dessine reçoit donc `tokens` en plus des autres clés. Sans jeton confié, `filter`
ne fait rien : la visualisation se comporte comme avant.

## En-tête obligatoire

Chaque fichier commence par ce commentaire, qui est la documentation de la visualisation :

```html
<!--
  <nom> : une phrase qui dit ce que la visualisation montre.
  Champs :  quels champs, dans quel ordre, et ce qui se passe s'il en manque.
  Options : la liste des options, avec leur valeur par défaut.
  Clic :    quelle ligne est envoyée par urbex.click, et pour quel champ.
-->
```

## Vérifier sans navigateur

`node tools/check.mjs` (depuis `examples/urbex_viz`) dessine chaque extension avec les données
d'essai de `tools/fixtures/<nom>.mjs`, en clair et en sombre, à 900 puis 380 px de large, avec un
résultat vide, et vérifie les règles ci-dessus. Format d'un fichier d'essai :

```js
export default [
  {
    label: 'nom de l\'essai',
    fields: ['hote', 'compte'],
    rows: [{ hote: 'web-01', compte: '12' }],
    options: { unit: 'evenements' },
    dark: false,      // thème sombre
    width: 900,       // largeur du cadre
    clicks: true,     // un clic (puis Entrée) doit appeler urbex.click
    expect: /web-01/, // doit se trouver dans le dessin
  },
];
```

`node tools/check.mjs <nom>` ne vérifie qu'une extension. Le banc d'essai interdit `innerHTML`,
le réseau, les modules, les adresses externes et la mesure de texte.

## Référence

`appserver/static/extensions/heatmap.html` montre le contrat appliqué : une matrice de couleurs,
une gamme calculée à partir du thème, un résultat vide, une largeur étroite.