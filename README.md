# 🧠 Mind Palace — Espace Visuel de Planification (Style Milanote)

Un espace de travail visuel fluide, minimaliste et puissant pour organiser vos idées, projets vidéos, présentations et plans créatifs, inspiré de l'ergonomie de **Milanote**.

![Mind Palace Workspace](screenshot.png)

---

## ✨ Fonctionnalités Principales

### 📁 Organisation en Dossiers & Multi-Travaux
- **Gestionnaire de Projets** : Rangez chaque plan ou présentation dans son dossier dédié.
- **Nouveaux Travaux Dédiés** : Créez de nouveaux tableaux vierges en 1 clic sans mélanger vos travaux.
- **Navigation Rapide** : Barre latérale, dossiers repliables et bascule instantanée d'un projet à un autre.

### 📝 Cartes & Médias Riches
- **Notes textuelles** avec tags colorés dynamiques (`#script`, `#idée`, `#roadmap`, etc.) et choix d'icônes.
- **Images** : Import par fichier local, par URL web (`http://`/`https://`), ou par glisser-déposer. Zoom plein écran (Lightbox) au clic.
- **Audio** : Lecteur audio intégré pour vos bandes son, mémos vocaux et podcasts.
- **Vidéos** : Intégration YouTube, Vimeo et fichiers vidéo directs.
- **Liens Web** : Cartes favoris avec nom de domaine et accès direct en un clic.
- **Checklists** : Listes de tâches interactives avec cases à cocher.

### 🔗 Liens & Connexions Visuelles (Courbes de Bézier)
- **2 manières de relier** :
  - **Glisser-Déposer** depuis l'une des 4 pastilles d'ancrage cardinales (Haut, Bas, Droite, Gauche).
  - **Clic-à-Clic** pour relier facilement deux cartes.
- **Flèches directionnelles & Points d'ancrage** élégants.
- **Étiquettes de liens** : Ajoutez du texte sur les connexions (*Roadmap*, *Dépendance*, *Idée liée*) et alternez entre ligne continue et pointillés.

### 🧲 Grille & Organisation
- **Aimant Magnétique (Snap)** : Aligne automatiquement les cartes déplacées sur une grille régulière de 20px.
- **Aligner en Grille (Tidy)** : Réorganise automatiquement toutes les cartes en colonnes propres.

### ⌨️ Ergonomie & Confort
- **Annuler / Rétablir (Undo / Redo)** : Boutons dédiés + raccourcis `Ctrl+Z` / `Ctrl+Y`.
- **Navigation fluide** : Zoom molette, déplacement du canvas au clic maintenu, mini-carte interactive (Minimap).
- **Thème Sombre / Clair** en 1 clic.
- **Export / Import JSON** : Sauvegarde et portabilité complètes de vos tableaux.

---

## 🚀 Installation et Lancement

### Prérequis
- [Node.js](https://nodejs.org/) **22.13+** (inclut `npm` et l'exécution native des tests TypeScript)

### 1. Cloner, installer et compiler l'interface

```bash
git clone https://github.com/gusparfait/mind-palace.git
cd mind-palace
npm run setup
```

`npm run setup` installe les dépendances du frontend (`client/`) et génère le build de production dans `client/dist/`.

### 2. Démarrer le serveur

```bash
npm start
```

Ouvrez ensuite votre navigateur sur :

```text
http://localhost:3000
```

> **Windows** : après avoir exécuté `npm run setup` une première fois, vous pouvez aussi lancer le serveur avec `start.bat`.

---

## 🛠️ Mode Développement & Variables d'Environnement

Pour développer le frontend avec rechargement à chaud (Vite) :

```bash
# Terminal 1 : serveur backend & API (:3000)
npm start

# Terminal 2 : serveur de dev Vite
npm run dev:client
```

Variables d'environnement supportées par `server.js` :
- `PORT` : port d'écoute HTTP (défaut : `3000`)
- `HOST` : adresse d'écoute (défaut : `127.0.0.1` ; utilisez `HOST=0.0.0.0` pour exposer sur votre réseau local / VPN)

Exécuter les tests unitaires :

```bash
npm test
```

---

## 🔒 Données Locales & Confidentialité

- Au premier démarrage, `server.js` crée automatiquement un fichier `canvas-data.json` local avec un tableau d'accueil et un jeton API généré aléatoirement.
- Vos tableaux (`canvas-data.json`) et fichiers importés (`public/uploads/`) restent strictement locaux et sont exclus de Git par `.gitignore`.
- Un exemple de service Linux systemd est fourni dans `mind-palace.service.example`.

---

## 🧱 Architecture Technique
- **Backend** : Node.js natif (`http`, `fs`, `path`, `crypto`) — API REST `/api/*`, API agent `/canvas/*` authentifiée par jeton Bearer, synchronisation temps réel via Server-Sent Events (SSE) et service des fichiers statiques.
- **Frontend** : React 19, TypeScript, Vite, Tailwind CSS et composants **Astryx**.
- **Stockage** : Persistance automatique temps réel dans `canvas-data.json` et médias locaux dans `public/uploads/`.

---

## 📄 Licence
Sous licence MIT. Créé par [gusparfait](https://github.com/gusparfait).
