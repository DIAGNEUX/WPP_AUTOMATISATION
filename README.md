# Atlas Tools

Application web pour les workflows MiniCorner, Rajafolies, Hypercat et Bons Plans.

## Utilisation

```bash
npm install
npm run dev
npm run build
npm run preview
```

Télécharger les fichiers Excel sur son ordinateur, puis les sélectionner ou les déposer dans le module souhaité. Les fichiers Excel sont analysés dans le navigateur, sans connexion directe à Jira.

MiniCorner ne vérifie pas les identifiants par rapport à un catalogue existant. Vérifier manuellement les identifiants générés avant leur utilisation.

## Serveur des agents

`npm run dev` démarre Vite et le serveur local des agents sur le port 8787. Les fichiers des agents sont stockés dans `.data/`, qui doit rester local. Le serveur des agents n'est pas nécessaire pour importer des fichiers Excel et ne doit pas être exposé publiquement sans sécurisation adaptée.

## Avant publication

Les fichiers `.env` et `.data/` sont ignorés par Git. Cela ne retire pas les fichiers déjà suivis ou présents dans l'historique : vérifier le contenu et l'historique du dépôt avant tout envoi, ainsi que l'autorisation de l'entreprise.

## Déploiement Vercel

Importer le dépôt Git avec le framework Vite. La commande de build est `npm run build` et le dossier de sortie est `dist`. Le fichier `vercel.json` permet l'accès direct aux pages de l'application.

Le déploiement est une application statique : il ne démarre pas le serveur local des agents.
