# Contrat des visualisations de `urbex_viz`

Chaque visualisation de cette application est **un fichier HTML** :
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
   application se charge par une adresse relative, comme `commun.js` ou `world.js`.
6. **Pas de mesure de texte** (`getBBox`, `getComputedTextLength`, `measureText`) : estimer la
   place avec le nombre de caractères, environ 6,2 px par caractère en 11 px.
7. **Les couleurs calculées viennent de `theme.colors`**, les couleurs écrites dans un style
   viennent des variables CSS (`var(--series-1)`).
8. **La hauteur est naturelle** : le cadre s'adapte au contenu. L'option `fill` fait occuper la
   hauteur que l'auteur a fixée (`innerHeight`).
9. **Les mots affichés suivent la langue** : `t('français', 'English')`.

## Les fichiers communs

Chaque visualisation charge `commun.css` et `commun.js`, posés à côté d'elle, puis demande les aides
dont elle a besoin :

```html
<link rel="stylesheet" href="commun.css?v=2">
<div class="wrap"><div id="out"></div></div>
<script src="commun.js?v=2"></script>
<script>
  urbex.render((recu) => {
    const { fields, rows, options, theme } = recu;
    const { t, num, txt, svg, pickable, empty } = commun(recu);
    if (!rows.length) return empty(t('Aucun résultat.', 'No results.'));
    // …
  });
</script>
```

| Aide | Rôle |
|---|---|
| `t(fr, en)` | le mot dans la langue de la personne |
| `num`, `one`, `txt`, `flag` | lire une valeur : nombre ou `null`, premier nombre d'une liste, texte, oui ou non |
| `nf`, `cf`, `fmt`, `pctText` | écrire un nombre : entier, abrégé, l'un ou l'autre selon sa taille, pourcentage |
| `el`, `svg` | créer un élément ; `null` et `false` sont ignorés parmi les enfants |
| `empty(texte)` | remplacer le dessin par une phrase, dans `#out` |
| `pickable(élément, ligne, champ, catégorie)` | rendre cliquable, au clavier aussi ; `catégorie` remplit le jeton confié |
| `mix`, `lum`, `rgb` | mélanger deux couleurs, choisir un texte noir ou blanc |
| `niceTicks(min, max, nombre)` | graduations rondes |

Après un changement dans un fichier commun, augmenter `?v=` partout : Splunk Web et le navigateur gardent
l'ancien tant que son adresse ne change pas.

Après un changement d'en-tête, d'option, de `tools/adaptateur.js` ou du cadre du front (`web/src/extension`),
lancer `node tools/splunk.mjs`. Avant de livrer, augmenter `build` dans `default/app.conf` : c'est lui qui fait
relire aux navigateurs les fichiers de Splunk Web.

`commun.css` donne les classes `.lbl`, `.val`, `.grid`, `.axis`, `.pick`, `.empty`, `.legend` et `.wrap` (défile
en largeur). Le `<style>` de la visualisation ne garde que ce qui lui est propre.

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

`pickable` s'en charge quand on lui donne la catégorie. Sans jeton confié, rien ne change.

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
