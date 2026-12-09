# Jobly 0.7.0 — collecte des offres et analyse locale

Le collecteur consulte France Travail et les sources spécialisées par lots. Le classement local permet de continuer à rechercher et consulter les offres lorsque l’assistant est désactivé ou indisponible.

ChatGPT utilise l’abonnement autorisé pour classer les annonces ambiguës, dans la limite fixée dans **Assistant** et selon les modèles et quotas disponibles sur le compte. GitHub Copilot (téléchargé à la demande et vérifié par empreinte SHA-512 lors de la première connexion) et Ollama restent disponibles. Les offres déjà classées sont mises en cache pour limiter les appels répétés ; les fichiers de cache HTTP de plus de 7 jours sont purgés automatiquement.

Le connecteur Claude Desktop donne accès à l’offre explicitement partagée depuis sa fiche. L’analyseur de CV ATS (`/analyse-cv`) fonctionne quant à lui 100 % hors réseau à partir du PDF déposé par l’utilisateur.

Voir le [fonctionnement de la collecte nationale](https://github.com/VicGIT31/Jobly-job-finder-/blob/v0.6.2/docs/v0.6.2/COLLECTE.md) et les [parcours ATS, ChatGPT et Claude](ANALYSE.md).
