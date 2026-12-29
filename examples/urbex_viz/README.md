# urbex_viz — une bibliothèque de visualisations

Vingt-six visualisations pour les tableaux de bord classiques et les Suites, à installer comme une
application. Ce sont des **extensions** : un fichier HTML par visualisation, dessiné dans le cadre
isolé du front, sans session, sans réseau et sans droit particulier. Elles se comportent comme les
affichages natifs — thème clair et sombre, jetons, clic qui joue le `<drilldown>`, clavier, largeurs
étroites.

**Limite à connaître** : elles ne se lisent que dans le front qui sait les lire. Dans Splunk Web, un
panneau `<viz type="urbex_viz.nom">` affiche un simple tableau : Splunk attend d'autres objets (des
visualisations `visualization.js`) pour ce genre de panneau.

Ce que le front dessine déjà (colonnes, barres, courbes, aires, secteurs, nuages, bulles, jauges,
tableaux, valeurs uniques, événements, cartes à points, petits graphiques) n'est pas refait ici :
l'application apporte ce qui manque à un professionnel de la visualisation de données.

| Famille | Visualisations |
|---|---|
| Comparer | `bullet`, `dumbbell`, `slope`, `radar`, `pareto`, `waterfall` |
| Distribution | `boxplot`, `histogram`, `ridgeline`, `violin`, `beeswarm` |
| Part d'un tout | `funnel`, `waffle`, `treemap`, `sunburst`, `pyramid` |
| Flux et matrice | `sankey`, `heatmap`, `calendar`, `swimlane`, `parallel`, `chord`, `network` |
| Temps | `candlestick` |
| Géographie | `choropleth` |
| Chiffres clés | `sparklines` |

Pour des journaux, dix d'entre elles servent tous les jours : `heatmap`, `sankey`, `treemap`,
`choropleth`, `calendar`, `histogram`, `boxplot`, `swimlane`, `bullet` et `sparklines`. Les
autres sont des outils d'analyse plus ponctuels — comparaisons, distributions fines, finance — qui
complètent la bibliothèque sans la porter.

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

### `urbex_viz.beeswarm`

la distribution des valeurs individuelles le long d'un axe des valeurs ; chaque point est un enregistrement, ecarte verticalement pour que rien ne se chevauche.

