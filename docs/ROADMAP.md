# StageOps Mobile — Roadmap

Ce document est la **référence de planification** de l'application mobile. Claude Code s'appuie
dessus pour créer les milestones, labels et issues du GitHub Project
**« StageOps Mobile — Roadmap »**.

Il ne contient **aucun statut** : l'avancement (à faire, en cours, terminé) vit uniquement dans le
GitHub Project. Ce fichier décrit *ce qu'il faut faire* ; le Project dit *où on en est*.

## Processus

Les phases sont planifiées **une à la fois**, jamais à l'avance :

1. La phase N est écrite ici (objectif + issues + critères de fin).
2. Claude Code crée le milestone et les issues de la phase N dans le GitHub Project.
3. L'équipe réalise les issues (une issue = une branche = une PR relue par l'autre membre).
4. La **dernière issue de chaque phase** est toujours « Préparer la phase N+1 » : analyser l'état
   du projet, décider ensemble du contenu de la phase suivante et l'écrire dans ce document.
5. Retour à l'étape 2 pour la phase N+1.

Une phase terminée reste dans ce document (historique des décisions de découpage).

## Conventions

- **Phase = milestone** GitHub, nommé `Phase N — <Titre>`.
- **Identifiant d'issue** dans ce document : `N.x` (ex. `0.3`). Le numéro GitHub est reporté dans la
  colonne « Issue » une fois l'issue créée — c'est ce qui permet de savoir ce qui a déjà été créé.
- **Titre de l'issue GitHub** = le titre de la ligne, tel quel. Le corps de l'issue reprend le
  critère « Terminé quand » sous forme de checklist.
- **Labels** : toujours un label de phase + au moins un label de type.

