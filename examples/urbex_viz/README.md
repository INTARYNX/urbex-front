# urbex_viz — a library of visualizations

Thirteen visualizations for classic dashboards and Suites, to install as an app. They are **extensions**: one HTML file per visualization, with `commun.js` and `commun.css` for what they share, drawn in the front's isolated frame, without session, network or special right. They behave like the native displays: light and dark themes, tokens, a click that runs the `<drilldown>`, keyboard, narrow widths.

**In Splunk Web too**: the same dashboard, with the same `<viz type="urbex_viz.name">` panels, opens in Splunk. The visualizations appear there in the display choice, with their options in "Format". `tools/splunk.mjs` makes the files Splunk expects; the drawing remains that of `extensions/<name>.html`.

- In a `<drilldown>`, write `$row.<fieldname>$`, for example `$row.host$` for the `host` field: Splunk does not fill `$click.value$` for these panels.
- With the `set` option, a click changes the token without opening the search; a written `<drilldown>` is run too.
- `set` and `urbex.tokens` at `form.choice` fill the `choice` input; at `choice`, only the token.
- Suites are only seen in the front.

What the front already draws (column, bar, line, area, pie, scatter, bubble, gauges, tables, single values, events, point maps, small multiples) is not redone here: the app brings what a data visualization professional would miss.

| Family | Visualizations |
|---|---|
| Comparing | `bullet`, `pareto`, `waterfall` |
| Distribution | `boxplot`, `histogram` |
| Part of a whole | `funnel`, `treemap` |
| Flows and time | `sankey`, `heatmap`, `calendar`, `swimlane` |
| Geography | `choropleth` |
| Key figures | `sparklines` |

## Installing

Package the `urbex_viz` folder (from the folder that contains it) and install it:

```powershell
tar -czf urbex_viz.tgz urbex_viz
```

Then **Administration > Apps > Install an app**, or drop the archive. On a trial server, the folder goes straight into `etc/apps/`. Nothing to restart: visualizations are read at each opening.

## Using a visualization

### In a classic dashboard

```xml
<viz type="urbex_viz.heatmap">
  <title>Events per host and per hour</title>
  <search>
    <query>index=web | stats count by host, date_hour</query>
    <earliest>-24h</earliest><latest>now</latest>
  </search>
  <option name="urbex_viz.heatmap.unit">events</option>
  <option name="urbex_viz.heatmap.color">$color$</option>
  <drilldown><set token="host">$row.host$</set></drilldown>
</viz>
```

Each option carries the name of the visualization. A click sends the result row to `urbex.click`, which runs the panel's `<drilldown>`; without `<drilldown>`, the front opens the search of the events concerned, as for a native chart.

### In a Suite

```
--- extension name=urbex_viz.funnel title="From cart to purchase" options="unit=people"
index=web | stats count by step
```

### Common options

| Option | Effect |
|---|---|
| `unit` | written after values |
| `color` | 1 to 8: colour of the series or of the scale |
| `min`, `max` | bounds of a colour scale or of an axis |
| `fill` | `1`: take the height fixed by `height` |

Values are text, as in any extension: the visualization reads `Number(row.field)`. A multivalued field is a list, `_time` an ISO date.

## The catalogue

<!-- catalogue:debut -->

### `urbex_viz.boxplot`

une boîte à moustaches par catégorie (Q1, médiane, Q3, moustaches à 1,5 x IQR, valeurs extrêmes en points).

