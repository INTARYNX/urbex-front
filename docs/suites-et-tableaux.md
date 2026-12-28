# Suites et tableaux de bord : que choisir ?

Une Suite est un ensemble de pages reliées, écrit dans un seul texte. Un tableau de bord répond à
« où en est-on ? ». Une Suite sert quand la question d'après est « pourquoi ? » : **chaque clic
ouvre une page faite pour ce qu'on vient de choisir**.

Les deux utilisent les mêmes recherches, les mêmes comptes et les mêmes droits, et se
complètent : un tableau classique peut ouvrir une Suite. Ce guide s'adresse à qui connaît déjà les
tableaux de Splunk (Simple XML). Toute la syntaxe est dans [suites.md](suites.md).

## Un exemple : d'où viennent les erreurs ?

**1. La première page montre les hôtes.** `web-03` a le plus d'erreurs : on clique dessus.

![La page des hôtes : deux valeurs et un tableau](images/suite-hotes.png)

**2. La page de l'hôte** montre ses requêtes et les adresses qui échouent. On choisit `/checkout`.

![La page de web-03 : un graphique et la liste des adresses en erreur](images/suite-hote.png)

**3. La page de l'adresse** dit quand les erreurs ont commencé et qui les subit.

![La page de /checkout sur web-03 : les erreurs dans le temps et les utilisateurs touchés](images/suite-adresse.png)

L'adresse de cette dernière page est `#p=search/web&page=address&host=web-03&uri=/checkout`.
Envoyée à un collègue, elle ouvre exactement cette vue, avec ses propres droits. Le bouton retour
ramène à l'hôte.

Voici la Suite complète :

```
title="Web" range=-24h

=== hosts title="Hosts"

--- single title="Requests"
index=web | stats count

--- single title="Errors" levels="100,400"
index=web status>=500 | stats count

--- table title="Choose a host" link="host?name=$row.host$"
index=web | stats count as requests, count(eval(status>=500)) as errors, dc(user) as users by host | sort - errors

=== host title="Host $name$"

--- chart type=column width=2/3 title="Requests by status"
index=web host=$name$ | timechart count by status

--- list width=1/3 title="Failing addresses" link="address?host=$name$&uri=$row.uri$"
index=web host=$name$ status>=500 | stats count as errors, dc(user) as users by uri | sort - errors

=== address title="$uri$ on $host$"

--- chart type=column title="Errors"
index=web host=$host$ uri=$uri$ status>=500 | timechart count

--- table title="Users affected"
index=web host=$host$ uri=$uri$ status>=500 | stats count as errors, max(_time) as _time by user | sort - errors
```

`===` ouvre une page, `---` un bloc. La recherche s'écrit dessous, telle quelle. `link` dit où mène
un clic ; `$row.host$` est la valeur de la ligne cliquée, `$name$` un paramètre de la page.

## La même chose en tableau classique

Deux façons de faire existent, et les deux marchent :

- **Un seul tableau**, dont le clic remplit un jeton qui fait apparaître des panneaux cachés :

  ```xml
  <drilldown>
    <set token="host">$row.host$</set>
    <unset token="uri"></unset>
  </drilldown>
  …
  <row depends="$host$">
    <panel depends="$uri$">…</panel>
  </row>
  ```

  À chaque niveau, il faut penser aux jetons à vider et aux panneaux à cacher. Un jeton posé par un
  clic n'est pas dans l'adresse : la vue obtenue ne se partage pas et le bouton retour ne la défait pas.

- **Trois tableaux** reliés par des liens. L'adresse redevient partageable, mais il y a trois
  fichiers à créer, à partager et à garder d'accord, et chaque lien doit transmettre lui-même la
  période et les valeurs.

## Ce qu'une Suite apporte

| | Tableau classique | Suite |
|---|---|---|
| Aller au détail | jetons et panneaux cachés, ou un tableau par niveau | une page par niveau, dans le même texte |
| Partager ce qu'on voit | la sélection faite par un clic se perd, sauf si un lien la transmet | tout est dans l'adresse |
| Bouton retour | revient au tableau précédent | revient d'un clic en arrière |
| Période | à transmettre dans chaque lien | suit d'une page à l'autre |
| Valeur venue d'un clic | insérée telle quelle, sauf à écrire `$jeton\|s$` | toujours entre guillemets et échappée |
| Onglets | pas prévus : jetons, ou JavaScript | `--- tab` ; seul l'onglet ouvert lance ses recherches |
| Écrire dans une table | une recherche `outputlookup`, à retenir soi-même avec un jeton | formulaire, puis confirmation qui montre la recherche exacte |
| Modifier | éditeur visuel ou XML | texte court, avec complétion et aperçu à côté |

Deux de ces points comptent plus que les autres :

- **La lecture.** Une Suite se relit de haut en bas, comme on la parcourt. Elle se copie, se compare
  et se corrige comme n'importe quel texte.
- **La sécurité.** Un lien piégé ne peut pas ajouter une commande à une recherche. Les commandes
  qui écrivent sont refusées partout ailleurs que dans un bloc `write`, et rien ne s'écrit à
  l'ouverture d'une page.

L'éditeur montre la page à côté de son texte :

![L'éditeur : le texte de la Suite à gauche, l'aperçu à droite](images/suite-editeur.png)

## Quand garder un tableau classique

- Il doit **s'ouvrir dans Splunk Web**. Une Suite est enregistrée dans Splunk, mais ne s'affiche
  que dans ce front.
- Il existe déjà et suffit : une vue d'ensemble, sans détail à ouvrir.
- Il faut ce que les Suites n'ont pas : actualisation automatique, recherche de base partagée
  entre panneaux, nuages de points, jauges, formats de colonnes, panneaux HTML.
- La personne qui le modifie préfère un éditeur visuel : celui des Suites est un texte.
- Il doit partir en PDF ou par courriel depuis Splunk.

## Passer de l'un à l'autre

Il n'est pas nécessaire de choisir. Le plus simple est de garder le tableau d'ensemble et de lui
donner une Suite pour le détail, avec un drilldown ordinaire :

```xml
<drilldown>
  <link>/app/search/web?page=host&amp;name=$click.value|u$&amp;earliest=$earliest$&amp;latest=$latest$</link>
</drilldown>
```

Ce lien reste du XML valide pour Splunk, mais la page ne s'affiche que dans ce front.

Pour une première Suite : onglet **Suites**, bouton **Nouveau**. Elle contient déjà trois pages
reliées, à adapter à vos données.
