# Décisions

Registre des décisions durables de l'application mobile. Une entrée par décision : titre, date,
décision, raison. Une décision qui change ne s'efface pas : on ajoute une nouvelle entrée qui la
remplace. Les procédures associées vivent dans `docs/RUNBOOK.md`.

## Expo et React Native plutôt que Flutter

- **Date** : 2026-03-06
- **Décision** : l'application est développée avec Expo et React Native, en TypeScript.
- **Raison** : un seul écosystème JavaScript/TypeScript et un test immédiat sur téléphone via
  Expo Go.

## Stockage local actuel : SQLite et outbox (prototype du MVP)

- **Date** : 2026-03-06
- **Décision** : le prototype du MVP stocke ses données dans SQLite (`expo-sqlite`, sans ORM) et
  empile ses modifications dans une table `outbox_events` poussée vers l'API au retour du réseau.
  Ce stockage est appelé à être remplacé (voir l'entrée suivante).
- **Raison** : rendre l'app utilisable hors ligne dès le MVP, avec un mécanisme simple et maîtrisé.

## Cible : PouchDB sur le mobile, répliqué avec CouchDB côté serveur

- **Date** : 2026-10-15
- **Décision** : le stockage local cible est PouchDB, répliqué avec CouchDB côté serveur. Décision
  prise au niveau du projet (ADR-0001 du backend) ; le plan de migration est décrit dans le wiki :
  [Migration PouchDB / CouchDB](https://github.com/StageOps-EIP/StageOps/wiki/Migration-PouchDB-CouchDB).
- **Raison** : s'aligner sur la technologie de synchronisation retenue par le backend.

## Résolution des conflits : « last write wins » sur `updated_at`

- **Date** : 2026-03-06
- **Décision** : dans le prototype, en cas de conflit, la version dont l'`updated_at` est le plus
  récent l'emporte, sans fusion. Après la migration vers PouchDB, les conflits passeront par le
  mécanisme de révisions de CouchDB/PouchDB.
- **Raison** : règle simple et déterministe, suffisante pour le MVP.

## Version du SDK Expo alignée sur Expo Go

- **Date** : 2026-11-02
- **Décision** : la version du SDK Expo du projet suit celle supportée par l'application Expo Go
  (PR #10 ; procédure d'alignement dans `docs/RUNBOOK.md`).
- **Raison** : sans cet alignement, l'app ne s'ouvre pas dans Expo Go sur nos téléphones.

## Réinitialisation de `main` sur la version de référence

- **Date** : 2026-10-01
- **Décision** : `main` a été réinitialisée sur la version locale de référence de l'application ;
  l'ancien contenu est conservé dans la branche `backup/main-avant-reset`.
- **Raison** : repartir d'une base saine et connue, sans perdre l'historique précédent.

## Organisation en phases et GitHub Project dédié au mobile

- **Date** : 2026-10-01
- **Décision** : le travail est organisé en phases planifiées une à une, suivies dans un GitHub
  Project dédié au mobile, séparé du project global de l'organisation (cf. `docs/ROADMAP.md`).
- **Raison** : ne planifier que ce qui est connu et suivre le mobile sans bruit des autres équipes.

## `git merge` plutôt que `rebase` sur une branche partagée

- **Date** : 2026-11-02
- **Décision** : une branche partagée se met à jour avec `git merge main`, jamais avec `rebase`.
- **Raison** : ne pas réécrire un historique déjà poussé sur lequel l'autre membre travaille.

## Modèle de données calqué sur le backend

- **Date** : 2026-12-02
- **Décision** : l'application mobile reprend les valeurs et les noms de champs du backend
  (cf. modèle cible de `docs/SCHEMA.md`).
- **Raison** : un seul modèle dans tout le projet, condition pour répliquer les données avec
  CouchDB.

## Conversion des données du prototype vers le modèle du backend

- **Date** : 2026-12-08
- **Décision** : la version 4 de la base convertit les données déjà présentes sur le téléphone
  vers le modèle du backend. Chaque ancienne catégorie devient un module et un type d'appareil :
  son et lumière gardent leur métier, plateau, sécurité et accroche vont dans le module plateau.
  La vidéo, qui n'existe pas dans le backend, est rangée dans le plateau. Un incident prend le
  module de son équipement, ou le plateau s'il n'en a pas. Une valeur inconnue arrête la
  conversion sans rien modifier.
- **Raison** : garder les données des testeurs plutôt que de vider la base, sans jamais en
  inventer.

## Numéros de version 2 et 3 de la base réservés

- **Date** : 2026-12-09
- **Décision** : les versions 2 et 3 de la base locale ne sont jamais réutilisées ; la
  conversion vers le modèle du backend est la version 4.
- **Raison** : l'ancienne version de l'app (avant la réinitialisation de `main`) les a déjà
  appliquées sur des téléphones. Réutiliser un de ces numéros empêcherait la nouvelle conversion
  de s'appliquer sur ces téléphones.

## Jours sans heure enregistrés au format année-mois-jour

- **Date** : 2026-12-08
- **Décision** : les jours sans heure (date d'un incident, disponibilité d'un équipement) sont
  enregistrés en texte au format année-mois-jour, comme dans le backend. Les dates avec une heure
  restent en millisecondes.
- **Raison** : un jour n'a pas d'heure ; le convertir en millisecondes le ferait changer de date
  selon le fuseau horaire.

## Un seul projet de démonstration en attendant le choix du projet

- **Date** : 2026-12-08
- **Décision** : tant que l'application ne permet pas de choisir un projet, tout le matériel et
  tous les incidents sont rattachés à un même projet de démonstration.
- **Raison** : le backend exige un projet sur chaque fiche ; le choix du projet viendra dans une
  autre issue.

## Session de connexion gardée dans le stockage sécurisé du téléphone

- **Date** : 2026-12-10
- **Décision** : à la connexion, le serveur remet deux jetons. Le jeton de renouvellement
  (valable 30 jours) et l'email sont rangés dans le stockage sécurisé du téléphone
  (`expo-secure-store`), lisible seulement quand le téléphone est déverrouillé et jamais copié
  sur un autre téléphone par une sauvegarde. Le jeton d'accès (valable 15 minutes) reste
  uniquement en mémoire. Au démarrage, l'app rouvre la session enregistrée sans attendre le
  serveur tant que l'autorisation hors ligne est valable (voir plus bas) ; elle ne déconnecte
  l'utilisateur que si le serveur refuse la session. Les jetons sont renouvelés une seule fois à
  la fois.
- **Raison** : c'est ce que demande le backend, et l'app doit s'ouvrir sans réseau. Le
  renouvellement se fait un par un car le serveur révoque toute la session si le même jeton de
  renouvellement lui est envoyé deux fois.

## Données du téléphone conservées à la déconnexion

- **Date** : 2026-12-10
- **Décision** : se déconnecter efface la session du téléphone, même sans réseau, puis la
  révoque sur le serveur s'il est joignable. Les données enregistrées sur le téléphone sont
  conservées.
- **Raison** : les effacer ferait perdre les modifications pas encore envoyées au serveur. À
  revoir lors de la migration vers PouchDB, quand chaque utilisateur ne recevra que les données
  de son théâtre.

## Accès hors ligne limité par l'autorisation signée du serveur

- **Date** : 2026-12-10
- **Décision** : à chaque connexion, l'app demande au serveur une autorisation hors ligne,
  valable 7 jours au plus et signée par lui, ainsi que sa clé publique. Sans réseau, l'app ne
  s'ouvre que si cette autorisation est valable : le téléphone vérifie seul la signature, qu'elle
  a été délivrée pour ce téléphone et cet utilisateur, et sa date de fin. Avec du réseau, l'app
  s'ouvre si le serveur confirme la session, même si l'autorisation a expiré. Quand
  l'autorisation expire hors ligne, l'app demande de se reconnecter, **sans effacer les données
  du téléphone**. La vérification se fait aussi quand l'app revient au premier plan.
- **Raison** : c'est ce que prévoit le backend pour limiter l'usage d'un téléphone perdu ou
  volé. Les données sont gardées pour ne pas perdre les modifications pas encore envoyées.
- **Limite** : sans réseau, le téléphone se fie à sa propre horloge. Reculer l'heure du
  téléphone prolonge l'accès hors ligne ; c'est impossible à empêcher sans serveur.

## Renouvellement de l'autorisation hors ligne

- **Date** : 2026-12-10
- **Décision** : avec du réseau, l'app demande une nouvelle autorisation quand il reste moins de
  2 jours à l'actuelle. Un utilisateur qui se connecte régulièrement n'est donc jamais bloqué.
- **Raison** : le serveur ne permet pas de prolonger une autorisation. Chaque demande enregistre
  un nouvel appareil de l'utilisateur côté serveur ; le seuil de 2 jours limite leur nombre. À
  confirmer avec l'équipe backend.

## Vérification des signatures avec `@noble/curves`

- **Date** : 2026-12-10
- **Décision** : la signature de l'autorisation hors ligne (algorithme Ed25519) est vérifiée
  avec la bibliothèque `@noble/curves`, en version 1.9.7.
- **Raison** : elle est écrite entièrement en JavaScript, donc elle fonctionne dans Expo Go, et
  elle est auditée. La version 2 n'est publiée qu'au format ESM, que Jest ne charge pas sans
  configuration supplémentaire.

## Visualisation technique et notifications push hors périmètre de la phase 1

- **Date** : 2026-12-02
- **Décision** : la visualisation technique simplifiée (plans de scène, patch) et les
  notifications push ne font pas partie de la phase 1.
- **Raison** : priorité à l'alignement sur le backend et à la préparation de la migration vers
  PouchDB.

## Scan QR des équipements abandonné

- **Date** : 2026-12-02
- **Décision** : l'application ne proposera pas de scan de QR code ; le champ `qr_code` reste
  dans le modèle, car il fait partie du modèle du backend.
- **Raison** : décision prise par l'équipe StageOps vis-à-vis du fait que l'on veut moins se
  focus sur la reconnaissance de problème et plus sur un axe visant à faciliter l'organisation et
  la gestion d'un événement.

## PouchDB validé sur le téléphone, dans Expo Go

- **Date** : 2026-12-09
- **Décision** : PouchDB fonctionne dans l'application, dans Expo Go, avec Expo SDK 58 et React
  Native 0.88. Il range ses données dans `expo-sqlite`, déjà inclus dans Expo Go. La migration
  vers PouchDB n'attend donc pas le development build, qui reste nécessaire pour publier
  l'application.
- **Raison** : l'essai de l'issue #21 l'a vérifié sur un iPhone, avec un CouchDB de test sur le
  réseau local. La branche `chore/21-essai-pouchdb` n'est jamais mergée. Résultats : synchronisation
  dans les deux sens, travail hors ligne puis rattrapage automatique, données conservées après
  fermeture, conflits détectés puis résolus de façon identique des deux côtés, et un millier de
  fiches créées, envoyées ou récupérées en moins d'une demi-seconde. Détails et limites sur la
  page wiki
  [Migration PouchDB / CouchDB](https://github.com/StageOps-EIP/StageOps/wiki/Migration-PouchDB-CouchDB).

## Adaptateur SQLite de PouchDB : celui d'expo-sqlite, avec une copie chez nous

- **Date** : 2026-12-09
- **Décision** : PouchDB range ses données grâce à l'adaptateur `pouchdb-adapter-generic-sqlite`
  et à son pilote pour `expo-sqlite`. Avant de l'utiliser dans l'application, on en garde une
  copie dans l'organisation StageOps. L'adaptateur de craftzdog, plus répandu, sera réévalué
  quand le development build existera.
- **Raison** : c'est le seul adaptateur essayé qui marche dans Expo Go. Il est en revanche très
  récent (version 0.1), prévu pour Expo SDK 57, et son dépôt GitHub n'est plus accessible : une
  copie protège le projet s'il disparaît. Changer d'adaptateur plus tard ne touche que
  l'ouverture de la base, mais oblige à re-télécharger les données du téléphone depuis le
  serveur.
