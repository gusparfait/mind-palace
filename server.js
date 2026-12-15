const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const DATA = path.join(__dirname, "canvas-data.json");
const PUB  = path.join(__dirname, "public");
const DIST = path.join(__dirname, "client", "dist");
const UPLOADS = path.join(PUB, "uploads");

if (!fs.existsSync(UPLOADS)) {
  fs.mkdirSync(UPLOADS, { recursive: true });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js":   "application/javascript; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif":  "image/gif",
  ".webp": "image/webp",
  ".svg":  "image/svg+xml",
  ".mp4":  "video/mp4",
  ".webm": "video/webm",
  ".mp3":  "audio/mpeg",
  ".wav":  "audio/wav",
  ".ogg":  "audio/ogg",
  ".m4a":  "audio/mp4",
  ".aac":  "audio/aac",
  ".flac": "audio/flac",
  ".ico":  "image/x-icon",
  ".woff2": "font/woff2",
  ".woff":  "font/woff"
};

function uid() {
  return crypto.randomBytes(6).toString("hex");
}

// Initial demo folders & boards
const DEFAULT_FOLDERS = [
  { id: "f_tiktok", name: "Vidéos TikTok & YouTube" },
  { id: "f_presentations", name: "Plans & Présentations" },
  { id: "f_general", name: "Général" }
];

const DEFAULT_CARDS = [
  {
    id: "c1",
    type: "note",
    x: 480,
    y: 120,
    icon: "🗣️",
    title: "What is Mind Palace?",
    body: "Milanote-style spatial workspace for visual planning.",
    tags: ["#text", "#idea"],
    badge: "4 Notes",
    borderColor: "#6366f1"
  },
  {
    id: "c2",
    type: "image",
    x: 760,
    y: 120,
    icon: "🖼️",
    title: "Visual Moodboard",
    body: "Reference image for project styling.",
    mediaUrl: "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=600&q=80",
    tags: ["#design", "#visual"],
    badge: "Photo",
    borderColor: "#3b82f6"
  },
  {
    id: "c3",
    type: "audio",
    x: 480,
    y: 380,
    icon: "🎵",
    title: "Voiceover Track",
    body: "Voiceover script narration audio.",
    mediaUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    tags: ["#audio"],
    badge: "Audio",
    borderColor: "#ec4899"
  }
];

let STORE = {
  activeBoardId: "b_tiktok",
  folders: DEFAULT_FOLDERS,
  boards: [
    {
      id: "b_tiktok",
      folderId: "f_tiktok",
      title: "Alex's Mind (Projet TikTok)",
      cards: DEFAULT_CARDS,
      connections: [],
      shapes: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: new Date().toISOString()
    }
  ],
  apiToken: "mp-" + uid() + uid()
};

// Safe Load data from disk
try {
  if (fs.existsSync(DATA)) {
    const raw = fs.readFileSync(DATA, "utf-8");
    const loaded = JSON.parse(raw);
    if (loaded && Array.isArray(loaded.boards) && loaded.boards.length > 0) {
      STORE.boards = loaded.boards.map(b => ({
        ...b,
        cards: Array.isArray(b.cards) ? b.cards : [],
        connections: Array.isArray(b.connections) ? b.connections : [],
        shapes: Array.isArray(b.shapes) ? b.shapes : []
      }));
      STORE.folders = Array.isArray(loaded.folders) && loaded.folders.length > 0 ? loaded.folders : DEFAULT_FOLDERS;
      STORE.activeBoardId = loaded.activeBoardId || loaded.boards[0].id;
      if (loaded.apiToken) STORE.apiToken = loaded.apiToken;
    } else if (loaded && Array.isArray(loaded.cards)) {
      // Legacy single-board format migration
      STORE.boards[0].cards = loaded.cards;
      STORE.boards[0].connections = loaded.connections || [];
      if (loaded.board && loaded.board.title) STORE.boards[0].title = loaded.board.title;
      if (loaded.viewport) STORE.boards[0].viewport = loaded.viewport;
      if (loaded.apiToken) STORE.apiToken = loaded.apiToken;
    }
  }
} catch (e) {
  console.error("Error loading canvas-data.json:", e.message);
}

