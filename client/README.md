# Mind Palace × Astryx (Refonte Option A)

Interface React 19 + TypeScript + Vite basée sur **Meta Astryx** (`@astryxdesign/core`, thèmes `neutral`, `stone`, `matcha`, `gothic`), connectée au backend existant de Mind Palace ([`../server.js`](../server.js)) **sans modifier aucun fichier de Mind Palace**.

## Lancer en développement

1. Démarrer le backend Mind Palace (port `3000`) dans un premier terminal :
   ```bash
   node server.js
   ```
2. Démarrer le nouveau client Astryx (port `5173`, proxy automatique vers `/api`, `/canvas` et `/uploads`) dans un second terminal :
   ```bash
   npm --prefix client run dev
   ```
3. Ouvrir :
   - **Nouvelle UI Astryx** : `http://localhost:5173`
   - **Mind Palace original (intact)** : `http://localhost:3000`
