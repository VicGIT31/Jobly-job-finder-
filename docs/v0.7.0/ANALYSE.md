# Jobly 0.7.0 — analyseur de CV ATS, comptes IA et allègement

Jobly conserve le profil, les favoris, le CV et le suivi de candidatures sur l’ordinateur. Une mise à jour conserve ce dossier de données et supprime automatiquement les anciennes copies d’installation devenues inutiles.

## Analyser son CV avec le moteur ATS local

1. Ouvrez **Analyse CV** depuis la barre de navigation (ou `⌘K` / `Ctrl+K` → *Analyseur de CV*).
2. **Glissez-déposez simplement votre CV PDF** (5 Mo maximum) sur la fenêtre.
3. Jobly calcule instantanément votre **score ATS sur 100** réparti en quatre piliers de 25 points (**Lisibilité PDF**, **Structure & contacts**, **Impact & chiffres**, **Compétences métiers**) et affiche la liste priorisée des **points à améliorer** avec le gain estimé (`+X pts`) et des exemples Avant / Après.
4. En option, comparez votre CV à une offre Jobly sauvegardée ou à une annonce externe collée.

L’intégralité de l’analyse ATS s’exécute localement sur votre appareil, en quelques millisecondes et sans envoyer votre CV à un service distant. Tous les secteurs couverts par Jobly (Tech, Commerce & Category Manager, Assurance/Banque/Finance, Barista/Hôtellerie, ASV/Vétérinaire, BTP, Santé, Industrie, Logistique…) disposent d’un calibrage équitable.

## Utiliser un abonnement ChatGPT

1. Dans Jobly, ouvrez **Assistant**, sélectionnez **ChatGPT**, puis cliquez sur **Continuer avec ChatGPT**.
2. Dans le navigateur, connectez-vous et autorisez l’utilisation de votre abonnement si votre compte est éligible.
3. Revenez dans Jobly. Choisissez un modèle autorisé et enregistrez.

Les identifiants sont protégés par le stockage sécurisé du système. Jobly utilise des extraits d’annonces pour le classement. Vous pouvez gérer l’usage ou déconnecter votre compte dans **Assistant**. Ce parcours est destiné aux installations locales à usage personnel non commercial. [Documentation OpenAI](https://developers.openai.com/siwc/token-sharing-open-source)

## Utiliser Claude Desktop

1. Connectez-vous normalement dans **Claude Desktop**.
2. Dans **Jobly → Assistant**, cliquez sur **Exporter le connecteur**. Dans les réglages de Claude Desktop, ouvrez **Extensions → Réglages avancés → Installer une extension** et sélectionnez `Jobly-Claude.mcpb`.
3. Ouvrez une annonce dans Jobly, puis cliquez sur **Partager avec Claude**.
4. Dans Claude Desktop, demandez « Lis l’offre Jobly et résume les missions et les critères de candidature ». Autorisez l’outil Jobly si Claude le demande.

Le connecteur lit le titre, l’entreprise, la ville, le contrat et un extrait de l’annonce choisie. Le partage expire après 30 minutes. Vous pouvez l’effacer à tout moment depuis **Assistant**. [Installer une extension Claude Desktop](https://support.claude.com/fr/articles/10949351-demarrage-avec-les-serveurs-mcp-locaux-sur-claude-desktop)

## Réduction de l’empreinte disque en 0.7.0

- Binaires PostgreSQL amincis à l’architecture cible et préservation des liens symboliques dynamiques (~250 Mo économisés sur macOS).
- Moteur natif GitHub Copilot (~185 Mo) téléchargé et vérifié par SHA-512 uniquement à la première connexion Copilot, au lieu d’alourdir toutes les installations.
- Élagage des paquets de compilation inutiles du serveur Next.js autonome et limitation des locales Electron au français et à l’anglais.
- Nettoyage automatique des sauvegardes binaires d’anciennes installations et expiration à 7 jours du cache HTTP de collecte.