function getActiveBoard() {
  let b = STORE.boards.find(x => x.id === STORE.activeBoardId);
  if (!b && STORE.boards.length > 0) {
    b = STORE.boards[0];
    STORE.activeBoardId = b.id;
  }
  return b;
}

function saveState() {
  try {
    // Sauvegarde horodatee avant ecrasement (rotation sur 30 fichiers).
    // Protege contre les ecrasements accidentels par un client perime.
    try {
      if (fs.existsSync(DATA)) {
        const bdir = path.join(path.dirname(DATA), "backups");
        if (!fs.existsSync(bdir)) fs.mkdirSync(bdir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        fs.copyFileSync(DATA, path.join(bdir, "canvas-" + stamp + ".json"));
        const backups = fs.readdirSync(bdir).filter(f => f.startsWith("canvas-")).sort();
        while (backups.length > 30) {
          const old = backups.shift();
          try { fs.unlinkSync(path.join(bdir, old)); } catch (_) {}
        }
      }
    } catch (e) {
      console.error("Backup failed:", e.message);
    }
    fs.writeFileSync(DATA, JSON.stringify(STORE, null, 2), "utf-8");
  } catch (e) {
    console.error("Error saving state:", e.message);
  }
}

// SSE Clients
const sseClients = new Set();
function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

const MAX_BODY_BYTES = 40 * 1024 * 1024;

function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;
    req.on("data", chunk => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        const err = new Error("Payload too large");
        err.status = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (aborted) return;
      try {
        const body = Buffer.concat(chunks).toString("utf8");
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", err => {
      if (!aborted) reject(err);
    });
  });
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type"
  });
  res.end(JSON.stringify(data));
}

