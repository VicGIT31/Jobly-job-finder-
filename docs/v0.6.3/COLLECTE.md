# Jobly 0.6.3 — collecte des offres

Le collecteur consulte France Travail et les sources spécialisées par lots. Le classement local permet de continuer à rechercher et consulter les offres lorsque l’assistant est désactivé ou indisponible.

ChatGPT utilise l’abonnement autorisé pour classer les annonces ambiguës, dans la limite fixée dans **Assistant** et selon les modèles et quotas disponibles sur le compte. Copilot et Ollama restent disponibles. Les offres déjà classées sont mises en cache pour limiter les appels répétés.

Le connecteur Claude Desktop donne accès à l’offre explicitement partagée depuis sa fiche. Il n’intervient pas dans la collecte automatique.

Voir le [fonctionnement de la collecte nationale](https://github.com/VicGIT31/Jobly-job-finder-/blob/v0.6.2/docs/v0.6.2/COLLECTE.md) et les [parcours de connexion](ANALYSE.md).
