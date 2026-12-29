# urbex_viz — une bibliothèque de visualisations

Treize visualisations pour les tableaux de bord classiques et les Suites, à installer comme une
application. Ce sont des **extensions** : un fichier HTML par visualisation, avec `commun.js` et `commun.css` pour ce
qu'elles partagent, dessiné dans le cadre
isolé du front, sans session, sans réseau et sans droit particulier. Elles se comportent comme les
affichages natifs — thème clair et sombre, jetons, clic qui joue le `<drilldown>`, clavier, largeurs
étroites.

**Dans Splunk Web aussi** : le même tableau, avec les mêmes panneaux `<viz type="urbex_viz.nom">`, s'ouvre
dans Splunk. Les visualisations y figurent dans le choix d'affichage, avec leurs options dans « Format ».
`tools/splunk.mjs` fabrique les fichiers que Splunk attend ; le dessin reste celui de `extensions/<nom>.html`.

- Dans un `<drilldown>`, écrire `$row.<fieldname>$`, par exemple `$row.host$` pour le champ `host` : Splunk ne remplit pas `$click.value$` pour ces panneaux.
- Avec l'option `set`, un clic change le jeton sans ouvrir la recherche ; un `<drilldown>` écrit est joué aussi.
- `set` et `urbex.tokens` à `form.choix` remplissent la saisie `choix` ; à `choix`, seulement le jeton.
- Les Suites ne se voient que dans le front.

Ce que le front dessine déjà (colonnes, barres, courbes, aires, secteurs, nuages, bulles, jauges,
tableaux, valeurs uniques, événements, cartes à points, petits graphiques) n'est pas refait ici :
l'application apporte ce qui manque à un professionnel de la visualisation de données.

| Famille | Visualisations |
|---|---|
| Comparer | `bullet`, `pareto`, `waterfall` |
| Distribution | `boxplot`, `histogram` |
| Part d'un tout | `funnel`, `treemap` |
| Flux et temps | `sankey`, `heatmap`, `calendar`, `swimlane` |
| Géographie | `choropleth` |
| Chiffres clés | `sparklines` |

## Installer

Empaqueter le dossier `urbex_viz` (depuis le dossier qui le contient) et l'installer :

```powershell
tar -czf urbex_viz.tgz urbex_viz
```

Puis **Administration > Applications > Installer une application**, ou glisser l'archive. Sur un
serveur d'essai, le dossier se pose directement dans `etc/apps/`. Rien à redémarrer : les
visualisations se lisent à chaque ouverture.

## Se servir d'une visualisation

### Dans un tableau classique

```xml
<viz type="urbex_viz.heatmap">
  <title>Événements par hôte et par heure</title>
  <search>
    <query>index=web | stats count by host, date_hour</query>
    <earliest>-24h</earliest><latest>now</latest>
  </search>
  <option name="urbex_viz.heatmap.unit">événements</option>
  <option name="urbex_viz.heatmap.color">$couleur$</option>
  <drilldown><set token="hote">$row.host$</set></drilldown>
</viz>
```

Chaque option porte le nom de la visualisation. Un clic envoie la ligne du résultat à `urbex.click`,
qui joue le `<drilldown>` du panneau ; sans `<drilldown>`, le front ouvre la recherche des événements
concernés, comme pour un graphique natif.

### Dans une Suite

```
--- extension name=urbex_viz.funnel title="Du panier à l'achat" options="unit=personnes"
index=web | stats count by etape
```

### Options communes

| Option | Effet |
|---|---|
| `unit` | écrit après les valeurs |
| `color` | 1 à 8 : couleur de la série ou de la gamme |
| `min`, `max` | bornes d'une gamme de couleurs ou d'un axe |
| `fill` | `1` : occuper la hauteur fixée par `height` |

Les valeurs sont du texte, comme dans toute extension : la visualisation lit `Number(row.champ)`.
Un champ à plusieurs valeurs est une liste, `_time` une date ISO.

## Le catalogue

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

## La galerie

`default/data/ui/views/galerie.xml` montre les treize visualisations avec des données d'essai
(`makeresults`) : aucune recherche ne lit un index, le tableau s'ouvre sur n'importe quel serveur.
Un menu déroulant change la couleur de toutes les visualisations, et un champ « choix » montre le
jeton que remplit un clic sur une catégorie.

Les recherches de la galerie séparent leurs lignes par de vrais retours à la ligne : Splunk ne lit pas
« `\r` » écrit en toutes lettres, et les nombres deviennent alors du texte. `tools/check-galerie.mjs`
le vérifie, avec la présence des fichiers et la cohérence des jetons.

## Les outils

| Outil | Ce qu'il fait |
|---|---|
| `node tools/check.mjs` | dessine chaque visualisation sans navigateur (clair, sombre, 900 puis 380 px, résultat vide, clic et clavier) et vérifie les règles du contrat |
| `node tools/serve.mjs` | sert le dépôt sur `http://127.0.0.1:5199` ; ouvrir `/examples/urbex_viz/tools/apercu.html` pour voir les visualisations dans le cadre réel du front, sans installer l'application |
| `node tools/check-set.mjs` | vérifie le filtrage au clic : un clic et la touche Entrée changent le jeton confié, et rien ne part quand aucun jeton n'est confié |
| `node tools/check-galerie.mjs` | vérifie `galerie.xml` : XML lisible, pas de « `\r` » littéral dans les recherches, fichiers présents, jetons cohérents |
| `node tools/build-world.mjs` | refabrique `world.js` à partir de Natural Earth |
| `node tools/splunk.mjs` | refabrique `appserver/static/visualizations/` et `default/visualizations.conf` pour Splunk Web ; `--check` dit s'ils sont à jour |
| `node tools/doc.mjs` | régénère le catalogue ci-dessus à partir des en-têtes des fichiers |

`tools/fixtures/<nom>.mjs` donne les données d'essai de chaque visualisation ; `CONTRAT.md` dit ce
que toutes ont en commun et comment en écrire une nouvelle.

## Ce que garantit le contrat

- les données s'écrivent avec `textContent`, jamais `innerHTML` ;
- tout ce qui se clique répond aussi au clavier ;
- une couleur ne dit jamais seule un état : un mot, un signe ou une flèche l'accompagne ;
- aucune mesure de texte : les largeurs sont estimées, donc rien ne déborde hors navigateur ;
- la hauteur suit le contenu, et `fill` occupe une hauteur fixée.

## Crédits

Les contours des pays viennent de Natural Earth (domaine public) par
[world-atlas](https://github.com/topojson/world-atlas) (licence ISC), réduits à 110 m et encodés
dans `appserver/static/extensions/world.js`. Le reste est écrit pour cette application.