- **Champs** — le premier champ numerique est la valeur (obligatoire) ; le champ suivant (facultatif) est la categorie, qui donne un essaim par categorie sur des lignes separees ; le champ d'apres (facultatif) est le libelle, ecrit dans l'infobulle. Sans champ numerique, un message le signale ; les valeurs non numeriques sont ignorees. Au-dela de 400 points dans un essaim, les points sont regroupes en barres de densite empilees (une barre par classe de valeurs, hauteur = nombre d'enregistrements).
- **Options** — unit (ecrit apres les valeurs), color (1 a 8 : couleur de la premiere serie, defaut 1), min, max (bornes de l'axe des valeurs), fill (1 : occuper la hauteur fixee par l'auteur), set (nom d'un jeton confie : filtre au clic sur la categorie, ou sur la valeur sans categorie).
- **Clic** — un point (ou une barre de densite) envoie sa ligne d'enregistrement, pour le champ de la valeur.

### `urbex_viz.boxplot`

une boite a moustaches par categorie (Q1, mediane, Q3, moustaches a 1,5 x IQR, valeurs extremes en points).

- **Champs** — le premier champ est la categorie, le premier champ numerique suivant est la valeur (une ligne par observation). Sans champ numerique, un message le signale ; les lignes sans valeur numerique sont ignorees.
- **Options** — unit (ecrit apres les valeurs), points (none | outliers | all ; defaut outliers), fill (1 : occuper la hauteur fixee par l'auteur), min, max (bornes de l'axe vertical), set (nom d'un jeton confie : filtre au clic sur la categorie), color (1 a 8 : couleur des boites, defaut 1).
- **Clic** — la boite envoie la premiere ligne de la categorie (champ categorie) ; un point envoie sa propre ligne (champ valeur).

### `urbex_viz.bullet`

un graphique a puces (bullet graph) par ligne : valeur, cible et bornes qualitatives.

- **Champs** — libelle, valeur, puis eventuellement une cible (3e champ) et des bornes qualitatives (champs numeriques suivants). Les lignes sans valeur numerique sont ignorees.
- **Options** — unit (ecrit apres les valeurs), target (nombre ou nom de champ : la cible ; par defaut le 3e champ), ranges (bornes des bandes, ex. « 50,80 » ; par defaut 50 % et 80 % du maximum), inverse (1 : une valeur basse est bonne), max (maximum de l'echelle), color (1 a 8, defaut 1), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne, pour le champ du libelle.

### `urbex_viz.calendar`

un calendrier de chaleur, une case par jour, coloree par la somme d'une mesure.

- **Champs** — une date (_time, ou le premier champ qui se lit comme une date) et une mesure (le premier champ numerique restant). Les lignes d'un meme jour sont additionnees.
- **Options** — unit (ecrit apres la valeur), color (1 a 8 : couleur de la serie, defaut 1), min, max (bornes de la couleur), firstDay (1 = lundi par defaut, 0 = dimanche), values (0 | 1 : ecrire la valeur dans la case quand la place le permet).
- **Clic** — la premiere ligne du jour, pour le champ de la date.

### `urbex_viz.candlestick`

des chandeliers (ouverture, haut, bas, cloture) dans le temps.

- **Champs** — une date (_time, ou le premier champ qui se lit comme une date), puis ouverture, haut, bas, cloture reconnus par leur nom (open/high/low/close, o/h/l/c, ouverture/haut/bas/cloture), sinon les quatre champs numeriques suivants dans cet ordre.
- **Options** — unit (ecrit apres les valeurs), up (1 a 8 : couleur de la hausse, defaut 3), down (1 a 8 : couleur de la baisse, defaut 8), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la bougie : la ligne du chandelier, pour le champ de la date.

### `urbex_viz.chord`

un diagramme en cordes, des flux entre categories dessines sur un cercle.

- **Champs** — source (premier champ), cible (deuxieme champ), valeur (premier champ numerique qui suit). Les lignes d'un meme couple sont additionnees ; les valeurs nulles ou negatives et les boucles sur un noeud sont ignorees. Au plus 40 noeuds sont traces (les plus grands), et un message le dit.
- **Options** — unit (ecrit apres la valeur), color (1 a 8 : couleur du premier noeud), pad (espace entre deux arcs, en radians ; defaut 0.02), fill (1 : occuper la hauteur fixee par l'auteur), set (jeton filtre au clic, facultatif).
- **Clic** — la corde envoie sa ligne (champ source) ; l'arc envoie la ligne de son plus grand flux (champ source ou cible). Avec set, la corde filtre sur son noeud source et l'arc sur son noeud.

### `urbex_viz.choropleth`

une carte du monde coloree par pays.

- **Champs** — le premier champ nomme le pays : nom anglais (celui de `iplocation`), nom francais, code ISO 3166-1 alpha-2 ou numerique. La mesure est le premier champ numerique qui suit ; plusieurs lignes pour un meme pays sont additionnees. Les pays viennent de world.js, un fichier de la meme application.
- **Options** — unit (ecrit apres la valeur), color (1 a 8 : couleur de la gamme), min, max (bornes de la gamme), projection (naturalEarth | equirect), values (0 | 1 : ecrire la valeur sur les grands pays), antarctica (1 : montrer l'Antarctique, qui prend la moitie de la carte), set (nom d'un jeton confie : filtre au clic sur le pays), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne du pays.

### `urbex_viz.dumbbell`

une comparaison de deux valeurs par ligne, deux points relies par un trait.

- **Champs** — le premier champ est le libelle, puis les deux champs numeriques suivants sont la valeur A et la valeur B. Les lignes sans les deux valeurs sont ignorees ; sans deux champs numeriques, un message le signale.
- **Options** — unit (ecrit apres les valeurs), sort (none | gap | a | b ; defaut gap : ecart decroissant), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne, pour le champ de libelle.

### `urbex_viz.funnel`

un entonnoir de conversion, une barre centree par etape, dans l'ordre de la recherche.

- **Champs** — etape, valeur. Les lignes sans valeur numerique sont ignorees.
- **Options** — unit (ecrit apres les valeurs), percent (0 | 1, defaut 1 : montrer la part de la premiere etape), set (nom d'un jeton confie : filtre au clic sur la categorie), color (1 a 8 : couleur de la serie, defaut 1).
- **Clic** — la ligne de l'etape, pour le champ de l'etape.

### `urbex_viz.heatmap`

une matrice de couleurs, une case par couple de deux champs.

- **Champs** — les deux premiers champs nomment la ligne et la colonne ; la mesure est le premier champ numerique qui suit. Plusieurs lignes pour une meme case sont additionnees.
- **Options** — unit (ecrit apres la valeur), color (1 a 8 : couleur de la serie), scale (linear | log), values (0 | 1 : ecrire la valeur dans la case), min, max (bornes de la couleur), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne de la case.

### `urbex_viz.histogram`

la distribution d'un champ numerique, en classes d'egale largeur.

- **Champs** — le premier champ qui contient des valeurs numeriques. Sans champ numerique, un message le signale.
- **Options** — bins (nombre de classes ; sinon Freedman-Diaconis, borne entre 5 et 60), unit (ecrit apres les valeurs), stats (0 | 1 : afficher n, moyenne et mediane, defaut 1), fill (1 : occuper la hauteur fixee par l'auteur), min, max (bornes de l'axe horizontal), color (1 a 8 : couleur des barres, defaut 1).
- **Clic** — la barre envoie la premiere ligne de la classe (champ numerique).

### `urbex_viz.network`

un graphe de relations entre entités, chaque ligne du résultat est un lien.

- **Champs** — source (premier champ), cible (deuxième champ), puis poids (troisième champ, facultatif : sans lui ou s'il n'est pas un nombre positif, chaque lien vaut 1). Un couple source/cible répété est additionné ; une ligne sans source ou sans cible est ignorée. Les nœuds sont les valeurs distinctes de source et de cible, et le poids d'un nœud est la somme des poids de ses liens. Si un champ manque, un message le dit.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : teinte des nœuds, 1 par défaut), max (poids maximal servant d'échelle à la taille des nœuds et à l'épaisseur des liens), set (nom d'un jeton confié : filtre au clic sur le nœud ou sur « source → cible »), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — un nœud envoie la ligne d'où il vient, pour le champ (source ou cible) où il figure ; un lien envoie sa ligne, pour le champ source.

### `urbex_viz.parallel`

des coordonnees paralleles, un axe vertical par champ numerique et une ligne par resultat.

- **Champs** — les champs numeriques deviennent les axes, dans l'ordre ; le premier champ non numerique, s'il existe, nomme la serie. Au plus 500 lignes sont tracees, et un message le dit.
- **Options** — unit (ecrit apres les valeurs), color (1 a 8 : couleur de la serie unique, defaut 1), fill (1 : occuper la hauteur fixee par l'auteur), min, max (ignores sur les axes automatiques).
- **Clic** — la ligne d'un resultat, pour le champ de la serie ou, a defaut, le premier champ numerique.

### `urbex_viz.pareto`

un diagramme de Pareto : barres triees par valeur decroissante et courbe du cumul en pourcentage.

- **Champs** — categorie, valeur. Les valeurs nulles ou negatives sont ignorees.
- **Options** — unit (ecrit apres les valeurs), limit (nombre maximal de barres, defaut 20 ; le reste est regroupe dans « Autres »), threshold (seuil en pourcentage, defaut 80), color (1 a 8, defaut 1), set (nom d'un jeton confie : filtre au clic sur la categorie), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la barre, pour le champ de la categorie (la barre « Autres » envoie la premiere ligne du groupe).

### `urbex_viz.pyramid`

une pyramide à deux côtés (pyramide des âges, répartition par tranche et par groupe).

- **Champs** — le premier champ (ou tranche) nomme la ligne, obligatoire ; viennent ensuite deux champs numériques, gauche et droite. Si gauche et droite manquent mais qu'un champ valeur et un champ groupe à exactement deux valeurs distinctes existent, les deux côtés sont reconstruits par somme ; sinon un message clair est affiché, rien n'est inventé.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : couleur de la série, défaut 1 ; le deuxième côté prend la série suivante), fill (1 : occuper la hauteur fixée par l'auteur), set (nom d'un jeton confié : filtre au clic sur la tranche).
- **Clic** — la ligne de la tranche (en reconstruction, la première ligne rencontrée pour cette tranche), pour le champ de la tranche ; le jeton reçoit le libellé de la tranche.

### `urbex_viz.radar`

un radar multivarie, un axe par champ numerique et une ligne par entite.

- **Champs** — si le premier champ n'est pas numerique, il nomme l'entite et les champs numeriques suivants sont les axes ; si tous les champs sont numeriques, la premiere ligne forme une seule serie sans nom. Il faut au moins trois axes.
- **Options** — unit (ecrit apres les valeurs), fill (0 | 1 : remplir le polygone, defaut 1), max (impose le maximum de tous les axes), fillHeight (1 : occuper la hauteur fixee par l'auteur), color (1 a 8 : couleur de la premiere serie, defaut 1).
- **Clic** — un sommet envoie la ligne de son entite, pour le champ d'entite (ou le premier champ d'axe).

### `urbex_viz.ridgeline`

une crête de densité par groupe, sur une échelle x commune, empilées de haut en bas dans l'ordre de la recherche.

- **Champs** — le premier champ nomme le groupe, le deuxième donne x (numérique, ou _time pour une date), le troisième (facultatif) pondère chaque observation.
- **Options** — bandwidth (largeur du noyau, dans l'unité de x ; sinon règle de Silverman), unit (écrit après les valeurs numériques ; les dates suivent timeZone), overlap (0.3 à 3 : chevauchement des crêtes ; 1.2 par défaut), set (nom d'un jeton confié : filtre au clic sur le groupe), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la crête, pour le champ du groupe (la première ligne du groupe).

### `urbex_viz.sankey`

un diagramme de flux, des noeuds en colonnes et des rubans dont la largeur suit la valeur.

- **Champs** — source, cible, puis la valeur (premier champ numerique qui suit). Plusieurs lignes pour un meme couple sont additionnees ; les valeurs nulles, negatives ou les boucles sur un noeud sont ignorees.
- **Options** — unit (ecrit apres la valeur), color (1 a 8 : couleur de la premiere colonne), set (nom d'un jeton confie : filtre au clic sur le noeud), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — un ruban envoie sa ligne ; un noeud envoie la ligne de son plus grand ruban.

### `urbex_viz.slope`

un graphique de pente (avant / apres), une ligne par element entre deux axes verticaux.

- **Champs** — le premier champ est le libelle, puis les deux champs numeriques suivants sont la valeur A (axe de gauche) et la valeur B (axe de droite). Les lignes sans les deux valeurs sont ignorees ; sans deux champs numeriques, un message le signale.
- **Options** — unit (ecrit apres les valeurs), sort (none | a | b ; defaut none : priorite des etiquettes et ordre de trace), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne, pour le champ de libelle.

### `urbex_viz.sparklines`

un tableau de courbes, une ligne par entite avec sa tendance et ses valeurs cles.

- **Champs** — libelle, puis un champ a plusieurs valeurs (liste de nombres) pour la courbe ; les autres champs numeriques s'ecrivent a droite. Une valeur non numerique de la liste est ignoree.
- **Options** — unit (ecrit apres les valeurs), color (1 a 8 : couleur de la courbe, defaut 1), stats (0 | 1 : afficher dernier, min et max, defaut 1), height (hauteur d'une ligne, defaut 22), min, max (bornes de la courbe), set (nom d'un jeton confie : filtre au clic sur le libelle), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne du tableau, pour le champ du libelle.

### `urbex_viz.sunburst`

des anneaux concentriques, un par niveau du chemin ; la part de chaque secteur suit sa valeur.

- **Champs** — de 2 à 4 champs de chemin, du plus général au plus précis, puis la valeur en dernier champ. Les valeurs nulles, non numériques ou négatives sont ignorées.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : couleur de départ ; 1 par défaut), inner (rayon du trou, de 0 à 0.8 ; 0.45 par défaut), set (nom d'un jeton confié : filtre au clic sur le secteur), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la part, pour le champ de son niveau (la première ligne qui la compose).

### `urbex_viz.swimlane`

des couloirs temporels, un couloir par entite, des segments colores par etat.

- **Champs** — entite, debut (_time ou une colonne de dates), puis fin (date) ou duree en secondes (champ duration, duree ou duree_s, ou valeurs numeriques petites), puis eventuellement un etat.
- **Options** — unit (unite affichee des durees, defaut s), state (nom du champ d'etat, defaut le champ suivant), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — le segment : la ligne du segment, pour le champ de l'entite.

### `urbex_viz.treemap`

un treemap « squarifié » : la surface de chaque case est proportionnelle à sa valeur.

- **Champs** — le premier champ nomme la case, le deuxième donne sa valeur, le troisième (facultatif) donne son groupe. Les valeurs nulles, non numériques ou négatives sont ignorées.
- **Options** — unit (écrit après les valeurs), color (1 à 8 : couleur du premier groupe, ou de la série quand il n'y a pas de groupe ; 1 par défaut), set (nom d'un jeton confié : filtre au clic sur la case), fill (1 : occuper la hauteur fixée par l'auteur).
- **Clic** — la ligne de la case, pour le champ du nom.

### `urbex_viz.violin`

une densite a noyau gaussien par categorie, tracee en miroir sur un axe commun, avec sa boite a l'interieur.

- **Champs** — le premier champ est la categorie, le premier champ numerique qui suit est la valeur (une ligne par observation). Un champ multivalue compte une observation par valeur ; les lignes sans valeur numerique sont ignorees. Chaque violon occupe au plus la largeur de sa case (forme normalisee sur son propre sommet).
- **Options** — unit (ecrit apres les valeurs), points (none | outliers | all ; defaut outliers), bandwidth (largeur du noyau, dans l'unite de la valeur ; sinon regle de Silverman par categorie), color (1 a 8 : couleur des violons, defaut 1), min, max (bornes de l'axe des valeurs), fill (1 : occuper la hauteur fixee par l'auteur), set (jeton filtre au clic, facultatif).
- **Clic** — la crete ou la boite envoie la premiere ligne de la categorie (champ categorie) ; un point envoie sa propre ligne (champ valeur). Avec set, la categorie cliquee est passee a urbex.set.

### `urbex_viz.waffle`

une grille de cases (100 par defaut) qui montre le poids de chaque categorie dans un total.

- **Champs** — nom, valeur. Les lignes sans valeur numerique sont ignorees ; une valeur negative ne compte pas.
- **Options** — unit (ecrit apres les valeurs), columns (nombre de colonnes, defaut 10), total (nombre de cases et base du calcul, defaut 100), set (nom d'un jeton confie : filtre au clic sur la categorie), color (1 a 8 : premiere couleur de la palette, defaut 1).
- **Clic** — une case envoie la ligne de sa categorie, pour le champ du nom.

### `urbex_viz.waterfall`

une cascade de variations cumulees, avec une barre de total depuis zero.

- **Champs** — libelle, valeur (variation), puis eventuellement un champ qui marque une ligne de total.
- **Options** — unit (ecrit apres les valeurs), total (nom du champ marquant un total, ou last : la derniere ligne est le total), fill (1 : occuper la hauteur fixee par l'auteur).
- **Clic** — la ligne de la cascade, pour le champ du libelle.

<!-- catalogue:fin -->

## La galerie

`default/data/ui/views/galerie.xml` montre les vingt-six visualisations avec des données d'essai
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
