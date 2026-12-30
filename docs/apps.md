# Créer une application et ses affichages

Une application est un dossier que l'on installe sur un serveur : des tableaux, des Suites, des
recherches, des tables, et ses propres affichages (les **extensions**). Son format est celui de
Splunk. Elle se partage en un seul fichier.

Ce guide va du dossier vide à l'application installée. Il se donne aussi tel quel à une IA : voir
[Faire écrire l'application par une IA](#faire-écrire-lapplication-par-une-ia).

1. [Une première application](#une-première-application)
2. [En faire un module : un onglet et un menu](#en-faire-un-module--un-onglet-et-un-menu)
3. [Ajouter un affichage](#ajouter-un-affichage)
4. [L'empaqueter et l'installer](#lempaqueter-et-linstaller)
5. [Ce qu'elle peut contenir](#ce-quelle-peut-contenir)
6. [Publier une nouvelle version](#publier-une-nouvelle-version)
7. [Quand quelque chose ne marche pas](#quand-quelque-chose-ne-marche-pas)

## Une première application

Créer un dossier `mon_app`. Son nom est l'identifiant de l'application : lettres, chiffres, `_` et
`-`, sans espace. Il ne change plus ensuite.

```
mon_app/
  default/
    app.conf                          la fiche : nom, version, auteur
    data/ui/views/activite.xml        un tableau
  appserver/static/extensions/
    objectifs.html                    un affichage
  metadata/default.meta               qui peut lire et modifier
```

`mon_app/default/app.conf` :

```ini
[ui]
label = Mon application
is_visible = 1

[launcher]
version = 1.0.0
author = Votre nom
description = Activité du serveur, comparée à un objectif
```

`mon_app/metadata/default.meta` : tout le monde lit, les administrateurs modifient.

```ini
[]
access = read : [ * ], write : [ admin ]
```

`mon_app/default/data/ui/views/activite.xml` : un tableau classique. Il lit l'index `_audit`, que
tout serveur remplit, et qu'un administrateur peut lire.

```xml
<form>
  <label>Activité du serveur</label>
  <fieldset submitButton="false">
    <input type="text" token="objectif"><label>Objectif</label><default>50</default></input>
  </fieldset>
  <row>
    <panel>
      <viz type="mon_app.objectifs">
        <title>Événements par action</title>
        <search>
          <query>index=_audit | stats count by action | sort - count | head 8</query>
          <earliest>-7d</earliest><latest>now</latest>
        </search>
        <option name="mon_app.objectifs.goal">$objectif$</option>
        <drilldown><set token="action">$row.action$</set></drilldown>
      </viz>
    </panel>
    <panel depends="$action$">
      <table>
        <title>Comptes : $action$</title>
        <search>
          <query>index=_audit action=$action|s$ | stats count by user</query>
          <earliest>-7d</earliest><latest>now</latest>
        </search>
      </table>
    </panel>
  </row>
</form>
```

Le plus simple pour un vrai tableau : le construire à l'écran, puis copier son XML ici.

## En faire un module : un onglet et un menu

Avec un menu, l'application devient un **module** : son onglet à côté de ceux d'urbex, ses pages dessous,
et sa page d'accueil. Le fichier est celui de Splunk, `mon_app/default/data/ui/nav/default.xml` :

```xml
<nav>
  <view name="activite" default="true"/>
  <view name="comptes"/>
  <collection label="Plus">
    <view source="unclassified"/>
    <a href="https://example.com/aide">Aide</a>
  </collection>
</nav>
```

| | |
|---|---|
| `<view name="…"/>` | un tableau ou une Suite de l'application ; `default="true"` : l'accueil, sinon la première page |
| `<view source="unclassified"/>` | toutes les pages que le menu ne nomme pas ; `all` : toutes ; `match="mot"` : celles dont le nom contient ce mot |
| `<collection label="…">` | un sous-menu |
| `<a href="…">` | un lien `http(s)`, dans un nouvel onglet |

Les pages que le front ne sait pas montrer sont omises : `search`, `reports`, Dashboard Studio, rapports
enregistrés (`<saved>`). Sans page à montrer, avec `is_visible = 0` ou une fois désactivée, l'application
n'a pas d'onglet. Au-delà de quatre modules, ils se rangent dans une liste.

Chacun choisit dans Réglages le module ouvert à la connexion. Pour tous les comptes d'urbex, écrire
`[general] default_namespace = mon_app` dans `etc/apps/user-prefs/local/user-prefs.conf`.

## Ajouter un affichage

`<viz type="mon_app.objectifs">` désigne le fichier `extensions/objectifs.html` de l'application
`mon_app`. **Un affichage est ce seul fichier** : ni étape de construction, ni bibliothèque à installer.

`mon_app/appserver/static/extensions/objectifs.html` :

```html
<style>
  button { display: grid; grid-template-columns: 140px 1fr 150px; gap: 10px; align-items: center; width: 100%; padding: 5px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .track { height: 12px; background: var(--grid); }
  .bar { height: 100%; background: var(--series-1); }
</style>
<div id="out"></div>
<script>
  // urbex rappelle cette fonction à chaque nouveau résultat, réglage ou thème.
  urbex.render(({ fields, rows, options, locale }) => {
    const [name, value] = fields;
    const goal = Number(options.goal) || 100;
    const out = document.querySelector('#out');
    if (!rows.length) return out.replaceChildren('Aucun résultat');

    out.replaceChildren(...rows.map((row) => {
      const n = Number(row[value]);
      const line = document.createElement('button');
      const label = document.createElement('span');
      label.textContent = row[name];
      const track = document.createElement('span');
      track.className = 'track';
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.width = `${Math.min(100, (100 * n) / goal)}%`;
      track.append(bar);
      const text = document.createElement('span');
      text.textContent = n.toLocaleString(locale) + (n >= goal ? ' ✓ atteint' : '');
      line.append(label, track, text);
      line.onclick = () => urbex.click(row, name);
      return line;
    }));
  });
</script>
```

Ce que fait cet exemple :

| | |
|---|---|
| `fields`, `rows` | le résultat de la recherche. Les valeurs sont du **texte** : d'où `Number(…)` |
| `options.goal` | le réglage `mon_app.objectifs.goal` du tableau. Changer l'objectif redessine aussitôt |
| `urbex.click(row, name)` | joue le `<drilldown>` du tableau : le second panneau s'ouvre |
| `textContent` | jamais `innerHTML` : les données viennent de journaux, donc de n'importe qui |
| `var(--series-1)` | une couleur du thème, lisible en clair comme en sombre |

Le même affichage sert dans une [Suite](suites.md) :

```
--- extension name=mon_app.objectifs title="Actions" options="goal=50"
index=_audit | stats count by action
```

L'affichage tourne dans un cadre isolé : il n'atteint ni la session, ni le réseau, ni le reste de la
page. Tout ce qu'il reçoit et peut faire est dans la [référence des extensions](extensions.md).

### Le mettre au point

Sur un serveur d'essai, poser le dossier `mon_app` dans `etc/apps/`. Un tableau ou un affichage
modifié se voit en rechargeant la page. Une erreur de JavaScript s'écrit au-dessus de l'affichage.

Pour l'essayer sans attendre de vraies données, les écrire dans la recherche :

```
| makeresults format=csv data="action,count
login,80
search,35"
| table action count
```

Penser à vérifier : aucun résultat, un nom très long, le mode sombre, un écran de téléphone, et
l'usage au clavier seul.

## L'empaqueter et l'installer

Depuis le dossier qui **contient** `mon_app`, sous Linux, macOS ou Windows :

```
tar -czf mon_app.tgz mon_app
```

Un `.zip` du dossier convient aussi. L'archive doit contenir un seul dossier, celui de
l'application ; sans lien symbolique, et au plus 128 Mo.

**Sur urbex** : Administration > Applications > Installer une application, ou y glisser le fichier.
Rien n'est encore installé : l'écran montre d'abord ce que l'archive contient, et prévient si elle
apporte des programmes, du JavaScript ou des droits. Il faut la capacité `install_apps`, que le rôle
`admin` possède.

Par l'API :

```
curl -H "Authorization: Splunk $CLE" -H "Content-Type: application/octet-stream" \
  --data-binary @mon_app.tgz "https://serveur:8089/services/apps/upload?preview=1&output_mode=json"
```

Sans `preview=1`, l'application s'installe. Avec `update=1`, elle remplace celle en place.

**Sur Splunk** : la même archive s'installe par Splunk Web, dans la gestion des applications. Les
affichages `<viz type="mon_app.…">` et les Suites se voient dans URBEX relié à ce Splunk ; Splunk Web
lui-même ne sait pas les dessiner.

## Ce qu'elle peut contenir

| Fichier | Apporte | Pris en compte par urbex |
|---|---|---|
| `default/data/ui/views/*.xml` | tableaux et Suites | aussitôt |
| `default/data/ui/nav/default.xml` | l'onglet et le menu | aussitôt |
| `appserver/static/extensions/*.html` | affichages | aussitôt |
| `appserver/static/` | images, CSS (`dashboard.css` s'applique à tous les tableaux de l'application) | aussitôt |
| `default/savedsearches.conf` | recherches enregistrées et alertes | aussitôt |
| `default/macros.conf`, `eventtypes.conf`, `tags.conf` | macros, types d'événements, tags | aussitôt |
| `lookups/*.csv` | tables de correspondance : `lookup pays.csv code` | aussitôt |
| `default/props.conf`, `transforms.conf` | extraction de champs (`EXTRACT-`, `EVAL-`, `REPORT-`…) | aussitôt |
| les mêmes | découpe et date des événements (`TIME_FORMAT`, `LINE_BREAKER`…) | au redémarrage |
| `default/inputs.conf`, `bin/` | fichiers surveillés, ports, scripts à lancer | aussitôt |
| `default/indexes.conf` | index | au redémarrage |
| `default/authorize.conf` | rôles | aussitôt |

« Aussitôt » vaut pour une application installée ou mise à jour par l'écran ou l'API. Pour un `.conf`
modifié à la main dans `etc/apps`, désactiver puis réactiver l'application, ou redémarrer.

urbex garde sans s'en servir ce qu'il ne connaît pas, par exemple les commandes de recherche en
Python (`commands.conf`). L'écran d'installation en donne la liste.

Deux choses à éviter si l'application est destinée à d'autres :

- **des secrets** : une archive se copie. Ne pas y mettre de mot de passe ni de jeton ;
- **du JavaScript de tableau** (`dashboard.js`, `script="…"`) quand une extension suffit. Il a tous
  les droits de la personne connectée ; il reste donc bloqué tant qu'un administrateur ne l'a pas
  autorisé. Une extension, isolée, ne demande rien.

## Publier une nouvelle version

Augmenter `version` dans `app.conf`, refaire l'archive et l'installer par-dessus. L'écran indique la
version remplacée.

- L'archive remplace tout, **sauf** ce qui a été réglé sur le serveur : le dossier `local/`,
  `metadata/local.meta`, et les tables de `lookups/` absentes de l'archive.
- Un réglage de `local/` l'emporte sur celui de `default/`. Un tableau modifié à l'écran garde donc sa
  version locale, même si l'archive en apporte une nouvelle.
- Livrer dans `default/`, jamais dans `local/` : à la mise à jour, celui de l'archive est ignoré.

Si la configuration empêchait le serveur de redémarrer, l'installation est refusée et l'ancienne
version reste en place.

Désactiver une application garde ses fichiers mais n'en montre plus rien et arrête ses entrées. La
supprimer efface son dossier, y compris les tableaux enregistrés dedans.

## Faire écrire l'application par une IA

Une IA qui travaille dans ce dépôt lit [AGENTS.md](../AGENTS.md) d'elle-même : il suffit de lui décrire
l'outil voulu. Sinon, lui donner ce guide et [la référence des extensions](extensions.md), puis :

> Écris une application urbex nommée `mon_app`, selon ces deux guides.
> Affichage voulu : *un calendrier où chaque jour est coloré selon le nombre d'erreurs ; cliquer sur
> un jour montre ses erreurs dans un second panneau*.
> Mes données : *index=web, champs status, uri, host ; exemple : …*
> Donne chaque fichier avec son chemin.

Donner quelques vraies lignes de résultat évite la plupart des erreurs. Avant d'installer, relire ce
que l'IA a écrit dans `bin/`, `inputs.conf` et `authorize.conf` : le reste est isolé ou sans danger
pour le serveur.

## Quand quelque chose ne marche pas

| Ce qu'on voit | Cause probable |
|---|---|
| *The archive must hold a single folder* | l'archive a été faite depuis l'intérieur de `mon_app` ; la refaire depuis le dossier parent |
| *The archive holds a link or a special file* | remplacer le lien symbolique par une copie du fichier |
| *The configuration of this app cannot be loaded* | un `.conf` est faux ; la suite du message dit lequel |
| *already exists* par l'API | ajouter `update=1` |
| L'onglet n'apparaît pas | `nav/default.xml` mal formé, ou aucune des pages qu'il nomme n'existe |
| L'affichage reste introuvable | `type` doit être `<dossier de l'app>.<nom du fichier sans .html>` |
| Il est vide | vérifier la recherche seule ; une valeur est un texte, une colonne absente manque dans `row` |
| Une image ou un script externe est bloqué | le copier dans l'application et le citer par une adresse relative |
| Le clic ne fait rien | il manque un `<drilldown>` au tableau, ou un `link` à la Suite |
| Les champs extraits manquent | l'application est désactivée, ou `props.conf` nomme un autre `sourcetype` |

Une application complète à copier : [examples/urbex_examples](../examples/urbex_examples).

Une application plus grande, avec ses entrées de base de données et une extension qui dessine les plans
d'exécution : [examples/urbex_sqlserver](../examples/urbex_sqlserver).
