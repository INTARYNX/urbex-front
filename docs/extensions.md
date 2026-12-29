# Extensions

Une extension est un affichage que l'on ajoute à urbex : **un seul fichier HTML**, posé dans une
application. Elle reçoit le résultat d'une recherche et le dessine. Elle marche dans les tableaux
classiques et dans les [Suites](suites.md), avec urbex comme avec Splunk.

Ce guide suffit pour en écrire une. Il se donne aussi tel quel à une IA, avec une description de
l'affichage voulu.

## Un exemple complet

`etc/apps/mon_app/appserver/static/extensions/bars.html` :

```html
<style>
  button { display: grid; grid-template-columns: 160px 1fr; gap: 8px; width: 100%; padding: 4px 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  i { background: var(--series-1); }
</style>
<div id="out"></div>
<script>
  urbex.render(({ fields, rows, options }) => {
    const [name, value] = fields;
    const max = Number(options.max) || Math.max(...rows.map((r) => Number(r[value])));
    document.querySelector('#out').replaceChildren(...rows.map((row) => {
      const line = document.createElement('button');
      const bar = document.createElement('i');
      bar.style.width = `${(100 * Number(row[value])) / max}%`;
      line.append(row[name], bar);
      line.onclick = () => urbex.click(row, name);
      return line;
    }));
  });
</script>
```

Dans un tableau classique, avec la balise des visualisations de Splunk :

```xml
<viz type="mon_app.bars">
  <search><query>index=web | stats count by host</query></search>
  <option name="mon_app.bars.max">$max$</option>
  <option name="height">300</option>
  <drilldown><set token="host">$row.host$</set></drilldown>
</viz>
```

Dans une Suite :

```
--- extension name=mon_app.bars title="Hosts" options="max=500" link="host?name=$row.host$" width=1/2
index=web | stats count by host
```

Pour créer l'application autour, l'empaqueter et l'installer : [Créer une application](apps.md).

Une application à copier, avec un tableau et une Suite :
[examples/urbex_examples](../examples/urbex_examples).

## Où poser le fichier

| | |
|---|---|
| Fichier | `etc/apps/<application>/appserver/static/extensions/<nom>.html` |
| Nom | `<application>.<nom>` ; lettres, chiffres, `_` et `-` |
| Autres fichiers | JavaScript, CSS et images de la **même** application, par une adresse relative : `<script src="d3.js"></script>` |

Le fichier se relit à chaque ouverture : pour voir une modification, recharger la page. Un
fichier partagé (`commun.js`…) peut rester en mémoire : changer son adresse, `commun.js?v=2`. Avec
Splunk, une application nouvelle demande de redémarrer Splunk Web.

## Ce que l'extension reçoit

`urbex.render(f)` donne la fonction qui dessine. urbex l'appelle au premier résultat, puis à chaque
changement du résultat, d'une option, du thème ou de la largeur. Elle redessine tout à chaque fois.

`f` reçoit un objet :

| Clé | Contenu |
|---|---|
| `fields` | noms des colonnes, dans l'ordre : `["host", "count"]` |
| `rows` | au plus 1000 lignes : `[{ host: "web1", count: "12" }]` |
| `options` | réglages écrits par l'auteur du tableau, jetons déjà remplacés |
| `tokens` | valeur des jetons, ou champs de la page, que l'extension peut changer |
| `theme` | `dark` (vrai en mode sombre) et `colors` |
| `locale`, `timeZone` | pour `Intl.NumberFormat` et `Intl.DateTimeFormat` |

- **Les valeurs sont du texte**, même les nombres : écrire `Number(row.count)`.
- Un champ à plusieurs valeurs est une liste. Une valeur absente manque dans la ligne.
- `_time` est une date ISO : `new Date(row._time)`.
- `rows` peut être vide.

## Ce que l'extension peut faire

| Appel | Effet |
|---|---|
| `urbex.click(row, field)` | la personne choisit une ligne. Le tableau joue son `<drilldown>`, la Suite suit son `link`. Compte seulement après un vrai clic, ou une touche, dans l'extension |
| `urbex.set(name, value)` | change un jeton, ou un champ de la page, que l'auteur lui a confié. Sans `value`, le jeton est effacé |

L'auteur confie des jetons par `<option name="urbex.tokens">choix, form.host</option>` dans un
tableau, et par `sets="host"` dans une Suite. Dans un tableau, un clic n'ouvre alors plus la recherche :
il change le jeton, et joue le `<drilldown>` s'il y en a un.

## Couleurs et taille

Le texte et le fond suivent déjà le thème. Prendre ses couleurs dans ces variables CSS garde
l'extension lisible en clair comme en sombre : `--ink` (texte), `--ink-soft`, `--page`, `--surface`,
`--grid`, `--axis`, `--accent`, `--critical`, et `--series-1` à `--series-8` pour les séries, dans cet
ordre. Pour un canvas, les mêmes valeurs sont dans `theme.colors['series-1']`.

La hauteur suit le contenu. L'auteur peut la fixer avec `height` ; lire alors `innerHeight`. Ne pas
donner à `body` une hauteur en `vh` sans cela.

## Règles

1. Écrire les données avec `textContent`, jamais `innerHTML` : elles viennent de journaux.
2. Tout élément cliquable est un `<button>`, ou répond aussi au clavier.
3. Une couleur ne dit jamais seule un état : ajouter un mot ou une icône.
4. Ne pas appeler `urbex.set` depuis la fonction qui dessine : la recherche repartirait sans fin.
5. Pas de `<script type="module">` venu d'un fichier, ni de police externe : le cadre les refuse.

Une erreur du code s'affiche au-dessus de l'extension.

## Ce qui est isolé

Une extension tourne dans un cadre à part. Elle n'a **pas** accès à la session, au reste de la page,
aux autres panneaux, au stockage du navigateur, au réseau ni à l'API. Elle ne lance pas de
recherche : c'est le tableau qui les déclare. Un lien ou une image vers un autre site est bloqué et
signalé. Elle n'a donc pas besoin d'autorisation, contrairement aux scripts des tableaux classiques.

Restent possibles :

- montrer un résultat faux, ou imiter un formulaire : ce qui y est tapé ne peut pas sortir, mais
  personne ne doit y saisir de mot de passe ;
- occuper le processeur ;
- changer les jetons confiés, donc les recherches qui les citent. Ne confier que ceux qu'il faut.
