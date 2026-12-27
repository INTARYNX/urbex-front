# urbex-front

Front web de recherche et de visualisation pour Splunk, avec un Splunk local en container Podman.

## Mise en route

1. Placer le paquet `splunk-*-linux-amd64.tgz` dans `Downloads` (ou passer `-Tgz chemin`).
2. Lire les [Splunk General Terms](https://www.splunk.com/en_us/legal/splunk-general-terms.html), puis :

   ```powershell
   .\splunk\start.ps1 -AcceptLicense
   ```

3. Injecter les données de démo (index `demo`) une fois le container `healthy` :

   ```powershell
   node demo\generate.mjs          # 7 jours d'historique
   node demo\generate.mjs --live   # puis un flux continu
   ```

4. Lancer le front sur http://localhost:5180 :

   ```powershell
   cd web
   npm install
   npm run dev
   ```

Compte `admin`, mot de passe dans `.env` (généré au premier démarrage, hors git).

## Tableaux de bord

« Ajouter à un tableau de bord » enregistre la dernière recherche, avec sa période, comme panneau (graphique, tableau, valeur unique ou événements).
La page « Tableaux de bord » permet de renommer, réordonner, élargir et retirer les panneaux, d'imposer une période et d'actualiser automatiquement.

Ils sont enregistrés dans Splunk (vues Simple XML `front_*` de l'utilisateur, app `search`) : ils s'ouvrent aussi dans Splunk Web.
Le front ne garde que ce qu'il sait afficher : une modification faite dans Splunk Web (jetons, saisies, autres options) est perdue
si le tableau est ensuite réenregistré depuis le front.

## Ports (liés à 127.0.0.1)

| Port | Rôle |
|---|---|
| 8000 | interface Splunk d'origine |
| 8088 | collecte HEC |
| 8089 | API REST, utilisée par le front via le proxy Vite |

## Bon à savoir

- Le mot de passe et le jeton HEC ne sont appliqués qu'au premier démarrage. Pour repartir de zéro :
  `podman rm -f splunk-local; podman volume rm splunk-local-etc splunk-local-var`
- La licence d'essai dure 60 jours. La licence Free qui suit limite à 500 Mo/jour et supprime les comptes et l'authentification.
- `npm run dev` et `npm run preview` fournissent le proxy vers l'API. Un déploiement ailleurs demande un proxy `/services` équivalent.