function isAuthorized(req) {
  const auth = req.headers["authorization"] || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  return token === STORE.apiToken;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, "http://localhost:3000");
  const pathname = parsedUrl.pathname;

  // Global CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. SSE Real-time Stream
  if (pathname === "/api/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*"
    });
    res.write(`: connected\ndata: {"ok":true}\n\n`);
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  // 2. Public config endpoint for UI
  if (pathname === "/api/config" && req.method === "GET") {
    const active = getActiveBoard();
    sendJson(res, {
      token: STORE.apiToken,
      board: { id: active.id, title: active.title, folderId: active.folderId }
    });
    return;
  }

  // 3. MULTI-BOARD & FOLDER MANAGEMENT
  if (pathname === "/api/boards" && req.method === "GET") {
    sendJson(res, {
      activeBoardId: STORE.activeBoardId,
      folders: STORE.folders,
      boards: STORE.boards.map(b => ({
        id: b.id,
        folderId: b.folderId || "f_general",
        title: b.title,
        updatedAt: b.updatedAt,
        cardCount: (b.cards || []).length
      }))
    });
    return;
  }

  if (pathname === "/api/boards" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const newBoard = {
        id: "b_" + uid(),
        folderId: body.folderId || (STORE.folders[0] ? STORE.folders[0].id : "f_general"),
        title: body.title || "Nouveau Tableau",
        cards: [
          {
            id: "c_" + uid(),
            type: "note",
            x: 240,
            y: 160,
            icon: "💡",
            title: "Première Idée",
            body: "Commencez à organiser votre travail ou présentation ici...",
            tags: ["#plan"],
            borderColor: "#6366f1"
          }
        ],
        connections: [],
        viewport: { x: 50, y: 50, zoom: 1 },
        updatedAt: new Date().toISOString()
      };
      STORE.boards.push(newBoard);
      STORE.activeBoardId = newBoard.id;
      saveState();
      broadcast("board_switched", { activeBoardId: STORE.activeBoardId, board: newBoard });
      sendJson(res, newBoard, 201);
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, 400);
      return;
    }
  }

  if (pathname === "/api/boards/switch" && req.method === "POST") {
    try {
      const body = await readBody(req);
      if (body.boardId && STORE.boards.some(b => b.id === body.boardId)) {
        STORE.activeBoardId = body.boardId;
        saveState();
        const active = getActiveBoard();
        broadcast("board_switched", { activeBoardId: STORE.activeBoardId });
        sendJson(res, {
          ok: true,
          activeBoardId: STORE.activeBoardId,
          board: {
            id: active.id,
            title: active.title,
            folderId: active.folderId,
            cards: active.cards,
            connections: active.connections,
            viewport: active.viewport
          }
        });
        return;
      }
      sendJson(res, { error: "Board not found" }, 404);
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, 400);
      return;
    }
  }

  // Delete Board
  const boardDeleteMatch = pathname.match(/^\/api\/boards\/([^/]+)$/);
  if (boardDeleteMatch && req.method === "DELETE") {
    const id = boardDeleteMatch[1];
    if (STORE.boards.length <= 1) {
      sendJson(res, { error: "Impossible de supprimer le dernier tableau." }, 400);
      return;
    }
    STORE.boards = STORE.boards.filter(b => b.id !== id);
    if (STORE.activeBoardId === id) {
      STORE.activeBoardId = STORE.boards[0].id;
    }
    saveState();
    broadcast("boards_updated", { activeBoardId: STORE.activeBoardId });
    sendJson(res, { ok: true, activeBoardId: STORE.activeBoardId });
    return;
  }

  // Update Board Metadata (Title, Folder)
  if (boardDeleteMatch && req.method === "PUT") {
    const id = boardDeleteMatch[1];
    const targetBoard = STORE.boards.find(b => b.id === id);
    if (!targetBoard) {
      sendJson(res, { error: "Tableau introuvable." }, 404);
      return;
    }
    try {
      const body = await readBody(req);
      if (body.title) targetBoard.title = body.title;
      if (body.folderId) targetBoard.folderId = body.folderId;
      targetBoard.updatedAt = new Date().toISOString();
      saveState();
      broadcast("boards_updated", { activeBoardId: STORE.activeBoardId });
      sendJson(res, targetBoard);
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, 400);
      return;
    }
  }

  // Create Folder
  if (pathname === "/api/folders" && req.method === "POST") {
    try {
      const body = await readBody(req);
      const newFolder = {
        id: "f_" + uid(),
        name: body.name || "Nouveau Dossier"
      };
      STORE.folders.push(newFolder);
      saveState();
      broadcast("boards_updated", { folders: STORE.folders });
      sendJson(res, newFolder, 201);
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, 400);
      return;
    }
  }

  // Delete Folder
  const folderDeleteMatch = pathname.match(/^\/api\/folders\/([^/]+)$/);
  if (folderDeleteMatch && req.method === "DELETE") {
    const fId = folderDeleteMatch[1];
    STORE.folders = STORE.folders.filter(f => f.id !== fId);
    // Move any boards inside this folder to general
    STORE.boards.forEach(b => {
      if (b.folderId === fId) b.folderId = "f_general";
    });
    saveState();
    broadcast("boards_updated", { folders: STORE.folders });
    sendJson(res, { ok: true });
    return;
  }

  // 4. UI Active Board State sync endpoint (Full Backward Compatibility)
  if (pathname === "/api/state") {
    const active = getActiveBoard();
    if (req.method === "GET") {
      sendJson(res, {
        board: {
          id: active.id,
          title: active.title,
          folderId: active.folderId,
          updatedAt: active.updatedAt
        },
        cards: active.cards || [],
        connections: active.connections || [],
        shapes: active.shapes || [],
        viewport: active.viewport || { x: 0, y: 0, zoom: 1 },
        activeBoardId: STORE.activeBoardId,
        folders: STORE.folders,
        apiToken: STORE.apiToken
      });
      return;
    }
    if (req.method === "POST" || req.method === "PUT") {
      try {
        const body = await readBody(req);
        // ── PROTECTION ANTI-EFFACEMENT (incident du 01/11/2026) ──
        // En JS, `if (body.cards)` est VRAI pour un tableau vide [] : un client
        // avec un etat perime (autre onglet, page rechargee) ecrasait tout.
        // Regle : on refuse de remplacer une liste non vide par une liste vide,
        // sauf demande explicite avec { force: true }.
        if (Array.isArray(body.cards) && body.cards.length === 0
            && Array.isArray(active.cards) && active.cards.length > 0
            && !body.force) {
          console.warn("[protection] ecrasement refuse : %d cartes -> 0", active.cards.length);
          sendJson(res, {
            error: "Refus d'effacer " + active.cards.length + " cartes. Envoyer {force:true} pour confirmer.",
            cards: active.cards.length,
            protected: true
          }, 409);
          return;
        }
        if (Array.isArray(body.cards)) {
          // ── PROTECTION ANTI-REGRESSION (incident du 06/11/2026) ──
          // La garde d'origine ne protegeait que la transition N -> 0.
          // Un onglet avec un etat perime a envoye 22 -> 17 cartes et fait
          // disparaitre 5 cartes sans declencher la protection.
          // Regle : on refuse TOUTE reduction du nombre de cartes
          // (sauf si les ids disparus sont explicitement listes dans `removeIds`).
          const avant = Array.isArray(active.cards) ? active.cards.length : 0;
          const apres = body.cards.length;
          const idsAvant = new Set((active.cards || []).map(c => c.id));
          const idsApres = new Set(body.cards.map(c => c.id));
          const disparus = [...idsAvant].filter(id => !idsApres.has(id));
          const declares = new Set(Array.isArray(body.removeIds) ? body.removeIds : []);
          const nonDeclares = disparus.filter(id => !declares.has(id));

          if (nonDeclares.length > 0 && !body.force) {
            console.warn("[protection] perte de %d carte(s) refusee (non declaree)", nonDeclares.length);
            sendJson(res, {
              error: "Refus : " + nonDeclares.length + " carte(s) disparaitraient sans avoir ete supprimees explicitement. Envoyer removeIds ou {force:true}.",
              perdues: nonDeclares,
              cartes_avant: avant,
              cartes_envoyees: apres,
              protected: true
            }, 409);
            return;
          }
          active.cards = body.cards;
        }
        if (Array.isArray(body.connections)) active.connections = body.connections;
        // Meme garde pour les formes : ne jamais vider une liste non vide par [].
        if (Array.isArray(body.shapes)) {
          if (body.shapes.length === 0
              && Array.isArray(active.shapes) && active.shapes.length > 0
              && !body.force) {
            console.warn("[protection] effacement des formes refuse : %d -> 0", active.shapes.length);
            sendJson(res, {
              error: "Refus d'effacer " + active.shapes.length + " formes. Envoyer {force:true} pour confirmer.",
              shapes: active.shapes.length,
              protected: true
            }, 409);
            return;
          }
          active.shapes = body.shapes;
        }
        if (body.board && body.board.title) active.title = body.board.title;
        if (body.board && body.board.folderId) active.folderId = body.board.folderId;
        if (body.viewport) active.viewport = body.viewport;
        active.updatedAt = new Date().toISOString();
        saveState();
        broadcast("state_synced", { ok: true, activeBoardId: STORE.activeBoardId });
        sendJson(res, { ok: true });
      } catch (err) {
        sendJson(res, { error: err.message }, 400);
      }
      return;
    }
  }

  // 5. File Upload endpoint (Images / Videos / Audio / Files)
  if (pathname === "/api/upload" && req.method === "POST") {
    try {
      const body = await readBody(req);
      if (!body.data) {
        sendJson(res, { error: "No data provided" }, 400);
        return;
      }

      let base64Data = body.data;
      let filename = typeof body.filename === "string" && body.filename.trim()
        ? body.filename.trim()
        : ("file_" + Date.now() + ".png");
      const cleanName = path.basename(filename).replace(/[^a-zA-Z0-9_.-]/g, "_");
      const uploadExt = path.extname(cleanName).toLowerCase();
      const blockedUploadExt = /^\.(html?|xhtml|svgz?|m?js|cjs|ts|tsx|jsx|php\d*|phtml|asp|aspx|jsp|sh|bash|bat|cmd|ps1|exe|dll|msi|scr|vbs|jar|py|rb|pl|cgi)$/i;
      if (!uploadExt || blockedUploadExt.test(uploadExt)) {
        sendJson(res, { error: "Type de fichier non autorisé" }, 400);
        return;
      }
      const targetName = uid() + "_" + cleanName;
      const targetPath = path.join(UPLOADS, targetName);

      if (base64Data.includes(";base64,")) {
        base64Data = base64Data.split(";base64,").pop();
      }

      fs.writeFileSync(targetPath, Buffer.from(base64Data, "base64"));
      const fileUrl = "/uploads/" + targetName;
      sendJson(res, { ok: true, url: fileUrl, filename: cleanName.replace(/\.[^/.]+$/, "") });
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, err.status || 500);
      return;
    }
  }

  // 6. REST API for external AI agents (/canvas/*)
  if (pathname.startsWith("/canvas/")) {
    if (pathname === "/canvas/token" && req.method === "GET") {
      sendJson(res, { token: STORE.apiToken });
      return;
    }

    if (!isAuthorized(req)) {
      sendJson(res, { error: "Unauthorized. Provide Authorization: Bearer " + STORE.apiToken }, 401);
      return;
    }

    const active = getActiveBoard();

    try {
      if (pathname === "/canvas/state" && req.method === "GET") {
        sendJson(res, {
          board: { id: active.id, title: active.title, folderId: active.folderId },
          cards: active.cards,
          connections: active.connections,
          viewport: active.viewport
        });
        return;
      }

      if (pathname === "/canvas/cards" && req.method === "GET") {
        sendJson(res, active.cards);
        return;
      }

      if (pathname === "/canvas/cards" && req.method === "POST") {
        const b = await readBody(req);
        const card = {
          id: "c" + uid(),
          type: b.type || "note",
          x: typeof b.x === "number" ? b.x : 200,
          y: typeof b.y === "number" ? b.y : 200,
          icon: b.icon || (b.type === "image" ? "🖼️" : b.type === "audio" ? "🎵" : b.type === "video" ? "🎬" : b.type === "link" ? "🔗" : b.type === "todo" ? "☑️" : "📝"),
          title: b.title || "Untitled Card",
          body: b.body || "",
          mediaUrl: b.mediaUrl || "",
          linkUrl: b.linkUrl || "",
          todos: Array.isArray(b.todos) ? b.todos : [],
          tags: Array.isArray(b.tags) ? b.tags : [],
          badge: b.badge || "",
          borderColor: b.borderColor || "#e5e7eb",
          // Cartes fichier : on conserve les metadonnees utiles au rendu
          fileName: b.fileName || "",
          fileExt: b.fileExt || "",
          fileSize: b.fileSize || "",
          fillColor: b.fillColor || "",
          frameId: b.frameId || ""
        };
        active.cards.push(card);
        saveState();
        broadcast("card_created", card);
        sendJson(res, card, 201);
        return;
      }

      const cardMatch = pathname.match(/^\/canvas\/cards\/([^/]+)$/);
      if (cardMatch) {
        const id = cardMatch[1];
        const idx = active.cards.findIndex(c => c.id === id);

        if (req.method === "PUT") {
          if (idx < 0) { sendJson(res, { error: "Card not found" }, 404); return; }
          const b = await readBody(req);
          Object.assign(active.cards[idx], b);
          saveState();
          broadcast("card_updated", active.cards[idx]);
          sendJson(res, active.cards[idx]);
          return;
        }

        if (req.method === "DELETE") {
          if (idx < 0) { sendJson(res, { error: "Card not found" }, 404); return; }
          active.cards.splice(idx, 1);
          active.connections = active.connections.filter(c => c.from !== id && c.to !== id);
          saveState();
          broadcast("card_deleted", { id });
          sendJson(res, { ok: true, deleted: id });
          return;
        }
      }

      if (pathname === "/canvas/connections" && req.method === "GET") {
        sendJson(res, active.connections);
        return;
      }

      if (pathname === "/canvas/connections" && req.method === "POST") {
        const b = await readBody(req);
        if (!b.from || !b.to) {
          sendJson(res, { error: "Missing 'from' or 'to' parameters" }, 400);
          return;
        }
        const conn = {
          id: "cn" + uid(),
          from: b.from,
          to: b.to,
          label: b.label || "",
          style: b.style || "dashed"
        };
        active.connections.push(conn);
        saveState();
        broadcast("conn_created", conn);
        sendJson(res, conn, 201);
        return;
      }

      const connMatch = pathname.match(/^\/canvas\/connections\/([^/]+)$/);
      if (connMatch && req.method === "DELETE") {
        const id = connMatch[1];
        active.connections = active.connections.filter(c => c.id !== id);
        saveState();
        broadcast("conn_deleted", { id });
        sendJson(res, { ok: true, deleted: id });
        return;
      }

      if (pathname === "/canvas/board" && req.method === "PUT") {
        const b = await readBody(req);
        if (typeof b.title === "string" && b.title.trim()) active.title = b.title.trim();
        if (typeof b.folderId === "string" && b.folderId.trim()) active.folderId = b.folderId.trim();
        if (b.viewport && typeof b.viewport === "object") active.viewport = b.viewport;
        active.updatedAt = new Date().toISOString();
        saveState();
        broadcast("board_updated", active);
        sendJson(res, active);
        return;
      }

      sendJson(res, { error: "Endpoint not found" }, 404);
      return;
    } catch (err) {
      sendJson(res, { error: err.message }, 500);
      return;
    }
  }

  // 7. Static files — build SPA Astryx (client/dist) + fallback public/ + uploads (public/uploads)
  const distIndex = path.join(DIST, "index.html");
  const staticRoot = fs.existsSync(distIndex) ? DIST : PUB;
  let filePath;
  if (pathname.startsWith("/uploads/")) {
    filePath = path.join(PUB, pathname.slice(1));        // uploads restent dans public/uploads
  } else {
    filePath = pathname === "/" ? path.join(staticRoot, "index.html") : path.join(staticRoot, pathname.slice(1));
  }
  filePath = path.normalize(filePath);

  // Anti path-traversal : le fichier doit rester dans staticRoot ou dans UPLOADS
  const inStatic = filePath === staticRoot || filePath.startsWith(staticRoot + path.sep);
  const inUploads = pathname.startsWith("/uploads/") && filePath.startsWith(UPLOADS + path.sep);
  if (!inStatic && !inUploads) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("403 Forbidden");
    return;
  }

  const ext = path.extname(filePath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const isMedia = /\.(png|jpe?g|gif|webp|svg|mp4|webm|mp3|wav|ogg|m4a|aac|flac|ico|woff2?)$/i.test(ext);
    const headers = { "Content-Type": MIME[ext] || "text/plain" };
    // Médias (uploads) : cache long. Assets SPA (hashés) : cache immutable. HTML : jamais caché.
    if (isMedia) headers["Cache-Control"] = "public, max-age=3600";
    else if (pathname.startsWith("/assets/")) headers["Cache-Control"] = "public, max-age=31536000, immutable";
    else headers["Cache-Control"] = "no-store, no-cache, must-revalidate";
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  } else {
    // API / uploads introuvables -> 404 ; sinon fallback SPA vers index.html
    if (pathname.startsWith("/uploads/") || pathname.startsWith("/api/") || pathname.startsWith("/canvas/") || ext) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("404 Not Found");
      return;
    }
    const indexFile = path.join(staticRoot, "index.html");
    if (fs.existsSync(indexFile)) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate" });
      fs.createReadStream(indexFile).pipe(res);
    } else {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("404 Not Found");
    }
  }
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log("\n  ========================================");
  console.log("   Mind Palace (Milanote-Style Planning)");
  console.log("   URL: http://" + displayHost + ":" + PORT);
  console.log("   Bind: " + HOST + ":" + PORT);
  console.log("   Agent Token: " + STORE.apiToken);
  console.log("  ========================================\n");
});
