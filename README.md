# Jobly

Application de bureau de recherche d’emploi en France. Chaque installation dispose d’un profil local indépendant. Le catalogue couvre tous les secteurs et se remplit progressivement à partir des sources accessibles.

## Version 0.7.0

Glissez-déposez votre CV PDF dans **Analyse CV** pour obtenir instantanément votre **score ATS sur 100** et les **points à améliorer** classés par gain de points, 100 % en local et sur tous les corps de métier. L’application de bureau 0.7.0 a également été allégée d’environ **500 Mo** (passage sous 1 Go décompressé) et nettoie automatiquement les anciennes copies d’installation.

Au premier lancement, renseignez votre prénom et votre nom, puis choisissez comment classer les annonces ambiguës. Ce choix est modifiable depuis le menu Assistant.

| Option | Disponibilité |
| --- | --- |
| ChatGPT | Connectez un compte éligible depuis l’Assistant pour classer les annonces avec les modèles de votre abonnement. Usage local personnel non commercial. |
| GitHub Copilot | Connectez votre propre compte GitHub dans le navigateur (le module natif Copilot vérifié par SHA-512 est téléchargé à la première connexion pour garder l’application légère). Jobly affiche les modèles autorisés par votre formule et les règles de votre compte, dont Claude, Gemini, Grok et les modèles OpenAI lorsque GitHub les propose. [Catalogue GitHub](https://docs.github.com/en/copilot/reference/ai-models/supported-models) |
| Ollama | Lancez Ollama sur le même ordinateur. Jobly détecte les modèles conversationnels téléchargés, dont ceux de Mistral, Qwen, Llama et Gemma. [Documentation Ollama](https://docs.ollama.com/) |
| Sans IA | La collecte et le classement par règles restent disponibles. Jobly reprend également ce classement lorsque l’assistant sélectionné est indisponible ou atteint son budget local. |

Le collecteur national parcourt le répertoire public France Travail par département et métier, outre-mer compris, et reprend sa rotation au cycle suivant. Category Manager possède un filtre dédié et une source complémentaire HelloWork. La couverture effective dépend des sources accessibles et des lots parcourus.

Jobly ne demande aucune clé API. Il envoie uniquement de courts extraits d’annonces au modèle sélectionné ; votre CV analysé par le moteur ATS reste intégralement sur votre ordinateur. Claude Desktop peut lire une annonce choisie grâce au connecteur exportable depuis Jobly. Le compte Claude s’utilise dans Claude Desktop. [Procédure ATS, ChatGPT et Claude](docs/v0.7.0/ANALYSE.md)

Voir [l’audit de la version 0.6.2](docs/audits/2026-11-23-audit-jobly.md) pour les vérifications et les priorités avant une diffusion large.

## Télécharger et installer

Téléchargez **Jobly 0.7.0** depuis la [Release GitHub](https://github.com/VicGIT31/Jobly-job-finder-/releases/tag/v0.7.0). Les ZIP incluent le guide, l’empreinte SHA-256 de l’installateur et les vérifications propres à la plateforme.

| Système | Installation directe | ZIP avec guide et commande |
| --- | --- | --- |
| Windows x64 | [Installateur .exe](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-win-x64.exe) | [ZIP Windows x64](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-win32-x64.zip) |
| macOS Apple Silicon | [Installateur .dmg](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-mac-arm64.dmg) | [ZIP Mac Apple Silicon](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-darwin-arm64.zip) |
| macOS Intel | [Installateur .dmg](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-mac-x64.dmg) | [ZIP Mac Intel](https://github.com/VicGIT31/Jobly-job-finder-/releases/download/v0.7.0/Jobly-0.7.0-darwin-x64.zip) |

**Déjà installé sous Windows ?** Suivez le [guide de mise à jour PowerShell](docs/MISE_A_JOUR_WINDOWS.md).

Les installateurs et les ZIP de livraison sont disponibles dans les Releases GitHub lorsqu’une version est publiée. Les archives automatiques « Source code » contiennent les sources destinées au développement.

Sur Windows, lancez le `.exe`. Sur Mac, ouvrez le `.dmg`, puis copiez Jobly dans Applications. Aucun Node.js, npm, Docker, PostgreSQL ou Meilisearch à installer séparément. L’état de la signature et les vérifications sont précisés dans la Release.

## Métiers et territoires

La collecte nationale couvre les métiers, contrats et départements reconnus par les sources accessibles. Les connecteurs spécialisés complètent ce catalogue, notamment pour la tech, l’assurance, les métiers animaliers, le commerce et le métier de barista. [Fonctionnement de la collecte](docs/v0.7.0/COLLECTE.md)

## Utiliser l’application

1. Ouvrez l’accueil ou le catalogue, puis choisissez un domaine ou un métier. Les raccourcis Assurance/finance et Barista permettent d’explorer leurs offres sans imposer Toulouse comme ville de recherche.
2. Saisissez une commune et un rayon pour limiter la recherche géographique ; sans ville, la recherche est nationale. Les filtres s’appliquent au catalogue disponible.
3. Enregistrez les offres et les recherches. Le bouton « Postuler » ouvre l’annonce d’origine et crée une entrée dans le suivi ; il ne prouve pas qu’une candidature a été envoyée.
4. Utilisez « Actualiser » ou le Bureau pour suivre la collecte, sélectionner les sources, sauvegarder les données et réparer l’index.

La collecte démarre à l’ouverture puis toutes les deux heures tant que l’application est ouverte. Les premiers résultats sont accessibles pendant le cycle. Une connexion Internet est nécessaire pour les nouvelles offres, certaines coordonnées et certains logos. Le catalogue déjà collecté et les données personnelles restent consultables localement.

## Pourquoi l’actualisation peut prendre 30 minutes ou plus

Les offres déjà enregistrées sont disponibles immédiatement. Les nouvelles arrivent par lots pendant la collecte : **prévoir plusieurs dizaines de minutes, environ 30 minutes comme ordre de grandeur, parfois plus d’une heure** pour un passage large. Ce n’est ni une durée fixe ni la garantie que toutes les offres d’Internet seront répertoriées.

L’algorithme parcourt les sources sélectionnées avec **quatre collecteurs en parallèle**, lit les listes puis les fiches, vérifie le métier, le contrat, le pays et les dates, déduplique les offres et les ajoute à la recherche. Les appels sont espacés par site pour respecter ses limites ; les délais réseau, reprises et gros catalogues rallongent le cycle. Au contrôle local du 8 novembre, un passage Airbus a pris environ **6 minutes**, Thales **12 minutes** et Capgemini **3 minutes**.

La collecte ne se limite pas à France Travail. Les sources IA, les autres métiers, la découverte et les employeurs directs alternent dès le début du cycle. Gardez l’application ouverte et consultez **Bureau → Suivi du cycle** pour distinguer attente, lecture et résultat partiel. Détails : [fonctionnement et délais](docs/v0.5.0/COLLECTE.md#délais-et-suivi).

## Découverte automatique des recruteurs

La découverte conserve sa progression entre les lancements. Elle part des sources connues, de sites d’employeurs mentionnés dans les annonces et d’annuaires publics. Elle suit les liens carrières, reconnaît sept familles d’ATS — Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee et Teamtailor — et vérifie les flux avant activation.

Les pages structurées JobPosting et les sitemaps complètent les flux. Les limites par hôte, les budgets, robots.txt, les refus d’accès et les reprises différées sont respectés. Une panne d’un annuaire ou un HTTP 403 n’est pas contourné. La couverture reste partielle : aucun algorithme ne garantit toutes les entreprises et toutes les offres publiées sur Internet.

Détails : [analyse du projet](docs/v0.5.0/ANALYSE.md) et [fonctionnement et commandes de collecte](docs/v0.5.0/COLLECTE.md).

## Mise à jour et sauvegardes

L’installation d’une nouvelle version conserve les données personnelles : `~/Library/Application Support/Jobly/` sur Mac et `%APPDATA%\Jobly\` sur Windows. Une mise à jour de l’application ne demande pas de supprimer ce dossier. Le menu Actualisation & données permet une sauvegarde et une restauration.

Les sauvegardes contiennent des informations privées et ne sont pas chiffrées par l’application. Elles ne font pas partie des fichiers distribués. Le cache de découverte est distinct des sauvegardes et peut être reconstruit.

L’actualisation des offres est automatique ; la mise à jour du programme se fait en installant la nouvelle version. Aucun mécanisme de mise à jour automatique du binaire n’est activé.

## Vérifications de la livraison 0.7.0

Chaque ZIP de livraison contient `SHA256SUMS.txt`, les contrôles exécutés sur le paquet natif et la preuve de vérification de la commande d’installation. L’[audit 0.6.2](docs/audits/2026-11-23-audit-jobly.md) reste disponible pour consulter les limites de la collecte.

## Développer et construire

Prérequis développeur : Node 24 LTS, npm, système et architecture cibles. Ils ne sont pas requis pour utiliser l’installateur.

```sh
npm ci
npm test
npm run lint
npm run desktop:dist -- --publish never
npm run desktop:install-test
npm run desktop:delivery
npm run desktop:command-test
npm run desktop:delivery
```

`release/` reçoit les installateurs ; `delivery/` les ZIP. Le serveur Next.js de production, PostgreSQL et Meilisearch sont embarqués. Le build exclut les `.env`, certificats et données privées. Les secrets des services locaux sont générés sur l’ordinateur à l’installation ; aucune clé API externe n’est fournie ni nécessaire à la collecte.

Le [workflow natif](.github/workflows/desktop.yml) permet une construction Windows seule ou la matrice complète. La publication des paquets vérifiés se fait dans les Releases GitHub ; les fichiers binaires ne sont pas ajoutés à l’historique Git.

Le paquet de bureau inclut le DevKit ChatGPT sous sa licence non commerciale. La compilation télécharge une révision vérifiée par SHA-256 et joint les notices de licence.

Pour le développement web local, utilisez `.env.example` et les services associés. Cette édition personnelle sans authentification doit rester sur loopback ; le backend empaqueté est protégé par un jeton éphémère local.

### Développement web local

Le [Docker Compose](docker-compose.yml) fournit PostgreSQL, Redis, Meilisearch et MinIO. `docker compose up --build` démarre aussi l'application et son worker, applique les migrations, prépare le profil personnel et synchronise la recherche. Le site est accessible sur `http://127.0.0.1:3000`. `docker compose down` arrête les services en conservant leurs volumes.

Pour exécuter Node.js sur l'hôte, démarrez seulement les services d'infrastructure, puis renseignez un `.env` local à partir de [.env.example](.env.example). Si ce fichier existe déjà, conservez-le. Les identifiants PostgreSQL, MinIO et Meilisearch doivent correspondre à ceux des services ; les valeurs d'exemple `.env.example` et Docker Compose ne sont pas toutes identiques.

```sh
docker compose up -d postgres redis meilisearch minio minio-init
npm ci
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Le seed prépare uniquement le profil personnel, sans compte de démonstration ni offre fictive. `npm run dev` et `npm start` lancent déjà Next.js et le worker BullMQ : ne lancez pas un deuxième worker. `dev:web` et `start:web` servent aux vérifications du serveur seul. Les commandes de diagnostic et de réparation sont documentées dans [COLLECTE.md](docs/v0.5.0/COLLECTE.md#commandes-de-diagnostic-et-de-maintenance).

| Configuration web locale | Usage |
| --- | --- |
| `DATABASE_URL`, `REDIS_URL` | Données PostgreSQL, verrous et tâches BullMQ |
| `MEILISEARCH_HOST`, `MEILISEARCH_API_KEY` | Recherche et protection de l'index local |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_CV` | Stockage des CV dans MinIO ; le bureau utilise ses fichiers locaux |
| `INGEST_API_KEY` | Protection de la route d'ingestion de développement |
| `INGESTION_INTERVAL_MINUTES`, `INGEST_SOURCE_TIMEOUT_SECONDS` | Intervalle des cycles et budget réseau par source |
| `INGEST_SOURCES`, `JOB_SOURCES_FILE`, `INGEST_CACHE_DIR`, `JOB_ALERTS_DIR` | Sélection des sources, catalogue personnalisé, cache et alertes `.eml` |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` | Emails en console par défaut ; Resend facultatif en mode web |
| `ANTHROPIC_API_KEY` | Brouillons IA facultatifs en mode web ; sans clé, gabarit local explicitement identifié |

Le profil Jobly est local et ne nécessite ni mot de passe administrateur ni `AUTH_SECRET`. L’autorisation OAuth d’un assistant est facultative. Les anciens connecteurs JSearch et France Travail OAuth ne sont plus actifs. Le complément de découverte Tavily a sa [configuration distincte](docs/v0.5.0/COLLECTE.md#désactiver-ou-configurer-le-complément).

## Documentation

- [Audit des stages IA, diagnostic Thales et solutions proposées (9 novembre)](docs/audits/2026-11-09-stages-ia.md)
- [Architecture, analyseur ATS et données de la 0.7.0](docs/v0.7.0/ANALYSE.md)
- [Collecte et recherche de la 0.7.0](docs/v0.7.0/COLLECTE.md)
- [Options, code source et installateurs de la 0.7.0](https://github.com/VicGIT31/Jobly-job-finder-/releases/tag/v0.7.0)
- [Guide d’installation](desktop/delivery/INSTALLER.md) et [historique des versions](CHANGELOG.md)
- [Architecture du bureau, sécurité et construction native](desktop/README.md)

Les guides des versions précédentes et les audits datés décrivent leurs versions respectives.

Les anciens documents de contexte, guides web, audits d'octobre et cahier des charges Europe/Asie ont été retirés de l'arborescence courante après consolidation des informations utiles ici, dans l'analyse actuelle et dans le guide de collecte. Ils restent consultables dans [l'état historique du dépôt](https://github.com/VicGIT31/Internship-finders/tree/c6a7be1a03086788a3a52f9844958444f77e3857) ; ce cahier des charges décrit des intentions anciennes, pas des fonctionnalités garanties.

<!-- COMMANDES-INSTALLATION -->
## Installation par une commande à copier-coller

Téléchargez le ZIP de votre système dans **Téléchargements**. Ces commandes installent le paquet local pour votre utilisateur, vérifient son SHA-256 et ouvrent Jobly. Aucun Node.js, Docker, compte ou clé API n’est nécessaire.

**macOS · Apple Silicon ou Intel**

```bash
/bin/bash -c 'a=x64; [ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && a=arm64; z="$HOME/Downloads/Jobly-0.7.0-darwin-$a.zip"; [ -f "$z" ] || { printf "%s\n" "Téléchargez le ZIP Jobly 0.7.0 pour votre Mac dans Téléchargements, puis réessayez."; exit 1; }; d=$(mktemp -d); /usr/bin/ditto -x -k "$z" "$d" && /bin/bash "$d/Jobly-0.7.0-darwin-$a/INSTALLER-macOS.sh"; r=$?; rm -rf "$d"; exit "$r"'
```

Les données personnelles sont conservées lors des mises à jour. Les protections du système restent actives ; une signature éditeur reconnue nécessite les certificats de publication.
