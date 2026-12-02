# Jobly 0.6.2 — application et données

Jobly est une application de bureau de recherche d’emploi en France. Chaque installation conserve son profil, ses offres, ses favoris, ses recherches et ses candidatures sur l’ordinateur. Au premier lancement, renseignez votre prénom et votre nom, puis choisissez un assistant de classement ou continuez sans IA.

## Fonctionnement local

- Electron affiche l’interface et lance les services embarqués. PostgreSQL conserve les données et Meilisearch accélère la recherche. Les services écoutent uniquement sur l’interface locale.
- Le catalogue enregistre la provenance des offres et leurs lieux. « Postuler » ouvre l’annonce d’origine et alimente le suivi local. L’envoi de la candidature s’effectue sur le site source.
- Une mise à jour remplace l’application et conserve le dossier de données. Le Bureau permet d’exporter une sauvegarde et de réparer l’index de recherche.

## Assistants facultatifs

Le choix GitHub Copilot ouvre une connexion à votre compte GitHub et affiche les modèles autorisés par votre formule. Ollama utilise les modèles de texte installés sur votre ordinateur. Seuls de courts extraits d’annonces sont utilisés pour le classement. Le profil, les données de candidature et le CV restent locaux. La collecte et la recherche restent utilisables sans assistant.

Consultez [COLLECTE.md](COLLECTE.md) pour les sources. Le ZIP de livraison contient `INSTALLER.md` pour l’installation et `VERIFICATION.md` pour les contrôles du paquet.
