# Suites : des pages écrites en recherches

État : **essai**. Ce document décrit l'idée, ses règles et ce qui reste à décider.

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

- un fichier de texte est une page (`web/src/suite/pages/<nom>.upl`) ;
- une page est une suite de blocs : un composant, puis la recherche qui l'alimente ;
- les paramètres d'une page sont dans son adresse.

Une liste d'hôtes, `hosts.upl` :

```
title="Hosts" range=-7d

--- text
Events of the `demo` index. Choose a host to see its **detail**.

--- table title="Hosts" link="host?name=$row.host$"
index=demo | stats count by host
```

Le détail d'un hôte, `host.upl`, ouvert à l'adresse `#p=host&name=web-01` :

```
title="Host $name$" range=-7d

--- chart type=line title="Errors on $name$"
index=demo host=$name$ status>=500 | timechart count

--- table title="Top addresses" link="https://example.com/search?q=$row.uri$"
index=demo host=$name$ | top uri
```

| Ligne | Attributs |
|---|---|
| en-tête de la page | `title`, `range` (période jusqu'à maintenant, `-24h` par défaut) |
| `--- table` | `title`, `link` : la ligne entière est un lien |
| `--- chart` | `title`, `type` : `line` (par défaut), `area`, `column`, `bar`, `pie` |
| `--- text` | `title` ; titres `#`, listes `-`, `**gras**`, `` `code` ``, `[lien](page?nom=valeur)` |

`$nom$` est un paramètre de l'adresse, `$row.champ$` une valeur de la ligne, dans `link`
seulement, et `$$` un dollar. Les noms `p`, `d`, `q`, `r` et `alerts` sont pris par
l'application. Une page fautive affiche l'erreur et sa ligne.

L'état étant dans l'adresse, le bouton retour, le rechargement et le partage d'un lien
fonctionnent sans rien ajouter.

## Depuis un tableau classique

Un tableau classique ouvre une page comme il ouvrirait une autre vue, par un drilldown
ordinaire ; son XML reste valide dans Splunk :

```xml
<drilldown>
  <link>/app/search/host?name=$click.value|u$</link>
</drilldown>
```

- La page s'ouvre si aucune vue ne porte ce nom ; une vue du même nom passe avant. Ses
  paramètres sont ceux du lien, sans `form.`.
- Le retour du navigateur ramène au tableau, avec ses saisies ; de même entre deux tableaux.
- Splunk Web répond que la vue n'existe pas, tant que les pages ne sont pas enregistrées
  dans des vues.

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
- Une valeur qui contient `*` ou une plage d'adresses (`10.0.0.0/8`) est refusée : Splunk
  l'élargit même entre guillemets, et `\*` ne l'échappe pas. De même pour trois accents
  graves, qu'urbex lit comme un commentaire même dans une chaîne.
- Dans une adresse, elle est encodée ; dans un titre ou un texte, elle s'affiche comme du texte.
- Un lien ne mène qu'à une autre page ou à une adresse `http(s)`, dont le serveur est écrit
  dans la page.
- Un paramètre absent ou vide est signalé, et aucune recherche n'est lancée.
- Les commandes qui écrivent ou agissent (`outputlookup`, `delete`, `sendemail`…) sont refusées.

Restent à la charge de l'auteur : un paramètre utilisé comme motif (`like`, `match`) ou
comme nom de table (`inputlookup $nom$`) laisse le lien choisir ce motif ou cette table.

## Pourquoi ne pas forker SQLPage

SQLPage est libre (MIT) et écrit en Rust, donc un fork est possible. Mais son cœur est la
lecture du SQL, la connexion aux bases et le passage des paramètres : tout cela serait à
remplacer. Il resterait surtout les composants d'affichage, dont ce front a déjà
l'essentiel. Un fork demanderait aussi un serveur de plus à côté de Splunk, à relier à ses
comptes, et un suivi permanent de leurs versions.

Cet avis repose sur la documentation de SQLPage, pas sur une lecture de son code.

## L'essai

Trois composants (`table`, `chart`, `text`), des liens avec paramètres, et des pages
d'exemple livrées avec le front : une liste, puis ses détails.

Il est concluant si, pour un même besoin, une page est nettement plus simple à écrire et à
relire que le tableau classique équivalent. Sinon il se retire sans toucher au reste.

## Où ranger les pages

Elles sont livrées avec le front, donc communes à tous et non modifiables. Pour les
enregistrer, la réponse proposée est **une vue XML qui contient la page** : un petit tableau
classique valide, dont un panneau HTML porte le texte de la page.

| | Splunk | urbex |
|---|---|---|
| **Vue XML** (`data/ui/views`) | droits et partage par page (`/acl`) ; rien à installer | lecture et écriture faites ; `/acl` manque, donc page privée, ou commune par un administrateur (`nobody`) |
| Fichier de configuration (`configs/conf-suites`) | droits par page ; textes de plusieurs lignes à échapper | route absente |
| KV Store | droits par collection, pas par page ; collection à créer d'abord | absent (tables CSV seulement) |

- Le front sait déjà lire, créer et modifier des vues ; elles se sauvegardent avec leur application.
- Dans Splunk Web, la vue s'ouvre et peut dire où lire la page. Le texte va dans un `CDATA`,
  pas dans un commentaire XML, où `--` est interdit.
- À faire : la route `/acl` dans urbex, écarter ces vues de la liste des tableaux, et
  vérifier sur Splunk qu'une telle vue est enregistrée telle quelle. Une page reçue
  d'autrui se traite comme un tableau importé.

## À décider ensuite

- **Formulaires** : filtrer se fait par l'adresse. Écrire des données (`outputlookup`,
  `collect`) demande une confirmation et une protection contre les liens piégés.
- **Période** : elle est fixée par page et ne suit pas les liens.
- **Composants** : carte, valeur unique, liste, onglets, page incluse dans une autre.
- **Éditeur** : texte seul, ou aperçu à côté du texte.
