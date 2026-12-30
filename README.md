# urbex-front

Front web de recherche et de visualisation pour Splunk, avec un Splunk local en container Podman.

## Mise en route

1. Placer le paquet `splunk-*-linux-amd64.tgz` dans `Downloads` (ou passer `-Tgz chemin`).
2. Lire les [Splunk General Terms](https://www.splunk.com/en_us/legal/splunk-general-terms.html), puis :

   ```powershell
   .\start.ps1 -AcceptLicense
   ```

   Le front est sur http://localhost:8180. Après une modification du front seul : `.\start.ps1 -FrontOnly`.

3. Injecter les données de démo (index `demo`) une fois Splunk `healthy` :

   ```powershell
   node demo\generate.mjs          # 7 jours d'historique
   node demo\generate.mjs --live   # puis un flux continu
   ```

Pour développer le front avec rechargement à chaud, sur http://localhost:5180 :

```powershell
cd web
npm install
npm run dev
npm test
```

Après un redémarrage de Windows : `podman machine start`, puis `podman start splunk-local urbex-front urbex-collector`.

Compte `admin`, mot de passe dans `.env` (généré au premier démarrage, hors git).

Sans Splunk ni container : [urbex](https://github.com/INTARYNX/urbex) se construit avec ce front à l'intérieur et tient en un seul programme (`URBEX_FRONT`, voir son README).

## Ajouter des fichiers

Dans Recherche, « Ajouter des fichiers », ou les déposer n'importe où sur la page : journaux, CSV, TSV, JSON. Le type de source est déduit du nom et se corrige avant l'envoi. Avec urbex seulement, jusqu'à 512 Mo par fichier ; il faut `edit_tcp`.

## Logs des containers Podman

```powershell
.\start.ps1 -FrontOnly -Collect              # collecteur dans un container, suit les containers en cours
.\start.ps1 -FrontOnly -Collect -Only enli  # seulement ceux dont le nom commence ainsi
```

Le container `urbex-collector` reçoit le socket Podman : il a le contrôle complet de Podman.
Sans container : `node collect\podman-logs.mjs` (ne pas lancer les deux à la fois, les entrées seraient en double).
Les adresses e-mail sont remplacées par `<email>` avant l'envoi (`--keep-emails` en mode script pour les garder).

Les entrées arrivent dans l'index `podman` : `host` est le nom du container, `severity` vaut `error`, `warning` ou `info` (déduit du texte).
Le collecteur reprend où il s'était arrêté. Ces logs peuvent contenir d'autres données personnelles (noms, identifiants), et la licence Free plafonne à 500 Mo/jour.

## Langue

L'interface existe en français et en anglais. Elle suit la langue du navigateur ; la liste en haut à droite permet d'en choisir une autre. Les dates et les nombres suivent aussi.
Pour ajouter une langue : copier `web/src/lang/fr.js`, le traduire, et le déclarer dans `web/src/i18n.js`. Dans le code, tout texte affiché s'écrit en anglais dans `tr('…')` ; `npm test` signale les traductions manquantes.

## Tableaux de bord

Les tableaux sont ceux de Splunk, au format classique (Simple XML) : on ouvre ceux des applications installées, on importe un fichier `.xml`, et ce qu'on crée ici s'ouvre aussi dans Splunk Web.
« Ajouter à un tableau de bord » enregistre la dernière recherche, avec sa période, comme panneau d'un tableau neuf ou existant.

### Ce qui s'affiche

- Éléments : graphiques (colonnes, barres, courbes, aires, secteurs, nuages, bulles, jauges), tableaux et leurs formats, valeurs uniques, événements, cartes à points, HTML, petits graphiques (trellis).
- Saisies : période, listes, choix multiples, cases, boutons radio, liens, texte, bouton d'envoi.
- Jetons : `$nom$`, filtres `|s |h |u |n`, `<init>`, `<change>`, `<condition>`, `<eval>`, `depends`/`rejects`, `$job.…$`, `$result.…$`, `form.…` dans l'adresse.
- Recherches de base et leurs suites, rapports enregistrés, actualisation.
- Clics : `$click.…$`, `$row.…$`, `$trellis.…$`, `$earliest$`/`$latest$` ont les valeurs relevées sur Splunk 10.9. Sans `<drilldown>`, un clic ouvre la recherche des événements concernés, comme dans Splunk.

Ne s'affichent pas : Dashboard Studio, les visualisations de Splunk ajoutées par une application et les cartes choroplèthes (leurs données apparaissent en tableau).
Un tableau dont les recherches écrivent ou agissent (`outputlookup`, `delete`, `sendemail`…) attend votre accord avant de les lancer.

### Éditeur visuel

« Modifier » ouvre l'éditeur : ajouter, glisser, dupliquer et retirer des panneaux, régler la recherche, la période, l'affichage, les saisies, les jetons et l'action au clic, défaire et refaire.
La liste des jetons dit où chacun est posé et utilisé, et signale ceux que rien ne pose.
L'éditeur modifie le XML en place : ce qu'il ne sait pas régler est gardé, et reste accessible par « XML » (un élément) ou « Source » (le tableau). Il peut seulement changer l'écriture des guillemets et des entités, et récrit les balises d'avant Splunk 6.2 comme le fait Splunk.
Enregistrer un tableau d'application le modifie pour l'utilisateur courant, selon les droits que donne Splunk.

## Modules

Une application Splunk qui a un menu (`data/ui/nav/default.xml`) devient un module : un onglet, ses pages, son accueil. C'est la façon d'ajouter un outil sans toucher au front : on le crée, ou on le demande à une IA, qui trouve les règles dans [AGENTS.md](AGENTS.md). Voir [Créer une application](docs/apps.md#en-faire-un-module--un-onglet-et-un-menu).

Chacun choisit dans Réglages le module qui s'ouvre à la connexion.

## Administration

L'onglet apparaît aux comptes qui peuvent gérer des index, des entrées, des tables de correspondance, des applications, la configuration, des comptes ou des rôles, sur urbex comme sur Splunk :

- **Serveur** : version, démarrage, taille des index, place sur les disques.
- **Index** : événements, taille, dates ; créer, supprimer, régler la durée et les tailles gardées, le dossier d'archive ; « Buckets » montre les fichiers de l'index par état (hot, warm, cold) et ferme ceux en écriture.
- **Entrées** : fichiers surveillés, ports TCP et UDP, jetons HTTP et port de la collecte ; créer, régler, couper, supprimer.
- **Forwarders** : les machines qui envoient depuis un jour, forwarders de Splunk et `urbex-forwarder` ensemble : adresse, version, volume reçu, dernière nouvelle ; une machine muette depuis deux minutes passe en tête. « Raccorder une machine » donne `outputs.conf` et `inputs.conf` prêts à copier. Les ports de réception s'ouvrent et se ferment ici. Il faut `admin_all_objects`.
- **Déploiement** : les applications que les forwarders viennent chercher, ceux de Splunk et `urbex-forwarder`. Machines gérées, avec leurs classes et l'état de chaque application ; classes de serveurs à créer, régler, supprimer ; `deploymentclient.conf` prêt à copier pour une nouvelle machine. Avec urbex, une archive se dépose d'ici ; avec Splunk, l'application se pose dans `etc/deployment-apps`. Sur Splunk, le redémarrage affiché pour une application rangée dans plusieurs classes ne distingue pas les classes. Il faut `list_deployment_server`, et `edit_deployment_server` pour changer.
- **Tables de correspondance** : envoyer un fichier CSV (virgule, point-virgule ou tabulation ; UTF-8 ou Windows), avec un aperçu avant l'envoi ; voir, télécharger, remplacer, supprimer. L'API de Splunk ne reçoit pas de fichier : le front écrit la table par une recherche `outputlookup`, la même sur urbex. Splunk garde donc une copie du contenu dans `_audit`. Une grande table passe par une table provisoire, pour ne jamais en laisser une à moitié écrite. Les fichiers `.gz`, `.kmz` et `.mmdb` ne s'envoient pas d'ici ; une définition de lookup se règle dans Configuration, Transformations. Il faut `output_file` et `upload_lookup_files`.
- **Applications** : version, état ; activer, désactiver, supprimer. Avec urbex, déposer une archive montre ce qu'elle contient avant de l'installer ; avec Splunk, l'installation passe par Splunk Web.
- **Configuration** : les fichiers `.conf` du serveur, avec les mêmes écrans et les mêmes appels sur Splunk et urbex : serveur, chiffrement, cluster, courriel, types de source, transformations, ports chiffrés, macros, types d'événements, tags. Avec urbex s'ajoutent les sources distantes, les sorties et les lookups de bases. « Tous les fichiers .conf » ouvre le reste, clé par clé. Il faut `admin_all_objects`.
- **Comptes** : créer, modifier, supprimer ; rôles, mot de passe, fuseau.
- **Rôles** : héritage, index lisibles, filtre d'événements, capacités.

Quand un changement attend un redémarrage, un bandeau le dit et propose de redémarrer (`restart_splunkd`). urbex nomme les réglages en attente ; Splunk n'annonce rien pour un fichier `.conf`, le bandeau suit alors la page modifiée. Changer l'adresse ou le chiffrement de l'API demande de changer aussi `SPLUNK_URL`.

Baisser une limite d'un index en retire les plus anciens événements ; l'écran le demande avant.

## Jeux de données

Un jeu de données est une recherche qui porte un nom, avec ses champs et ses sous-ensembles. C'est un data model de Splunk : même format, mêmes droits, lisible et modifiable des deux côtés.

- **Créer** : lancer une recherche d'événements, puis « Enregistrer comme jeu de données ». Les champs trouvés sont repris avec leur type ; les `eval` et `rex` de la recherche deviennent des champs calculés.
- **Contenu** : pour chaque champ, la part des événements qui le remplit, le nombre de valeurs distinctes et les valeurs les plus fréquentes, mesurés sur les 10 000 derniers événements. Un champ calculé s'essaie avant d'être enregistré. Splunk arrête de compter les valeurs distinctes à 500 : la page affiche alors « ≥ 500 ».
- **Sous-ensembles** : une condition ajoutée à l'ensemble choisi, avec le nombre d'événements de chacun.
- **Explorer** : une mesure, un regroupement, des filtres, dans le temps ou non. La page montre le graphique et la recherche produite, qui s'ouvre dans la recherche ou s'ajoute à un tableau de bord. L'adresse garde les choix.
- **Vitesse** : un résumé tenu par le serveur (l'accélération des data models) pour la période choisie. Il faut un jeu de données partagé.

Les ensembles de transactions, les lookups et la géolocalisation d'un data model existant sont gardés tels quels, mais ne se modifient pas ici.

## Suites : des pages écrites en recherches

Une Suite est un ensemble de pages reliées : un seul texte, où chaque recherche alimente un tableau ou un graphique et où un clic ouvre une autre page, y compris depuis un tableau classique. La période choisie suit d'une page à l'autre. Une Suite s'enregistre dans une vue classique. Voir [ce qu'elles apportent par rapport à un tableau de bord](docs/suites-et-tableaux.md) et [leur syntaxe](docs/suites.md).

## Bases

Avec urbex, l'onglet « Bases » déclare des connexions à PostgreSQL, SQL Server, Oracle et ClickHouse, les teste, et planifie des lectures : les lignes d'une requête deviennent des événements d'un index. Le bouton « Tables » montre ce que le compte de la connexion peut lire, avec les colonnes et les premières lignes ; de là, un clic ouvre la recherche ou prépare une lecture planifiée. « Ajouter à des événements » écrit la recherche `dbxlookup` qui complète des événements avec une table, par exemple le nom du client à partir de `client_id`, et compte ceux qui ont trouvé leur ligne. Un changement vaut tout de suite. L'onglet n'apparaît que pour les comptes qui ont droit aux bases ; il n'existe pas avec Splunk, où DB Connect a son propre écran.

## CSS des tableaux classiques

Le CSS écrit pour Splunk s'applique, dans le même ordre :

1. `dashboard.css` de l'application, d'office ;
2. les fichiers de `stylesheet="a.css, autre_app:b.css"` ;
3. les `<style>` des panneaux `<html>`, même cachés, avec leurs jetons.

Les noms que vise ce CSS sont ceux de Splunk : `.dashboard-row`, `.dashboard-cell`, `.dashboard-panel`, `.panel-title`, `.dashboard-element`, `.panel-body`, `.input`, `.single-result`, et `#row1`, `#panel1`, `#element1`, `#input1`, `#content1` pour ce qui n'a pas d'`id`. L'intérieur d'un graphique, d'une table ou d'une saisie diffère de Splunk. Les images des applications et `<html src="page.html">` s'affichent aussi.

Deux limites voulues : ce CSS ne change rien hors du tableau (`body` y désigne le tableau), et il ne charge aucun fichier d'un autre site.

Splunk sert ces fichiers sur son port web, pas sur celui de l'API : `SPLUNK_WEB_URL` en donne l'adresse au front (`http://splunk-local:8000` dans le container, `http://localhost:8000` en développement). Avec urbex, c'est la même adresse que `SPLUNK_URL`.

### Extensions

Un affichage à soi est un seul fichier HTML posé dans une application. Il reçoit les résultats d'une recherche, dans un cadre isolé : ni session, ni réseau, ni accord à demander. `<viz type="app.nom">` le montre dans un tableau, `--- extension name=app.nom` dans une Suite. Le guide, lisible par une IA : [docs/extensions.md](docs/extensions.md) ; une application à copier : [examples/urbex_examples](examples/urbex_examples).

Créer une application, l'empaqueter et l'installer, pas à pas : [docs/apps.md](docs/apps.md).

### JavaScript des tableaux

`dashboard.js` et les fichiers de `script="…"` s'exécutent dans la page, **avec tous les droits de la personne connectée**, comme sur Splunk. Rien ne tourne sans accord : la première fois, un administrateur (`admin_all_objects`) clique sur « Autoriser les scripts de … » dans le tableau. L'accord vaut pour toute l'application et tous les comptes ; il se retire dans Administration > Serveur. Il est écrit dans `etc/system/local/app.conf`, stanza `[urbex:<application>]`.

Un script dispose de `require`, jQuery, Underscore et Backbone, et de :

- `splunkjs/mvc` : `Components`, jetons `default` et `submitted`, `tokenSafe` ;
- `searchmanager`, `postprocessmanager`, `savedsearchmanager` : résultats, événements `search:start`, `progress`, `done`, `error` ;
- les éléments du tableau par leur `id` : `settings`, `$el`, `getVisualization`, événements `click` et `rendered`, et les saisies avec `val()` et `change` ;
- `tableview` : `BaseCellRenderer`, pour dessiner des cellules ; `simplesplunkview`, pour un petit affichage à soi ;
- `utils`, `tokenutils`, `simpleform/formutils`, `simplexml/ready!`, et les autres fichiers des applications autorisées, avec `text!` et `css!`.

Ne sont pas pris en charge : créer un graphique, un tableau ou une saisie de Splunk depuis un script (`chartview`, `new TableView`…), les lignes dépliables, `mvc.createService` et les modules internes de Splunk. Le tableau nomme alors ce qui manque et le reste continue. Les scripts ne tournent pas pendant une modification.

Cette interface suit la documentation publique de Splunk ; aucun code de SplunkJS n'est repris. RequireJS, jQuery, Underscore et Backbone sont sous licence MIT.

## Alertes

« Créer une alerte » planifie la dernière recherche dans Splunk : déclenchement au-delà d'un nombre de résultats sur une fenêtre donnée.
Une alerte peut se taire un temps après un déclenchement et envoyer un courriel, avec les vingt premiers résultats ; le serveur de courrier se règle dans Splunk ou urbex.
Pour que les liens du message mènent à ce front, donner son adresse au réglage `hostname` de `[email]` (`alert_actions.conf`).
La page « Alertes » montre les déclenchements (conservés 7 jours), permet de suspendre et supprimer.
Tant qu'un onglet du front est ouvert, un compteur signale les nouveaux déclenchements, et le navigateur les notifie si on l'a autorisé. Aucun courriel n'est envoyé.
Cette surveillance entretient la session Splunk : se déconnecter sur un poste partagé.
La licence Free, après les 60 jours d'essai, désactive les alertes.

## Saisie des recherches

La barre propose commandes, champs et valeurs : `Tab` accepte, les flèches puis `Entrée` choisissent, `Échap` ferme.

## Utiliser avec urbex

Le même front fonctionne avec [urbex](https://github.com/INTARYNX/urbex), un clone de Splunk en Rust, qui a les mêmes ports et les mêmes fichiers de configuration. Pour qu'il tourne à côté de Splunk, lui donner d'autres ports dans `etc/system/local` :

```ini
# web.conf
[settings]
mgmtHostPort = 127.0.0.1:8189

# inputs.conf (collecte HTTP)
[http]
disabled = 0
port = 8188
[http://demo]
token = <guid>
index = demo

# indexes.conf
[demo]
```

Créer aussi le compte `admin` par `user-seed.conf` (voir le README d'urbex), puis :

```powershell
# dans le dépôt urbex
urbex start

# dans ce dépôt
$env:SPLUNK_URL = 'https://127.0.0.1:8189'
cd web; npm run dev                      # http://localhost:5180
```

Pour y charger des données, définir `SPLUNK_HEC_URL` (`https://127.0.0.1:8188`), `SPLUNK_HEC_TOKEN` (le jeton de `inputs.conf`) et, pour le collecteur, `SPLUNK_PASSWORD` (mot de passe `admin` d'urbex), puis lancer `node demo\generate.mjs` ou `node collect\podman-logs.mjs`. Le collecteur écrit dans l'index `podman`, à déclarer aussi. Lui donner un `STATE_FILE` distinct, sinon il reprend la position atteinte avec Splunk.

`start.ps1` et les containers restent réservés à Splunk.

## Ports (liés à 127.0.0.1)

| Port | Rôle |
|---|---|
| 8180 | ce front (nginx, qui relaie l'API) |
| 8000 | interface Splunk d'origine |
| 8088 | collecte HEC |
| 8089 | API REST, utilisée par le front via le proxy Vite |

## Bon à savoir

- Le mot de passe et le jeton HEC ne sont appliqués qu'au premier démarrage. Pour repartir de zéro :
  `podman rm -f splunk-local; podman volume rm splunk-local-etc splunk-local-var`
- La licence d'essai dure 60 jours. La licence Free qui suit limite à 500 Mo/jour et supprime les comptes et l'authentification.
- L'API est relayée par nginx dans le container du front (`web/nginx.conf.template`), et par Vite en développement.

## Licence

Le code de ce dépôt est distribué sous **licence MIT** (voir [LICENSE](LICENSE)).