- **Champs** — le premier champ est la catégorie, le premier champ numérique suivant est la valeur (une ligne par observation). Sans champ numérique, un message le signale ; les lignes sans valeur numérique sont ignorées.
- **Options** — unit (écrit après les valeurs), points (none | outliers | all ; défaut outliers), fill (1 : occuper la hauteur fixée par l'auteur), min, max (bornes de l'axe vertical), set (nom d'un jeton confié : filtre au clic sur la catégorie), color (1 à 8 : couleur des boîtes, défaut 1).
- **Clic** — la boîte envoie la première ligne de la catégorie (champ catégorie) ; un point envoie sa propre ligne (champ valeur).

### `urbex_viz.bullet`

un graphique à puces (bullet graph) par ligne : valeur, cible et bornes qualitatives.

- **Champs** — libellé, valeur, puis éventuellement une cible (3e champ) et des bornes qualitatives (champs numériques suivants). Les lignes sans valeur numérique sont ignorées.
- **Options** — unit (écrit après les valeurs), target (nombre ou nom de champ : la cible ; par défaut le 3e champ), ranges (bornes des bandes, ex. « 50,80 » ; par défaut 50 % et 80 % du maximum), inverse (1 : une valeur basse est bonne), max (maximum de l'échelle), color (1 à 8, défaut 1), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne, pour le champ du libellé.

### `urbex_viz.calendar`

un calendrier de chaleur, une case par jour, colorée par la somme d'une mesure.

- **Champs** — une date (_time, ou le premier champ qui se lit comme une date) et une mesure (le premier champ numérique restant). Les lignes d'un même jour sont additionnées.
- **Options** — unit (écrit après la valeur), color (1 à 8 : couleur de la série, défaut 1), min, max (bornes de la couleur), firstDay (1 = lundi par défaut, 0 = dimanche), values (0 | 1 : écrire la valeur dans la case quand la place le permet).
- **Clic** — la première ligne du jour, pour le champ de la date.

### `urbex_viz.choropleth`

une carte du monde colorée par pays.

- **Champs** — le premier champ nomme le pays : nom anglais (celui de `iplocation`), nom français, code ISO 3166-1 alpha-2 ou numérique. La mesure est le premier champ numérique qui suit ; plusieurs lignes pour un même pays sont additionnées. Les pays viennent de world.js, un fichier de la même application.
- **Options** — unit (écrit après la valeur), color (1 à 8 : couleur de la gamme), min, max (bornes de la gamme), projection (naturalEarth | equirect), values (0 | 1 : écrire la valeur sur les grands pays), antarctica (1 : montrer l'Antarctique, qui prend la moitié de la carte), set (nom d'un jeton confié : filtre au clic sur le pays), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne du pays.

### `urbex_viz.funnel`

un entonnoir de conversion, une barre centrée par étape, dans l'ordre de la recherche.

- **Champs** — étape, valeur. Les lignes sans valeur numérique sont ignorées.
- **Options** — unit (écrit après les valeurs), percent (0 | 1, défaut 1 : montrer la part de la première étape), set (nom d'un jeton confié : filtre au clic sur la catégorie), color (1 à 8 : couleur de la série, défaut 1).
- **Clic** — la ligne de l'étape, pour le champ de l'étape.

### `urbex_viz.heatmap`

une matrice de couleurs, une case par couple de deux champs.

- **Champs** — les deux premiers champs nomment la ligne et la colonne ; la mesure est le premier champ numérique qui suit. Plusieurs lignes pour une même case sont additionnées.
- **Options** — unit (écrit après la valeur), color (1 à 8 : couleur de la série), scale (linear | log), values (0 | 1 : écrire la valeur dans la case), min, max (bornes de la couleur), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne de la case.

### `urbex_viz.histogram`

la distribution d'un champ numérique, en classes d'égale largeur.

- **Champs** — le premier champ qui contient des valeurs numériques. Sans champ numérique, un message le signale.
- **Options** — bins (nombre de classes ; sinon Freedman-Diaconis, borné entre 5 et 60), unit (écrit après les valeurs), stats (0 | 1 : afficher n, moyenne et médiane, défaut 1), fill (1 : occuper la hauteur fixée par l'auteur), min, max (bornes de l'axe horizontal), color (1 à 8 : couleur des barres, défaut 1).
- **Clic** — la barre envoie la première ligne de la classe (champ numérique).

### `urbex_viz.pareto`

un diagramme de Pareto : barres triées par valeur décroissante et courbe du cumul en pourcentage.

- **Champs** — catégorie, valeur. Les valeurs nulles ou négatives sont ignorées.
- **Options** — unit (écrit après les valeurs), limit (nombre maximal de barres, défaut 20 ; le reste est regroupé dans « Autres »), threshold (seuil en pourcentage, défaut 80), color (1 à 8, défaut 1), set (nom d'un jeton confié : filtre au clic sur la catégorie), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la barre, pour le champ de la catégorie (la barre « Autres » envoie la première ligne du groupe).

### `urbex_viz.sankey`

un diagramme de flux, des nœuds en colonnes et des rubans dont la largeur suit la valeur.

- **Champs** — source, cible, puis la valeur (premier champ numérique qui suit). Plusieurs lignes pour un même couple sont additionnées ; les valeurs nulles, négatives ou les boucles sur un nœud sont ignorées.
- **Options** — unit (écrit après la valeur), color (1 à 8 : couleur de la première colonne), set (nom d'un jeton confié : filtre au clic sur le nœud), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — un ruban envoie sa ligne ; un nœud envoie la ligne de son plus grand ruban.

### `urbex_viz.sparklines`

un tableau de courbes, une ligne par entité avec sa tendance et ses valeurs clés.

- **Champs** — libellé, puis un champ à plusieurs valeurs (liste de nombres) pour la courbe ; les autres champs numériques s'écrivent à droite. Une valeur non numérique de la liste est ignorée.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : couleur de la courbe, défaut 1), stats (0 | 1 : afficher dernier, min et max, défaut 1), height (hauteur d'une ligne, défaut 22), min, max (bornes de la courbe), set (nom d'un jeton confié : filtre au clic sur le libellé), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne du tableau, pour le champ du libellé.

### `urbex_viz.swimlane`

des couloirs temporels, un couloir par entité, des segments colorés par état.

- **Champs** — entité, début (_time ou une colonne de dates), puis fin (date) ou durée en secondes (champ duration, durée ou duree_s, ou valeurs numériques petites), puis éventuellement un état.
- **Options** — unit (unité affichée des durées, défaut s), state (nom du champ d'état, défaut le champ suivant), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — le segment : la ligne du segment, pour le champ de l'entité.

### `urbex_viz.treemap`

un treemap « squarifié » : la surface de chaque case est proportionnelle à sa valeur.

- **Champs** — le premier champ nomme la case, le deuxième donne sa valeur, le troisième (facultatif) donne son groupe. Les valeurs nulles, non numériques ou négatives sont ignorées.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : couleur du premier groupe, ou de la série quand il n'y a pas de groupe ; 1 par défaut), set (nom d'un jeton confié : filtre au clic sur la case), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne de la case, pour le champ du nom.

### `urbex_viz.waterfall`

une cascade de variations cumulées, avec une barre de total depuis zéro.

- **Champs** — libellé, valeur (variation), puis éventuellement un champ qui marque une ligne de total ; sans valeur, cette ligne montre le cumul.
- **Options** — unit (écrit après les valeurs), total (nom du champ marquant un total, ou last : la dernière ligne est le total), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne de la cascade, pour le champ du libellé.

<!-- catalogue:fin -->

## The gallery

`default/data/ui/views/galerie.xml` shows the thirteen visualizations with trial data (`makeresults`): no search reads an index, the dashboard opens on any server. A dropdown changes the colour of all visualizations, and a "choice" field shows the token a click on a category fills.

The gallery's searches separate their rows with real line breaks: Splunk does not read "`\r`" written out, and numbers then become text. `tools/check-galerie.mjs` checks it, along with the presence of the files and the consistency of the tokens.

## The tools

| Tool | What it does |
|---|---|
| `node tools/check.mjs` | draws each visualization without a browser (light, dark, 900 then 380 px, empty result, click and keyboard) and checks the rules of the contract |
| `node tools/serve.mjs` | serves the repository at `http://127.0.0.1:5199`; open `/examples/urbex_viz/tools/apercu.html` to see the visualizations in the front's real frame, without installing the app |
| `node tools/check-set.mjs` | checks filtering on click: a click and the Enter key change the entrusted token, and nothing leaves when no token is entrusted |
| `node tools/check-galerie.mjs` | checks `galerie.xml`: readable XML, no literal "`\r`" in the searches, files present, consistent tokens |
| `node tools/build-world.mjs` | makes `world.js` again from Natural Earth |
| `node tools/splunk.mjs` | makes `appserver/static/visualizations/` and `default/visualizations.conf` again for Splunk Web; `--check` says whether they are up to date |
| `node tools/doc.mjs` | regenerates the catalogue above from the file headers |

`tools/fixtures/<name>.mjs` gives the trial data of each visualization; `CONTRACT.md` says what all have in common and how to write a new one.

## What the contract guarantees

- data is written with `textContent`, never `innerHTML`;
- everything clickable also answers the keyboard;
- a colour never states a condition alone: a word, a sign or an arrow comes with it;
- no text measuring: widths are estimated, so nothing overflows outside the browser;
- the height follows the content, and `fill` takes a fixed height.

## Credits

Country outlines come from Natural Earth (public domain) through [world-atlas](https://github.com/topojson/world-atlas) (ISC licence), reduced to 110 m and encoded in `appserver/static/extensions/world.js`. The rest is written for this app.