| Famille | Labels |
|---|---|
| Phase | `phase:0`, `phase:1`… (créé à l'ouverture de chaque phase) |
| Type | `type:setup` · `type:feature` · `type:bug` · `type:refactor` · `type:test` · `type:ci` · `type:docs` · `type:auth` · `type:sync` · `type:analyse` |
| Blocage | `blocked:backend` (dépend de l'équipe API) |

- **Colonnes (Status)** : `Backlog` → `À faire` → `En cours` → `En revue` → `Terminé`.
- **Taille** : `S` (moins d'une demi-journée), `M` (1 à 2 jours), `L` (plus — à découper si possible).
- **Cycle des statuts** : en partie automatique. Une issue arrive en `Backlog` à sa création, passe
  en `En revue` quand une PR la lie avec `Closes #n`, puis en `Terminé` à sa fermeture. Les passages
  en `À faire` et `En cours` se font à la main.
- **Branches** : nommées `<type>/<n°issue>-<description>`, supprimées après le merge de leur PR.

Contexte de départ : audit du 24/09/2026 (`docs/audits/2026-09-etat-avancement.md`).

---

## Phase 0 — Fondations

**Objectif** : remettre le dépôt d'aplomb pour pouvoir travailler à deux sereinement — pouvoir
lancer l'app sur nos téléphones, avoir un filet de sécurité automatique (tests + CI) et une
documentation qui reflète le projet réel. Aucune nouvelle fonctionnalité dans cette phase.

| ID | Titre | Labels | Taille | Assigné | Terminé quand | Issue |
|---|---|---|---|---|---|---|
| 0.1 | Corriger l'accès à l'app via Expo Go (scan du QR code local) | `type:bug` `type:setup` | M | | Les deux membres de l'équipe ouvrent l'app sur leur téléphone via Expo Go ; la cause (compte Expo, réseau local, mode tunnel…) et la procédure sont documentées dans `docs/RUNBOOK.md` | #1 |
| 0.2 | Protéger `main` et ajouter les templates d'issue et de PR | `type:setup` | S | | Merge sur `main` impossible sans PR approuvée par l'autre membre ; template de PR avec la checklist « terminé » de `CLAUDE.md` | #2 |
| 0.3 | Appliquer Prettier sur tout le code (commit isolé) | `type:setup` | S | | `npm run format:check` passe ; le commit ne contient que du formatage | #3 |
| 0.4 | Configuration d'environnement : `.env.example`, `.gitignore`, version de Node | `type:setup` | S | | `.env` ignoré par git ; `EXPO_PUBLIC_API_URL` documentée dans `.env.example` ; `.nvmrc` + champ `engines` présents | #4 |
| 0.5 | Mettre en place Jest + Testing Library | `type:test` | S | | `npm test` existe et un premier test (`backoffMs`) passe | #5 |
| 0.6 | CI GitHub Actions : typecheck, lint, format:check, test | `type:ci` | S | | CI verte sur une PR et bloquante pour le merge | #6 |
| 0.7 | Réécrire le README | `type:docs` | S | | Stack réelle décrite ; un nouveau venu lance l'app en suivant le README (depuis `apps/mobile`) | #7 |
| 0.8 | Socle de documentation projet | `type:docs` | M | Quentinf06 | `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/SCHEMA.md`, `docs/DECISIONS.md`, `docs/RUNBOOK.md` et `docs/ROADMAP.md` mergés et relus par les deux ; audit archivé dans `docs/audits/` | #8 |
| 0.9 | Préparer la phase 1 | `type:analyse` | M | | Phase 1 rédigée dans ce document (objectif + issues + critères), validée par les deux, milestone et issues créés dans le GitHub Project | #9 |

---

## Phase 1 — Alignement sur le backend

**Objectif** : aligner l'application sur le reste du projet StageOps (modèle de données et connexion du backend), valider techniquement PouchDB sur le téléphone et livrer les fonctionnalités terrain qui ne dépendent pas de la migration. Le moteur de sync du prototype n'est plus amélioré : il sera remplacé par la réplication PouchDB lors d'une phase suivante.

**Ordre et dépendances** :
- 1.1 puis 1.2 en premier : ils touchent la plupart des fichiers, les autres issues partent de leur résultat.
- 1.4 attend 1.3 ; 1.5 attend 1.2 et 1.4.
- 1.7 attend 1.6 ; 1.9 attend 1.8.

| ID | Titre | Labels | Taille | Assigné | Terminé quand | Issue |
|---|---|---|---|---|---|---|
| 1.1 | Renommer `src/app` pour lever l'ambiguïté avec Expo Router | `type:refactor` | S | ErwanRPS | Le message « Using src/app as the root directory for Expo Router » n'apparaît plus au lancement ; imports, alias et documentation mis à jour ; aucun changement de comportement || #17 |
| 1.2 | Aligner le modèle de données mobile sur celui du backend | `type:refactor` | M | ErwanRPS | Valeurs et noms de champs du matériel et des incidents identiques au modèle cible de `docs/SCHEMA.md` (états `ok`/`to-check`/`hs`/`repair`, gravités `low` à `critical`, statuts d'incident jusqu'à `closed`, `module` et `kind` à la place de `category`, `project_id` rattaché à un projet de démo) ; migration SQLite V2 ; données de démo et libellés à jour ; tests du cas nominal et du cas d'erreur || #18 |
| 1.3 | Obtenir un appareil de test pour le development build | `type:setup` | S | Quentinf06 | Un téléphone Android prêté par l'école, ou un compte Apple Developer pris en charge par l'école, disponible pour l'équipe ; la solution retenue est consignée dans `docs/DECISIONS.md` || #19 |
| 1.4 | Passer à un development build Expo | `type:setup` | M | ErwanRPS | `expo-dev-client` et `eas.json` en place ; l'app se lance en development build sur l'appareil de test, depuis la machine de chacun des deux membres ; procédure dans `docs/RUNBOOK.md` ; abandon d'Expo Go consigné dans `docs/DECISIONS.md` ; CI verte || #20 |
| 1.5 | Essai technique PouchDB sur SQLite | `type:analyse` `type:sync` | L | ErwanRPS | Sur une branche d'essai non mergée : réplication aller-retour entre l'app et un CouchDB local, sur l'appareil de test ; compatibilité avec Expo SDK 58 et React Native 0.88 confirmée ou infirmée ; résultat et recommandation dans `docs/DECISIONS.md` et dans la page wiki « Migration PouchDB / CouchDB » || #21 |
| 1.6 | Connexion utilisateur | `type:auth` `type:feature` | M | Quentinf06 | Écran de connexion (email, mot de passe) branché sur `/login` ; session renouvelée via `/refresh` ; déconnexion via `/logout` ; jetons dans `expo-secure-store` ; header `Authorization` posé par le client HTTP ; erreurs visibles ; tests || #22 |
| 1.7 | Session hors ligne | `type:auth` | M | Quentinf06 | Autorisation hors ligne obtenue via `/offline-grants` et vérifiée sans réseau ; l'app reste utilisable hors ligne pendant sa durée de validité (7 jours au plus), puis demande une reconnexion ; tests du cas valide et du cas expiré || #23 |
| 1.8 | Scan QR d'un équipement | `type:feature` | M | Quentinf06 | Le bouton « Scanner QR » du tableau de bord ouvre la caméra ; un QR connu ouvre la fiche de l'équipement ; un QR inconnu et une permission caméra refusée affichent un message clair ; vérifié à l'exécution || #24 |
| 1.9 | Choisir l'équipement dans le formulaire d'incident | `type:feature` `type:bug` | S | Quentinf06 | Équipement choisi par scan ou dans une liste, plus de saisie d'identifiant à la main ; formulaire prérempli à chaque ouverture depuis une fiche équipement et vidé après l'envoi ; tests || #25 |
| 1.10 | Corriger les erreurs silencieuses relevées par l'audit | `type:bug` | S | ErwanRPS | Écran d'erreur visible si la base ne s'ouvre pas au démarrage ; l'inventaire distingue une erreur d'une liste vide ; tests || #26 |
| 1.11 | Préparer la phase 2 | `type:analyse` | M | Quentinf06, ErwanRPS | Phase 2 rédigée dans ce document, validée par les deux, milestone et issues créés dans le GitHub Project || #27 |
