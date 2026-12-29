# Suites : des pages écrites en recherches

Ce document décrit l'idée, ses règles et ce qui reste à décider. Pour savoir quand préférer une
Suite à un tableau de bord, voir [Suites et tableaux de bord](suites-et-tableaux.md).

## Pourquoi

Un tableau de bord Simple XML fixe sa structure d'avance. Son drilldown sait changer des
jetons, montrer ou cacher un panneau, ou ouvrir une autre vue. Dès qu'un clic doit mener à
un vrai détail (une page par hôte, par utilisateur, par commande), il faut empiler jetons
et panneaux cachés, et le tableau devient difficile à lire et à modifier.

Une Suite, un ensemble de pages reliées, prend le problème autrement : **un clic ouvre une autre page**, avec ses propres
recherches et sa propre mise en forme.

## Le modèle

Il est inspiré de [SQLPage](https://sql-page.com), qui construit des sites avec des
fichiers SQL :

- une Suite est un texte, fait de pages ; la première s'ouvre d'abord ;
- une page est une suite de blocs : un composant, puis la recherche qui l'alimente ;
- les paramètres d'une page sont dans son adresse.

```
title="Web" range=-7d

=== hosts title="Hosts"

--- text
Events of the `demo` index. Choose a host to see its **detail**.

--- table title="Hosts" link="host?name=$row.host$"
index=demo | stats count by host

=== host title="Host $name$"

--- chart type=line title="Errors on $name$"
index=demo host=$name$ status>=500 | timechart count

--- table title="Top addresses" link="https://example.com/search?q=$row.uri$"
index=demo host=$name$ | top uri
```

Un clic sur `web-01` ouvre la page `host`, à l'adresse
`#p=search/web&page=host&name=web-01`.

| Ligne | Attributs |
|---|---|
| en-tête de la Suite | `title`, `range` (période jusqu'à maintenant, `-24h` par défaut) |
| `=== nom` | `title`, `range` si elle diffère de celle de la Suite |
| `--- table` | `title`, `link` : la ligne entière est un lien |
| `--- list` | `title`, `link` : un élément par ligne de résultat, voir [Listes](#listes) |
| `--- chart` | `title`, `type` : `line` (par défaut), `area`, `column`, `bar`, `pie` |
| `--- single` | `title`, `link`, `unit`, `caption`, `levels` : une valeur unique, voir plus bas |
| `--- map` | `title`, `link` : une carte des colonnes `latitude` et `longitude` (`geostats`) |
| `--- tab` | `name`, `title` : les blocs qui suivent vont dans cet onglet |
| `--- include` | `page` : les blocs d'une autre page, voir [Pages incluses](#pages-incluses) |
| `--- write` | `title`, `fields`, `button` : écrit dans une table ou un index, voir [Écriture](#écriture) |
| `--- field` | `name`, `title`, `default`, `values` : décrit un champ du bloc `write` qui précède |
| `--- extension` | `name`, `title`, `link`, `options`, `sets`, `height` : un affichage ajouté par une application, voir [Extensions](extensions.md) |
| `--- text` | `title` ; titres `#`, listes `-`, `**gras**`, `` `code` ``, `[lien](page?nom=valeur)` |
| `--- input` | `name`, `title`, `default`, `values`, `multiple` : un champ de la page, voir ci-dessous |

`width` place aussi un bloc à côté des autres, voir [Blocs côte à côte](#blocs-côte-à-côte).

`$nom$` est un paramètre de l'adresse, `$row.<fieldname>$` une valeur de la ligne, dans `link`
seulement, et `$$` un dollar. Les noms `p`, `page`, `tab`, `earliest`, `latest`, `d`, `q`, `r` et
`alerts` sont pris par l'application. Un lien vise une page de la même Suite ou une adresse
`http(s)`. Une Suite fautive affiche l'erreur et sa ligne, et ne peut pas s'enregistrer.

## Période

Chaque page a un sélecteur de période. Le choix va dans l'adresse (`earliest`, `latest`) et
**suit les liens d'une page à l'autre**. Un lien peut fixer la sienne :
`link="host?name=$row.host$&earliest=-1h"`. Les périodes en temps réel (`rt…`) sont refusées.

L'état étant dans l'adresse, le bouton retour, le rechargement et le partage d'un lien
fonctionnent sans rien ajouter.

## Champs

```
=== traffic title="Traffic, status $status$"

--- input name=status title="Status" default="*" values="200,404,500"

--- input name=host title="Host" default="*"
index=web | stats count by host

--- input name=user title="User" default="*"

--- table title="Requests"
index=web status=$status$ host=$host$ user=$user$ | stats count by uri
```

Un champ remplit le paramètre de son nom. Son choix va dans l'adresse, comme un clic, et seules
les recherches qui l'utilisent repartent. Les champs s'affichent en haut de la page, dans leur ordre.

- La liste vient de `values`, ou d'une recherche : sa première colonne donne les valeurs, et une
  colonne `label`, si elle existe, les noms affichés. Sans l'un ni l'autre, on tape le texte.
- `default` vaut quand l'adresse ne dit rien. Sans lui, la page attend que le champ soit rempli.
- `default="*"` ajoute « Tous ». Il ne marche que dans la partie `search` : `where a=$x$`
  comparerait à une étoile, et `host=*` écarte les événements sans champ `host`.
- Une liste peut dépendre d'un autre champ. Changer ce dernier la ramène à sa valeur par défaut.
- Un lien vers une autre page ne transmet pas un champ resté sur « Tous ».
- `multiple=yes` permet plusieurs choix d'une liste. Le paramètre s'écrit alors
  `host IN ($host$)`, seule forme acceptée. Le choix part quand la liste se ferme. Dans
  l'adresse, le paramètre se répète : `host=web-01&host=web-02`.
- Essayé sur urbex et sur Splunk 10.9.

## Blocs côte à côte

```
--- chart width=2/3 title="Requests"
index=web | timechart count by status

--- table width=1/3 title="Top hosts"
index=web | stats count by host
```

- `width` vaut `1/2`, `1/3`, `2/3`, `1/4` ou `3/4`, sur tous les blocs sauf les champs et les onglets.
- Les blocs qui ont une largeur se suivent sur une ligne tant qu'ils y tiennent. Un bloc sans
  `width` prend toute la page et commence une nouvelle ligne.
- Sur un écran étroit, ou dans un aperçu étroit, chaque bloc reprend toute la largeur.

## Pages incluses

```
=== web title="Web"

--- include page=filters

--- table title="Requests"
index=web host=$host$ | stats count by uri

=== errors title="Errors"

--- include page=filters

--- table title="Errors"
index=web host=$host$ status>=500 | stats count by uri

=== filters

--- input name=host title="Host" default="*"
index=web | stats count by host

--- single title="Events"
index=web host=$host$ | stats count
```

- `include` met à cet endroit les blocs d'une autre page de la Suite. Ses champs et ses
  paramètres deviennent ceux de la page qui l'inclut ; son titre et sa période ne servent pas.
- La page incluse reste une page ordinaire : l'aperçu la montre seule quand le curseur y est.
  Écrite après les autres, elle ne s'ouvre que par un lien.
- Elle peut en inclure une autre, mais pas elle-même, et ne peut pas avoir d'onglets. Elle peut
  être incluse dans un onglet.

## Listes

```
--- list title="Hosts" link="host?name=$row.host$"
index=web | stats count as events max(_time) as _time values(path) as description by host
| table host description events _time
```

- La première colonne donne le titre de l'élément, ou celle nommée `title`. Une colonne
  `description` s'écrit dessous. Les autres suivent, avec leur nom ; une valeur vide est omise.
- Une valeur multiple s'écrit sur une ligne, séparée par des virgules.
- L'élément entier est un lien. L'ordre est celui de la recherche, par pages de 20.

## Valeurs uniques et onglets

```
--- single title="Errors" caption="last 24 hours" levels="10,50" link="errors"
index=web status>=500 | stats count

--- single title="Requests"
index=web | timechart count

--- tab name=hosts title="Hosts"

--- table
index=web | stats count by host

--- tab name=map title="Map"

--- map title="Visitors"
index=web | iplocation clientip | geostats count
```

- Les valeurs uniques qui se suivent se placent côte à côte, sans `width`. Avec `_time` (`timechart`), la
  dernière valeur s'affiche avec sa tendance et sa courbe.
- `levels` prend un à trois seuils et colore du vert au rouge. Écrits en décroissant
  (`levels="99,95"`), c'est une valeur basse qui est rouge.
- Les blocs écrits avant le premier onglet restent toujours visibles. **Seul l'onglet ouvert
  lance ses recherches.** Il est dans l'adresse : `link="host?name=$row.host$&tab=errors"`
  ouvre la page sur cet onglet.
- Essayé sur urbex et sur Splunk 10.9, comme le choix multiple.

## Écriture

```
=== host title="Host $name$"

--- write title="Add a note" fields="note" button="Add"
| makeresults | eval host=$name$, note=$note$, at=now()
| table host note at | outputlookup append=true notes.csv

--- table title="Notes"
| inputlookup notes.csv | search host=$name$
```

- `fields` nomme les textes à saisir. Ils sont tous obligatoires, propres au bloc, et ne vont pas
  dans l'adresse.
- `--- field`, juste après le bloc, décrit un de ces champs : son titre, sa valeur de départ, et sa
  liste de choix, prise dans `values` ou dans une recherche, comme pour un champ de page :

  ```
  --- write title="Follow up" fields="status,owner,note" button="Save"
  | makeresults | eval host=$name$, status=$status$, owner=$owner$, note=$note$
  | table host status owner note | outputlookup append=true follow.csv

  --- field name=status title="Status" values="open,handled" default=open

  --- field name=owner title="Owner"
  | inputlookup team.csv | table user
  ```

  Cette recherche peut utiliser les paramètres de la page, pas les autres champs du bloc.
- **Rien ne s'écrit à l'ouverture d'une page ou d'un lien.** Le bouton ouvre une confirmation, qui
  montre la recherche exacte et dit si elle ajoute des lignes ou remplace toute la table.
- La recherche finit par un seul `outputlookup` ou `collect`, dont la destination est écrite dans la page. Aucune
  autre commande qui agit n'est admise, ni macro, ni commentaire : la confirmation doit tout montrer.
- Une fois l'écriture faite, les autres blocs de la page relisent leurs données.
  Avant la première écriture, une recherche qui lit la table ne trouve rien, ou dit qu'elle n'existe pas.
- Les droits sont ceux du compte : Splunk et urbex demandent la capacité `output_file`,
  ou `run_collect` pour `collect`.
- Une valeur saisie peut contenir `*` ou une plage d'adresses si elle ne sert que dans `eval`.
- `outputlookup` et `collect` sont essayés sur urbex et sur Splunk 10.9.

`collect` ajoute des événements à un index, où ils restent et s'accumulent avec leur date :

```
--- write title="Mark as handled" fields="note" button="Handled"
| makeresults | eval host=$name$, note=$note$ | collect index=notes sourcetype=note
```

- L'index doit exister. S'il n'est pas connu du serveur, la confirmation le signale : une tête de
  recherche Splunk peut ignorer les index de ses indexeurs.
- Les options admises sont `index`, `source`, `sourcetype`, `host`, `marker` et `addtime`. Les index
  internes (`_…`) sont refusés. Dans Splunk, un `sourcetype` autre que `stash` compte dans la licence.
- `host` devient `orig_host` dans l'événement écrit, comme `source` et `sourcetype`.
- La page relit ses données aussitôt, puis cinq secondes plus tard, le temps de l'indexation.

## Depuis un tableau classique

Un tableau classique ouvre une Suite comme il ouvrirait une autre vue, par un drilldown
ordinaire ; son XML reste valide dans Splunk :

```xml
<drilldown>
  <link>/app/search/web?page=host&amp;name=$click.value|u$&amp;earliest=$earliest$&amp;latest=$latest$</link>
</drilldown>
```

- `earliest` et `latest` transmettent la période, comme entre deux tableaux de Splunk : sans
  eux, la page prend la sienne. `$earliest$` et `$latest$` sont les bornes de ce qui est
  cliqué, donc celles d'un seul point sur un graphique dans le temps.
- Le retour du navigateur ramène au tableau, avec ses saisies ; de même entre deux tableaux.

## Règles

1. **Le langage ne change pas.** Une page contient des recherches ordinaires, qui se
   copient telles quelles dans l'écran de recherche une fois les paramètres remplacés.
   L'affichage se décide dans l'en-tête du bloc, jamais par une commande ajoutée à UPL.
2. **Splunk et urbex.** Les pages passent par l'API REST commune, dans le navigateur, avec
   le compte de l'utilisateur : ses droits s'appliquent, et Splunk n'a rien à installer.
3. **À côté de Simple XML, pas à la place.** Les tableaux classiques restent le format
   compatible avec Splunk. Une Suite ne s'ouvre que dans ce front.
4. **Une valeur reste une valeur.** Voir ci-dessous.

## Sécurité

SQLPage transmet les paramètres à la base séparément de la requête. UPL n'a pas
d'équivalent : une valeur est insérée dans le texte de la recherche. Sans précaution, un
lien piégé pourrait y ajouter une commande.

- Dans une recherche, un paramètre est toujours mis entre guillemets et échappé. Il n'y a
  pas de forme brute.
- Il doit être une valeur entière : `host=$nom$`. La page est refusée s'il est dans des
  guillemets, une macro ou un commentaire, collé à un autre texte, ou à la place d'une
  commande : les guillemets ajoutés n'y protégeraient pas.
- Seul l'auteur peut élargir : `*` n'est accepté que s'il est écrit dans `default`.
- Une valeur qui contient `*` ou une plage d'adresses (`10.0.0.0/8`) est refusée : Splunk
  l'élargit même entre guillemets, et `\*` ne l'échappe pas. De même pour trois accents
  graves, qu'urbex lit comme un commentaire même dans une chaîne.
- Dans une adresse, elle est encodée ; dans un titre ou un texte, elle s'affiche comme du texte.
- Un lien ne mène qu'à une autre page ou à une adresse `http(s)`, dont le serveur est écrit
  dans la page.
- Un paramètre absent ou vide est signalé, et aucune recherche n'est lancée.
- Les commandes qui écrivent ou agissent (`outputlookup`, `delete`, `sendemail`…) sont refusées,
  sauf `outputlookup` et `collect` dans un bloc `write`, après confirmation.

Restent à la charge de l'auteur : un paramètre utilisé comme motif (`like`, `match`) ou
comme nom de table (`inputlookup $nom$`) laisse le lien choisir ce motif ou cette table.

## Pourquoi ne pas forker SQLPage

SQLPage est libre (MIT) et écrit en Rust, donc un fork est possible. Mais son cœur est la
lecture du SQL, la connexion aux bases et le passage des paramètres : tout cela serait à
remplacer. Il resterait surtout les composants d'affichage, dont ce front a déjà
l'essentiel. Un fork demanderait aussi un serveur de plus à côté de Splunk, à relier à ses
comptes, et un suivi permanent de leurs versions.

Cet avis repose sur la documentation de SQLPage, pas sur une lecture de son code.

## Où sont les Suites

Une Suite est enregistrée dans **une vue classique valide**, dont un panneau HTML porte le
texte dans un `CDATA`. Elle a donc les droits et la sauvegarde d'une vue, et Splunk n'a rien à
installer. Splunk Web montre ce texte et dit où l'ouvrir.

- « Nouveau » crée une Suite privée de trois pages reliées, dans l'application `search`.
- L'éditeur montre la page à côté du texte. L'aperçu suit le curseur d'une page à l'autre, et se
  met à jour quand la frappe s'arrête, si le texte est juste. **Seules les recherches modifiées
  repartent.** Un paramètre qui manque se remplit au-dessus de l'aperçu, ou en cliquant sur un lien.
- Le texte est en couleurs, et l'éditeur propose la suite : composants, attributs, pages d'un
  lien et leurs paramètres, colonnes, commandes, champs, index et hôtes. Tab accepte, Échap ferme,
  Ctrl+Espace redemande. Les champs et leurs valeurs
  sont ceux que nomme la Suite, puis **ceux des données** : quand la frappe s'arrête, l'éditeur
  regarde 500 événements de la recherche en cours, sur la période de la page. Les paramètres et
  les sous-recherches n'y filtrent pas, et une recherche de plus de 10 secondes est abandonnée.
- Le front reconnaît ces vues à leur contenu et les écarte de la liste des tableaux.
- Essayé sur urbex et sur Splunk 10.9, qui rend le texte enregistré à l'identique.

## Partage

« Partager » ouvre une Suite à d'autres comptes, avec les droits ordinaires d'une vue. Les
tableaux classiques ont le même bouton.

- Elle est visible par son propriétaire seul, par les utilisateurs de son application, ou
  par ceux de toutes les applications.
- Chaque rôle peut l'ouvrir, ou aussi la modifier. Une Suite partagée se modifie sur place,
  pour tout le monde.
- Seul un rôle qui écrit dans l'application peut y partager (`admin` et `power` dans `search`).
- Partager une Suite ne donne pas accès aux données : les recherches gardent les droits de
  la personne qui ouvre la page.
- Essayé sur urbex avec deux comptes, et sur Splunk 10.9 avec le compte `admin` seul.

## À décider ensuite

