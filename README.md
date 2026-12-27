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
```

Après un redémarrage de Windows : `podman machine start`, puis `podman start splunk-local urbex-front`.

Compte `admin`, mot de passe dans `.env` (généré au premier démarrage, hors git).

## Logs des containers Podman

```powershell
node collect\podman-logs.mjs              # suit les containers en cours, 7 jours d'historique
node collect\podman-logs.mjs --only=enli  # seulement ceux dont le nom commence ainsi
```

Les entrées arrivent dans l'index `podman` : `host` est le nom du container, `severity` vaut `error`, `warning` ou `info` (déduit du texte).
Le script doit rester lancé ; il reprend où il s'était arrêté. Ces logs peuvent contenir des données personnelles, et la licence Free plafonne à 500 Mo/jour.

## Tableaux de bord

« Ajouter à un tableau de bord » enregistre la dernière recherche, avec sa période, comme panneau (graphique, tableau, valeur unique ou événements).
La page « Tableaux de bord » permet de renommer, réordonner, élargir et retirer les panneaux, d'imposer une période et d'actualiser automatiquement.

Ils sont enregistrés dans Splunk (vues Simple XML `front_*` de l'utilisateur, app `search`) : ils s'ouvrent aussi dans Splunk Web.
Le front ne garde que ce qu'il sait afficher : une modification faite dans Splunk Web (jetons, saisies, autres options) est perdue
si le tableau est ensuite réenregistré depuis le front.

Les filtres (bouton « Modifier », puis « Ajouter un filtre ») appliquent `champ="valeur"` à tous les panneaux.
Ils sont enregistrés comme listes déroulantes Simple XML et fonctionnent aussi dans Splunk Web. Un panneau dont les événements n'ont pas le champ devient vide.
Ils sont sans effet sur une recherche qui commence par `|`.

## Alertes

« Créer une alerte » planifie la dernière recherche dans Splunk : déclenchement au-delà d'un nombre de résultats sur une fenêtre donnée.
La page « Alertes » montre les déclenchements (conservés 7 jours), permet de suspendre et supprimer. Aucun courriel ni notification n'est envoyé.
La licence Free, après les 60 jours d'essai, désactive les alertes.

## Saisie des recherches

La barre propose commandes, champs et valeurs : `Tab` accepte, les flèches puis `Entrée` choisissent, `Échap` ferme.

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
