import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type WheelEvent,
} from 'react';
import { Theme, type ThemeMode } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { stoneTheme } from '@astryxdesign/theme-stone/built';
import { matchaTheme } from '@astryxdesign/theme-matcha/built';
import { gothicTheme } from '@astryxdesign/theme-gothic/built';
import { LayerProvider } from '@astryxdesign/core/Layer';
import { AppShell } from '@astryxdesign/core/AppShell';
import { TopNav } from '@astryxdesign/core/TopNav';
import { Breadcrumbs, BreadcrumbItem } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { CommandPalette } from '@astryxdesign/core/CommandPalette';
import { createStaticSource, type SearchableItem } from '@astryxdesign/core/Typeahead';
import { Lightbox, type LightboxMedia } from '@astryxdesign/core/Lightbox';
import { useToast } from '@astryxdesign/core/Toast';
import { Kbd } from '@astryxdesign/core/Kbd';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import {
  Undo2,
  Redo2,
  StickyNote,
  Image as ImageIcon,
  Music,
  Film,
  Link2,
  CheckSquare,
  Magnet,
  LayoutGrid,
  Settings,
  Sun,
  Moon,
  Download,
  Palette,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Map as MapIcon,
  FolderOpen,
  MessageSquare,
  Search,
} from 'lucide-react';
import type {
  AstryxThemeId,
  BoardMeta,
  BoardSummary,
  CardData,
  ConnectionData,
  FolderData,
  PortSide,
  ViewportData,
} from './types';
import {
  createBoardOnServer,
  createFolderOnServer,
  deleteBoardOnServer,
  deleteFolderOnServer,
  fetchActiveState,
  fetchBoardsList,
  fetchConfig,
  saveActiveState,
  switchBoardOnServer,
  uploadMediaToServer,
} from './api';
import {
  getDomain,
  sanitizeHttpUrl,
  sanitizeMediaUrl,
  uid,
  validateUploadFile,
} from './utils';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { CanvasCard } from './components/CanvasCard';
import { Minimap } from './components/Minimap';
import {
  ConnectionEditModal,
  DeleteTargetAlert,
  MediaImportModal,
  NewBoardModal,
  NewFolderModal,
  SettingsModal,
  type MediaTabType,
} from './components/WorkspaceModals';

interface HistorySnapshot {
  cards: CardData[];
  connections: ConnectionData[];
}

interface CommandItem extends SearchableItem {
  auxiliaryData: {
    group: string;
    hint?: string;
    action: () => void;
  };
}

const THEMES = {
  neutral: neutralTheme,
  stone: stoneTheme,
  matcha: matchaTheme,
  gothic: gothicTheme,
} as const;

const THEME_LABELS: Record<AstryxThemeId, string> = {
  neutral: 'Neutral',
  stone: 'Stone',
  matcha: 'Matcha',
  gothic: 'Gothic (Dark)',
};

const ICON_CYCLE = ['📝', '💡', '🎯', '🖼️', '🎵', '🎬', '🔗', '☑️', '🚀', '📊', '🗺️', '💬'];
const COLOR_CYCLE = ['#e5e7eb', '#6366f1', '#10b981', '#f59e0b', '#3b82f6', '#ec4899', '#8b5cf6'];

interface CardSize {
  width: number;
  height: number;
}

function getCardSize(
  card: CardData,
  sizes: Record<string, CardSize>,
): CardSize {
  const measured = sizes[card.id];
  if (measured && measured.width > 0 && measured.height > 0) {
    return measured;
  }
  return {
    width: card.type === 'image' ? 276 : 244,
    height: 128,
  };
}

function getPortPoint(
  card: CardData,
  port: PortSide,
  sizes: Record<string, CardSize>,
): { x: number; y: number } {
  const { width, height } = getCardSize(card, sizes);
  switch (port) {
    case 'top':
      return { x: card.x + width / 2, y: card.y };
    case 'right':
      return { x: card.x + width, y: card.y + height / 2 };
    case 'bottom':
      return { x: card.x + width / 2, y: card.y + height };
    case 'left':
      return { x: card.x, y: card.y + height / 2 };
  }
}

function getBestPorts(
  from: CardData,
  to: CardData,
  sizes: Record<string, CardSize>,
): { p1Port: PortSide; p2Port: PortSide } {
  const fs = getCardSize(from, sizes);
  const ts = getCardSize(to, sizes);
  const dx = to.x + ts.width / 2 - (from.x + fs.width / 2);
  const dy = to.y + ts.height / 2 - (from.y + fs.height / 2);
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? { p1Port: 'right', p2Port: 'left' } : { p1Port: 'left', p2Port: 'right' };
  }
  return dy >= 0 ? { p1Port: 'bottom', p2Port: 'top' } : { p1Port: 'top', p2Port: 'bottom' };
}

interface MindPalaceWorkspaceProps {
  themeId: AstryxThemeId;
  colorMode: 'light' | 'dark';
  onChangeTheme: (id: AstryxThemeId) => void;
  onToggleColorMode: () => void;
}

function MindPalaceWorkspace({
  themeId,
  colorMode,
  onChangeTheme,
  onToggleColorMode,
}: MindPalaceWorkspaceProps) {
  const showToast = useToast();

  // Workspace data
  const [folders, setFolders] = useState<FolderData[]>([]);
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string>('b_tiktok');
  const [boardMeta, setBoardMeta] = useState<BoardMeta>({
    id: 'b_tiktok',
    title: "Alex's Mind",
    folderId: 'f_tiktok',
  });
  const [cards, setCards] = useState<CardData[]>([]);
  const [connections, setConnections] = useState<ConnectionData[]>([]);
  const [viewport, setViewport] = useState<ViewportData>({ x: 0, y: 0, zoom: 1 });
  const [apiToken, setApiToken] = useState<string>('');

  // UI & Canvas Interaction states
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(new Set());
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [connecting, setConnecting] = useState<{
    fromId: string;
    fromPort: PortSide;
    cursorCanvas: { x: number; y: number } | null;
  } | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Modals & Overlays
  const [mediaModal, setMediaModal] = useState<{ open: boolean; tab: MediaTabType }>({
    open: false,
    tab: 'image',
  });
  const [newBoardModal, setNewBoardModal] = useState<{ open: boolean; presetFolderId?: string }>({
    open: false,
  });
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingConn, setEditingConn] = useState<ConnectionData | null>(null);
  const [deleteBoardTarget, setDeleteBoardTarget] = useState<BoardSummary | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<FolderData | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<LightboxMedia | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1200, height: 800 });
  const [cardSizes, setCardSizes] = useState<Record<string, CardSize>>({});

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const lastLocalSaveAtRef = useRef<number>(0);
  const pendingRemovedIdsRef = useRef<Set<string>>(new Set());
  const stateRef = useRef({ boardMeta, cards, connections, viewport, cardSizes });
  stateRef.current = { boardMeta, cards, connections, viewport, cardSizes };

  const portDragRef = useRef<{ startedAt: { x: number; y: number } | null; dragged: boolean }>({
    startedAt: null,
    dragged: false,
  });

  // Dragging refs for 60fps pointer updates
  const dragCardsRef = useRef<{
    active: boolean;
    items: Array<{ id: string; offsetX: number; offsetY: number }>;
  }>({ active: false, items: [] });

  const panRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initVx: number;
    initVy: number;
  }>({ active: false, startX: 0, startY: 0, initVx: 0, initVy: 0 });

  const marqueeRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
  }>({ active: false, startX: 0, startY: 0 });

  const snapValue = useCallback(
    (v: number) => (snapToGrid ? Math.round(v / 20) * 20 : v),
    [snapToGrid],
  );

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const { x: vx, y: vy, zoom } = stateRef.current.viewport;
      return {
        x: (clientX - rect.left - vx) / zoom,
        y: (clientY - rect.top - vy) / zoom,
      };
    },
    [],
  );

  const buildSavePayload = useCallback(() => {
    const { boardMeta: bm, cards: cs, connections: cn, viewport: vp } = stateRef.current;
    const removeIds = Array.from(pendingRemovedIdsRef.current);
    return {
      removeIds,
      payload: {
        board: { title: bm.title, folderId: bm.folderId },
        cards: cs,
        connections: cn,
        viewport: vp,
        ...(removeIds.length > 0 ? { removeIds } : {}),
        ...(cs.length === 0 && removeIds.length > 0 ? { force: true } : {}),
      },
    };
  }, []);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      lastLocalSaveAtRef.current = Date.now();
      const { payload, removeIds } = buildSavePayload();
      saveActiveState(payload)
        .then(() => {
          removeIds.forEach((id) => pendingRemovedIdsRef.current.delete(id));
        })
        .catch(() => {
          showToast({ body: 'Erreur de sauvegarde sur le serveur', type: 'error' });
        });
    }, 350);
  }, [buildSavePayload, showToast]);

  // Sauvegarde immédiate (flush) — survit à la fermeture d'onglet grâce à keepalive.
  const flushSave = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    lastLocalSaveAtRef.current = Date.now();
    const { payload, removeIds } = buildSavePayload();
    void saveActiveState(payload, { keepalive: true })
      .then(() => {
        removeIds.forEach((id) => pendingRemovedIdsRef.current.delete(id));
      })
      .catch(() => {
        /* silencieux : on ne peut plus notifier pendant l'unload */
      });
  }, [buildSavePayload]);

  // Filet de sécurité : flush à la fermeture / mise en arrière-plan + re-sauvegarde périodique.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSave();
    };
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (Date.now() - lastLocalSaveAtRef.current > 30000) flushSave();
    }, 30000);
    return () => {
      window.removeEventListener('beforeunload', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [flushSave]);

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-39),
      {
        cards: structuredClone(stateRef.current.cards),
        connections: structuredClone(stateRef.current.connections),
      },
    ]);
    setRedoStack([]);
  }, []);

  const syncRemovedIdsAcrossTransition = useCallback((prevCards: CardData[], nextCards: CardData[]) => {
    const nextIds = new Set(nextCards.map((c) => c.id));
    prevCards.forEach((c) => {
      if (!nextIds.has(c.id)) pendingRemovedIdsRef.current.add(c.id);
    });
    nextIds.forEach((id) => pendingRemovedIdsRef.current.delete(id));
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      syncRemovedIdsAcrossTransition(stateRef.current.cards, last.cards);
      setRedoStack((r) => [
        ...r,
        {
          cards: structuredClone(stateRef.current.cards),
          connections: structuredClone(stateRef.current.connections),
        },
      ]);
      setCards(last.cards);
      setConnections(last.connections);
      scheduleSave();
      return prev.slice(0, -1);
    });
  }, [scheduleSave, syncRemovedIdsAcrossTransition]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      syncRemovedIdsAcrossTransition(stateRef.current.cards, next.cards);
      setUndoStack((u) => [
        ...u,
        {
          cards: structuredClone(stateRef.current.cards),
          connections: structuredClone(stateRef.current.connections),
        },
      ]);
      setCards(next.cards);
      setConnections(next.connections);
      scheduleSave();
      return prev.slice(0, -1);
    });
  }, [scheduleSave, syncRemovedIdsAcrossTransition]);

  const fitAllToScreen = useCallback((targetCards?: CardData[]) => {
    const list = (targetCards ?? stateRef.current.cards).filter(
      (c) => Number.isFinite(c.x) && Number.isFinite(c.y),
    );
    const el = viewportRef.current;
    if (!el || list.length === 0) return;
    const xs = list.map((c) => c.x);
    const ys = list.map((c) => c.y);
    const minX = Math.min(...xs) - 60;
    const minY = Math.min(...ys) - 60;
    const maxX = Math.max(...xs) + 320;
    const maxY = Math.max(...ys) + 280;
    const boxW = Math.max(200, maxX - minX);
    const boxH = Math.max(200, maxY - minY);
    const viewW = Math.max(200, el.clientWidth);
    const viewH = Math.max(200, el.clientHeight);
    const newZoom = Math.max(0.2, Math.min(1.15, Math.min(viewW / boxW, viewH / boxH) * 0.88));
    setViewport({
      zoom: newZoom,
      x: (viewW - boxW * newZoom) / 2 - minX * newZoom,
      y: (viewH - boxH * newZoom) / 2 - minY * newZoom,
    });
  }, []);

  const refreshBoardsList = useCallback(async () => {
    try {
      const data = await fetchBoardsList();
      setFolders(data.folders || []);
      setBoards(data.boards || []);
      setActiveBoardId(data.activeBoardId);
    } catch {
      // backend might be starting
    }
  }, []);

  const reloadActiveBoardState = useCallback(async () => {
    try {
      const state = await fetchActiveState();
      setFolders(state.folders || []);
      setActiveBoardId(state.activeBoardId);
      setBoardMeta(state.board);
      pendingRemovedIdsRef.current.clear();
      setCards(state.cards || []);
      setConnections(state.connections || []);
      if (state.viewport) setViewport(state.viewport);
    } catch {
      // ignore transient SSE sync fetch error
    }
  }, []);

  // Initial load + full SSE subscription
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [cfg, list, state] = await Promise.all([
          fetchConfig(),
          fetchBoardsList(),
          fetchActiveState(),
        ]);
        if (!mounted) return;
        setApiToken(cfg.token || state.apiToken || '');
        setFolders(list.folders || state.folders || []);
        setBoards(list.boards || []);
        setActiveBoardId(list.activeBoardId || state.activeBoardId);
        setBoardMeta(state.board);
        setCards(state.cards || []);
        setConnections(state.connections || []);
        if (state.viewport) setViewport(state.viewport);
        window.setTimeout(() => fitAllToScreen(state.cards || []), 80);
      } catch {
        showToast({
          body: 'Serveur Mind Palace hors ligne (lancez node server.js sur :3000)',
          type: 'error',
        });
      }
    })();

    const es = new EventSource('/api/events');
    const handleRemoteBoardSync = () => {
      if (Date.now() - lastLocalSaveAtRef.current < 800) return;
      refreshBoardsList();
      reloadActiveBoardState();
    };
    es.addEventListener('board_switched', handleRemoteBoardSync);
    es.addEventListener('boards_updated', () => refreshBoardsList());
    es.addEventListener('state_synced', handleRemoteBoardSync);
    es.addEventListener('card_created', handleRemoteBoardSync);
    es.addEventListener('card_updated', handleRemoteBoardSync);
    es.addEventListener('card_deleted', handleRemoteBoardSync);
    es.addEventListener('conn_created', handleRemoteBoardSync);
    es.addEventListener('conn_deleted', handleRemoteBoardSync);
    es.addEventListener('board_updated', handleRemoteBoardSync);
    return () => {
      mounted = false;
      es.close();
    };
  }, [fitAllToScreen, refreshBoardsList, reloadActiveBoardState, showToast]);

  // Keep sidebar active board cardCount synced with live cards state
  useEffect(() => {
    setBoards((bs) => {
      const target = bs.find((b) => b.id === activeBoardId);
      if (!target || target.cardCount === cards.length) return bs;
      return bs.map((b) => (b.id === activeBoardId ? { ...b, cardCount: cards.length } : b));
    });
  }, [cards.length, activeBoardId]);

  // Measure actual rendered card dimensions for accurate SVG ports & label centering
  useLayoutEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('[data-card-id]');
    if (els.length === 0) return;
    const measure = () => {
      setCardSizes((prev) => {
        let changed = false;
        const next: Record<string, CardSize> = {};
        els.forEach((el) => {
          const id = el.dataset.cardId;
          if (!id) return;
          const w = el.offsetWidth;
          const h = el.offsetHeight;
          next[id] = { width: w, height: h };
          if (!prev[id] || prev[id].width !== w || prev[id].height !== h) {
            changed = true;
          }
        });
        if (!changed && Object.keys(prev).length === Object.keys(next).length) {
          return prev;
        }
        return next;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    els.forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [cards]);

  // ResizeObserver for viewport dimensions
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setViewportSize({ width: el.clientWidth, height: el.clientHeight });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Board Switching & Creation
  const handleSwitchBoard = useCallback(
    async (boardId: string) => {
      if (boardId === activeBoardId) return;
      try {
        const res = await switchBoardOnServer(boardId);
        setActiveBoardId(res.activeBoardId);
        setBoardMeta({
          id: res.board.id,
          title: res.board.title,
          folderId: res.board.folderId,
        });
        pendingRemovedIdsRef.current.clear();
        setCards(res.board.cards || []);
        setConnections(res.board.connections || []);
        setViewport(res.board.viewport || { x: 0, y: 0, zoom: 1 });
        setSelectedCardIds(new Set());
        setUndoStack([]);
        setRedoStack([]);
        window.setTimeout(() => fitAllToScreen(res.board.cards || []), 60);
      } catch (err) {
        showToast({
          body: err instanceof Error ? err.message : 'Erreur de chargement',
          type: 'error',
        });
      }
    },
    [activeBoardId, fitAllToScreen, showToast],
  );

  // Card Operations
  const createCard = useCallback(
    (opts: Partial<CardData> = {}) => {
      pushHistory();
      const el = viewportRef.current;
      const center = el
        ? screenToCanvas(
            el.getBoundingClientRect().left + el.clientWidth / 2,
            el.getBoundingClientRect().top + el.clientHeight / 2,
          )
        : { x: 300, y: 200 };

      const type = opts.type || 'note';
      const defaultIcon =
        type === 'image'
          ? '🖼️'
          : type === 'audio'
            ? '🎵'
            : type === 'video'
              ? '🎬'
              : type === 'link'
                ? '🔗'
                : type === 'todo'
                  ? '☑️'
                  : '📝';

      const newCard: CardData = {
        id: uid('c'),
        type,
        x: snapValue(opts.x !== undefined ? opts.x : center.x - 120),
        y: snapValue(opts.y !== undefined ? opts.y : center.y - 60),
        icon: opts.icon || defaultIcon,
        title:
          opts.title ||
          (type === 'image'
            ? 'Photo Reference'
            : type === 'audio'
              ? 'Nouvel Audio'
              : type === 'video'
                ? 'Vidéo Note'
                : type === 'link'
                  ? 'Bookmark'
                  : type === 'todo'
                    ? 'Checklist'
                    : 'Nouvelle Note'),
        body: opts.body || '',
        mediaUrl: opts.mediaUrl || '',
        linkUrl: opts.linkUrl || '',
        todos: opts.todos || [],
        tags: opts.tags || ['#text'],
        badge: opts.badge || '',
        borderColor: opts.borderColor || '#e5e7eb',
      };

      setCards((prev) => [...prev, newCard]);
      setSelectedCardIds(new Set([newCard.id]));
      scheduleSave();
      return newCard;
    },
    [pushHistory, scheduleSave, screenToCanvas, snapValue],
  );

  const updateCard = useCallback(
    (cardId: string, patch: Partial<CardData>) => {
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c)));
      scheduleSave();
    },
    [scheduleSave],
  );

  const deleteCards = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      pushHistory();
      ids.forEach((id) => pendingRemovedIdsRef.current.add(id));
      const idSet = new Set(ids);
      setCards((prev) => prev.filter((c) => !idSet.has(c.id)));
      setConnections((prev) => prev.filter((cn) => !idSet.has(cn.from) && !idSet.has(cn.to)));
      setSelectedCardIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      scheduleSave();
    },
    [pushHistory, scheduleSave],
  );

  const duplicateCard = useCallback(
    (cardId: string) => {
      const src = stateRef.current.cards.find((c) => c.id === cardId);
      if (!src) return;
      pushHistory();
      const dup: CardData = {
        ...structuredClone(src),
        id: uid('c'),
        x: src.x + 30,
        y: src.y + 30,
        title: `${src.title} (Copie)`,
      };
      setCards((prev) => [...prev, dup]);
      setSelectedCardIds(new Set([dup.id]));
      scheduleSave();
      showToast({ body: 'Carte dupliquée' });
    },
    [pushHistory, scheduleSave, showToast],
  );

  const focusCard = useCallback((cardId: string) => {
    const card = stateRef.current.cards.find((c) => c.id === cardId);
    const el = viewportRef.current;
    if (!card || !el) return;
    setSelectedCardIds(new Set([cardId]));
    setViewport((vp) => ({
      ...vp,
      x: el.clientWidth / 2 - (card.x + 122) * vp.zoom,
      y: el.clientHeight / 2 - (card.y + 64) * vp.zoom,
    }));
  }, []);

  const tidyCardsInGrid = useCallback(() => {
    if (stateRef.current.cards.length === 0) {
      showToast({ body: 'Aucune carte à aligner' });
      return;
    }
    pushHistory();
    setCards((prev) => {
      const next = prev.map((c, idx) => ({
        ...c,
        x: 180 + (idx % 3) * 310,
        y: 120 + Math.floor(idx / 3) * 240,
      }));
      window.setTimeout(() => fitAllToScreen(next), 30);
      return next;
    });
    scheduleSave();
    showToast({ body: 'Cartes alignées en grille' });
  }, [fitAllToScreen, pushHistory, scheduleSave, showToast]);

  const handleUploadFile = useCallback(
    async (file: File, forceType?: 'image' | 'audio' | 'video', coords?: { x: number; y: number }) => {
      const validation = validateUploadFile(file, forceType);
      if (!validation.ok) {
        showToast({ body: validation.reason, type: 'error' });
        throw new Error(validation.reason);
      }

      const cardType = validation.kind;
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ');

      try {
        const res = await uploadMediaToServer(file);
        createCard({
          type: cardType,
          title: cleanTitle,
          mediaUrl: res.url,
          badge: cardType === 'video' ? 'Video' : cardType === 'audio' ? 'Audio' : 'Photo',
          tags: [cardType === 'video' ? '#video' : cardType === 'audio' ? '#audio' : '#image'],
          x: coords?.x,
          y: coords?.y,
        });
        showToast({ body: 'Média importé sur le tableau' });
      } catch (err) {
        showToast({ body: 'Échec du téléversement média', type: 'error' });
        throw err;
      }
    },
    [createCard, showToast],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if (isEditing) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedCardIds.size > 0) {
          e.preventDefault();
          deleteCards(Array.from(selectedCardIds));
        }
      } else if (e.key === 'Escape') {
        setConnecting(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteCards, handleRedo, handleUndo, selectedCardIds]);

  // Clipboard paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA' || active?.isContentEditable) {
        return;
      }
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        Array.from(files).forEach((f) => {
          handleUploadFile(f).catch(() => {});
        });
        return;
      }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text) return;
      const safeUrl = sanitizeHttpUrl(text);
      if (safeUrl) {
        if (/\.(jpeg|jpg|gif|png|webp)($|\?)/i.test(safeUrl)) {
          const safeImg = sanitizeMediaUrl(safeUrl);
          if (safeImg) {
            createCard({ type: 'image', title: 'Image collée', mediaUrl: safeImg, badge: 'Photo', tags: ['#image'] });
          }
        } else if (/(youtube\.com|youtu\.be|vimeo\.com|\.mp4$)/i.test(safeUrl)) {
          createCard({ type: 'video', title: 'Vidéo Note', mediaUrl: safeUrl, badge: 'Video', tags: ['#video'] });
        } else if (/\.(mp3|wav|ogg|m4a|aac)($|\?)/i.test(safeUrl)) {
          createCard({ type: 'audio', title: 'Piste Audio', mediaUrl: safeUrl, badge: 'Audio', tags: ['#audio'] });
        } else {
          createCard({ type: 'link', title: getDomain(safeUrl), linkUrl: safeUrl, badge: 'Link', tags: ['#link'] });
        }
      } else {
        createCard({ type: 'note', title: text.slice(0, 36), body: text, tags: ['#text'] });
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [createCard, handleUploadFile]);

  // Pointer handlers on canvas
  const handleViewportMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.target !== viewportRef.current && (e.target as HTMLElement).id !== 'mp-canvas-layer') {
      return;
    }
    if (connecting) {
      setConnecting(null);
      return;
    }
    if (e.button === 1 || e.altKey || e.shiftKey) {
      if (e.shiftKey && e.button === 0) {
        const rect = viewportRef.current!.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        marqueeRef.current = { active: true, startX: sx, startY: sy };
        setMarquee({ x: sx, y: sy, width: 0, height: 0 });
        return;
      }
    }
    setSelectedCardIds(new Set());
    panRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      initVx: viewport.x,
      initVy: viewport.y,
    };
    setIsPanning(true);
  };

  const finishConnecting = useCallback(
    (cardId: string) => {
      if (!connecting) return;
      if (connecting.fromId !== cardId) {
        const exists = stateRef.current.connections.some(
          (c) =>
            (c.from === connecting.fromId && c.to === cardId) ||
            (c.from === cardId && c.to === connecting.fromId),
        );
        if (!exists) {
          pushHistory();
          setConnections((prev) => [
            ...prev,
            { id: uid('cn'), from: connecting.fromId, to: cardId, label: '', style: 'dashed' },
          ]);
          scheduleSave();
          showToast({ body: 'Cartes reliées' });
        } else {
          showToast({ body: 'Ces cartes sont déjà reliées' });
        }
      }
      portDragRef.current = { startedAt: null, dragged: false };
      setConnecting(null);
    },
    [connecting, pushHistory, scheduleSave, showToast],
  );

  const handleCardMouseDown = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>, cardId: string) => {
      if (e.button !== 0) return;
      e.stopPropagation();

      if (connecting) {
        finishConnecting(cardId);
        return;
      }

      let nextSel: Set<string>;
      if (e.shiftKey) {
        nextSel = new Set(selectedCardIds);
        if (nextSel.has(cardId)) nextSel.delete(cardId);
        else nextSel.add(cardId);
      } else if (selectedCardIds.has(cardId)) {
        nextSel = new Set(selectedCardIds);
      } else {
        nextSel = new Set([cardId]);
      }
      setSelectedCardIds(nextSel);

      const pt = screenToCanvas(e.clientX, e.clientY);
      pushHistory();
      dragCardsRef.current = {
        active: true,
        items: Array.from(nextSel)
          .map((id) => stateRef.current.cards.find((c) => c.id === id))
          .filter((c): c is CardData => Boolean(c))
          .map((c) => ({ id: c.id, offsetX: c.x - pt.x, offsetY: c.y - pt.y })),
      };
    },
    [connecting, finishConnecting, pushHistory, screenToCanvas, selectedCardIds],
  );

  const handleCardMouseUp = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>, cardId: string) => {
      if (connecting && portDragRef.current.dragged) {
        e.stopPropagation();
        finishConnecting(cardId);
      }
    },
    [connecting, finishConnecting],
  );

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragCardsRef.current.active) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        const map = new Map(dragCardsRef.current.items.map((it) => [it.id, it]));
        setCards((prev) =>
          prev.map((c) => {
            const it = map.get(c.id);
            if (!it) return c;
            return {
              ...c,
              x: snapValue(pt.x + it.offsetX),
              y: snapValue(pt.y + it.offsetY),
            };
          }),
        );
      } else if (panRef.current.active) {
        const dx = e.clientX - panRef.current.startX;
        const dy = e.clientY - panRef.current.startY;
        setViewport((vp) => ({
          ...vp,
          x: panRef.current.initVx + dx,
          y: panRef.current.initVy + dy,
        }));
      } else if (marqueeRef.current.active && viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const sx = marqueeRef.current.startX;
        const sy = marqueeRef.current.startY;
        setMarquee({
          x: Math.min(sx, cx),
          y: Math.min(sy, cy),
          width: Math.abs(cx - sx),
          height: Math.abs(cy - sy),
        });
      } else if (connecting) {
        if (portDragRef.current.startedAt) {
          const dist = Math.hypot(
            e.clientX - portDragRef.current.startedAt.x,
            e.clientY - portDragRef.current.startedAt.y,
          );
          if (dist > 6) {
            portDragRef.current.dragged = true;
          }
        }
        const pt = screenToCanvas(e.clientX, e.clientY);
        setConnecting((prev) => (prev ? { ...prev, cursorCanvas: pt } : null));
      }
    };

    const onMouseUp = () => {
      if (dragCardsRef.current.active) {
        dragCardsRef.current = { active: false, items: [] };
        scheduleSave();
      }
      if (panRef.current.active) {
        panRef.current.active = false;
        setIsPanning(false);
        scheduleSave();
      }
      if (marqueeRef.current.active) {
        marqueeRef.current.active = false;
        setMarquee((m) => {
          if (m && m.width > 8 && m.height > 8) {
            const vp = stateRef.current.viewport;
            const sizes = stateRef.current.cardSizes;
            const cMinX = (m.x - vp.x) / vp.zoom;
            const cMinY = (m.y - vp.y) / vp.zoom;
            const cMaxX = (m.x + m.width - vp.x) / vp.zoom;
            const cMaxY = (m.y + m.height - vp.y) / vp.zoom;
            const hitIds = stateRef.current.cards
              .filter((c) => {
                const sz = getCardSize(c, sizes);
                return c.x + sz.width >= cMinX && c.x <= cMaxX && c.y + sz.height >= cMinY && c.y <= cMaxY;
              })
              .map((c) => c.id);
            setSelectedCardIds(new Set(hitIds));
          }
          return null;
        });
      }
      if (connecting && portDragRef.current.dragged) {
        portDragRef.current = { startedAt: null, dragged: false };
        setConnecting(null);
      } else if (portDragRef.current.startedAt) {
        portDragRef.current = { startedAt: null, dragged: false };
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [connecting, scheduleSave, screenToCanvas, snapValue]);

  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = (clientX ?? rect.left + rect.width / 2) - rect.left;
    const my = (clientY ?? rect.top + rect.height / 2) - rect.top;
    setViewport((vp) => {
      const nextZoom = Math.max(0.18, Math.min(2.5, vp.zoom * factor));
      if (nextZoom === vp.zoom) return vp;
      return {
        zoom: nextZoom,
        x: mx - (mx - vp.x) * (nextZoom / vp.zoom),
        y: my - (my - vp.y) * (nextZoom / vp.zoom),
      };
    });
  }, []);

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAt(factor, e.clientX, e.clientY);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const coords = screenToCanvas(e.clientX, e.clientY);
    if (e.dataTransfer.files.length > 0) {
      Array.from(e.dataTransfer.files).forEach((f) => {
        handleUploadFile(f, undefined, coords).catch(() => {});
      });
    }
  };

  // Command Palette items + SearchSource
  const commandItems = useMemo<CommandItem[]>(
    () => [
      {
        id: 'act-note',
        label: 'Créer une nouvelle Note',
        auxiliaryData: {
          group: 'Actions rapides',
          hint: 'Note',
          action: () => createCard({ type: 'note', title: 'Note' }),
        },
      },
      {
        id: 'act-todo',
        label: 'Créer une Checklist',
        auxiliaryData: {
          group: 'Actions rapides',
          hint: 'Todo',
          action: () =>
            createCard({
              type: 'todo',
              title: 'Checklist',
              todos: [
                { text: 'Première étape', done: false },
                { text: 'Deuxième étape', done: false },
              ],
            }),
        },
      },
      {
        id: 'act-tidy',
        label: 'Aligner toutes les cartes en grille',
        auxiliaryData: {
          group: 'Actions rapides',
          hint: 'Grille',
          action: tidyCardsInGrid,
        },
      },
      {
        id: 'act-fit',
        label: 'Ajuster la vue à toutes les cartes',
        auxiliaryData: {
          group: 'Actions rapides',
          hint: 'Zoom',
          action: () => fitAllToScreen(),
        },
      },
      {
        id: 'act-mode',
        label: colorMode === 'dark' ? 'Passer en mode Clair' : 'Passer en mode Sombre',
        auxiliaryData: {
          group: 'Apparence',
          hint: 'Thème',
          action: onToggleColorMode,
        },
      },
      ...boards.map((b) => ({
        id: `board-${b.id}`,
        label: `Tableau : ${b.title}`,
        auxiliaryData: {
          group: 'Tableaux',
          hint: `${b.cardCount} cartes`,
          action: () => handleSwitchBoard(b.id),
        },
      })),
      ...cards.map((c) => ({
        id: `card-${c.id}`,
        label: `${c.icon || '📝'} ${c.title || 'Sans titre'}`,
        auxiliaryData: {
          group: 'Cartes du tableau actif',
          hint: c.type,
          action: () => focusCard(c.id),
        },
      })),
    ],
    [
      boards,
      cards,
      colorMode,
      createCard,
      fitAllToScreen,
      focusCard,
      handleSwitchBoard,
      onToggleColorMode,
      tidyCardsInGrid,
    ],
  );

  const commandSource = useMemo(
    () =>
      createStaticSource(commandItems, {
        keywords: (item) => [item.auxiliaryData.group, item.auxiliaryData.hint || ''],
      }),
    [commandItems],
  );

  const currentFolder = folders.find((f) => f.id === boardMeta.folderId);

  const renderConnections = () => {
    return connections.map((conn) => {
      const fromCard = cards.find((c) => c.id === conn.from);
      const toCard = cards.find((c) => c.id === conn.to);
      if (!fromCard || !toCard) return null;

      const { p1Port, p2Port } = getBestPorts(fromCard, toCard, cardSizes);
      const p1 = getPortPoint(fromCard, p1Port, cardSizes);
      const p2 = getPortPoint(toCard, p2Port, cardSizes);

      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const isHoriz = p1Port === 'left' || p1Port === 'right';
      const d = isHoriz
        ? `M ${p1.x} ${p1.y} C ${p1.x + dx * 0.45} ${p1.y}, ${p2.x - dx * 0.45} ${p2.y}, ${p2.x} ${p2.y}`
        : `M ${p1.x} ${p1.y} C ${p1.x} ${p1.y + dy * 0.45}, ${p2.x} ${p2.y - dy * 0.45}, ${p2.x} ${p2.y}`;

      return (
        <g key={conn.id}>
          <path
            d={d}
            className="mp-conn-path"
            strokeDasharray={conn.style === 'solid' ? undefined : '6 5'}
            markerEnd="url(#mp-arrow)"
            onClick={(e) => {
              e.stopPropagation();
              setEditingConn(conn);
            }}
          />
          <circle cx={p1.x} cy={p1.y} r={4} fill="var(--color-accent)" />
        </g>
      );
    });
  };

  const renderConnectionLabels = () => {
    return connections.map((conn) => {
      if (!conn.label) return null;
      const fromCard = cards.find((c) => c.id === conn.from);
      const toCard = cards.find((c) => c.id === conn.to);
      if (!fromCard || !toCard) return null;
      const { p1Port, p2Port } = getBestPorts(fromCard, toCard, cardSizes);
      const p1 = getPortPoint(fromCard, p1Port, cardSizes);
      const p2 = getPortPoint(toCard, p2Port, cardSizes);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      return (
        <button
          key={`lbl-${conn.id}`}
          type="button"
          style={{ left: `${midX}px`, top: `${midY}px` }}
          onClick={(e) => {
            e.stopPropagation();
            setEditingConn(conn);
          }}
          className="absolute z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-primary shadow-sm transition-transform hover:scale-105"
        >
          <MessageSquare className="h-3 w-3 text-accent" />
          <span>{conn.label}</span>
        </button>
      );
    });
  };

  const renderTempConnection = () => {
    if (!connecting || !connecting.cursorCanvas) return null;
    const fromCard = cards.find((c) => c.id === connecting.fromId);
    if (!fromCard) return null;
    const p1 = getPortPoint(fromCard, connecting.fromPort, cardSizes);
    const p2 = connecting.cursorCanvas;
    const dx = (p2.x - p1.x) * 0.45;
    const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
    return <path d={d} className="mp-conn-temp" />;
  };

  const exportJson = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(
        JSON.stringify({ board: boardMeta, cards, connections, viewport }, null, 2),
      );
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `${(boardMeta.title || 'mind_palace').replace(/\s+/g, '_')}.json`;
    a.click();
  };

  return (
    <AppShell
      height="fill"
      variant="elevated"
      contentPadding={0}
      sideNav={
        <WorkspaceSidebar
          folders={folders}
          boards={boards}
          activeBoardId={activeBoardId}
          cards={cards}
          connectionsCount={connections.length}
          selectedCardIds={selectedCardIds}
          onSwitchBoard={handleSwitchBoard}
          onOpenNewBoard={(presetFolderId) =>
            setNewBoardModal({ open: true, presetFolderId })
          }
          onOpenNewFolder={() => setNewFolderOpen(true)}
          onRequestDeleteBoard={(b) => setDeleteBoardTarget(b)}
          onRequestDeleteFolder={(f) => setDeleteFolderTarget(f)}
          onFocusCard={focusCard}
        />
      }
      topNav={
        <TopNav
          label="Barre de navigation Mind Palace"
          startContent={
            <div className="flex items-center gap-2">
              <Breadcrumbs variant="supporting" label="Fil d'Ariane du tableau">
                <BreadcrumbItem startIcon={<Icon icon={FolderOpen} size="sm" />}>
                  {currentFolder?.name || 'Dossier'}
                </BreadcrumbItem>
                <BreadcrumbItem isCurrent>
                  <input
                    type="text"
                    value={boardMeta.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBoardMeta((bm) => ({ ...bm, title: val }));
                      setBoards((bs) =>
                        bs.map((b) => (b.id === activeBoardId ? { ...b, title: val } : b)),
                      );
                      scheduleSave();
                    }}
                    aria-label="Nom du tableau actif"
                    className="w-40 truncate rounded-xs bg-transparent px-1 py-0.5 text-sm font-semibold text-primary outline-none focus:bg-muted"
                  />
                </BreadcrumbItem>
              </Breadcrumbs>

              <div className="hidden items-center gap-0.5 sm:flex">
                <IconButton
                  label="Annuler (Ctrl+Z)"
                  tooltip="Annuler (Ctrl+Z)"
                  icon={<Icon icon={Undo2} size="sm" />}
                  variant="ghost"
                  size="sm"
                  isDisabled={undoStack.length === 0}
                  onClick={handleUndo}
                />
                <IconButton
                  label="Rétablir (Ctrl+Y)"
                  tooltip="Rétablir (Ctrl+Y)"
                  icon={<Icon icon={Redo2} size="sm" />}
                  variant="ghost"
                  size="sm"
                  isDisabled={redoStack.length === 0}
                  onClick={handleRedo}
                />
              </div>
            </div>
          }
          endContent={
            <div className="flex items-center gap-1">
              <Button
                label="Rechercher"
                variant="secondary"
                size="sm"
                icon={<Icon icon={Search} size="sm" />}
                endContent={<Badge variant="neutral" label="Ctrl+K" />}
                onClick={() => setCommandOpen(true)}
              />

              <DropdownMenu
                renderTrigger={(props) => (
                  <IconButton
                    {...props}
                    label="Changer de thème Astryx"
                    tooltip={`Thème : ${THEME_LABELS[themeId]}`}
                    icon={<Icon icon={Palette} size="sm" />}
                    variant="ghost"
                    size="sm"
                  />
                )}
                items={(Object.keys(THEMES) as AstryxThemeId[]).map((id) => ({
                  id,
                  label: `${THEME_LABELS[id]}${themeId === id ? ' ✓' : ''}`,
                  onClick: () => onChangeTheme(id),
                }))}
              />

              {themeId !== 'gothic' && (
                <IconButton
                  label="Basculer clair/sombre"
                  tooltip={colorMode === 'dark' ? 'Mode clair' : 'Mode sombre'}
                  icon={<Icon icon={colorMode === 'dark' ? Sun : Moon} size="sm" />}
                  variant="ghost"
                  size="sm"
                  onClick={onToggleColorMode}
                />
              )}

              <IconButton
                label="Exporter en JSON"
                tooltip="Exporter en JSON"
                icon={<Icon icon={Download} size="sm" />}
                variant="ghost"
                size="sm"
                onClick={exportJson}
              />

              <IconButton
                label="Paramètres & Token API"
                tooltip="Paramètres & API Agents"
                icon={<Icon icon={Settings} size="sm" />}
                variant="ghost"
                size="sm"
                onClick={() => setSettingsOpen(true)}
              />
            </div>
          }
        />
      }
    >
      {/* INFINITE CANVAS VIEWPORT */}
      <div
        ref={viewportRef}
        onMouseDown={handleViewportMouseDown}
        onWheel={handleWheel}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`mp-dot-grid relative h-full w-full overflow-hidden select-none ${
          isPanning ? 'cursor-grabbing' : connecting ? 'mp-connecting cursor-crosshair' : 'cursor-default'
        } ${isDragOver ? 'ring-2 ring-inset ring-accent/50' : ''}`}
      >
        {/* FLOATING CREATION DOCK */}
        <div
          className="absolute top-3 left-1/2 z-30 max-w-[calc(100%-24px)] -translate-x-1/2"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Card elevation="med" padding={1}>
            <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto">
              <div className="shrink-0">
                <Button
                  label="Note"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={StickyNote} size="sm" />}
                  onClick={() => createCard({ type: 'note', title: 'Note' })}
                />
              </div>
              <div className="shrink-0">
                <Button
                  label="Image"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={ImageIcon} size="sm" />}
                  onClick={() => setMediaModal({ open: true, tab: 'image' })}
                />
              </div>
              <div className="shrink-0">
                <Button
                  label="Audio"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={Music} size="sm" />}
                  onClick={() => setMediaModal({ open: true, tab: 'audio' })}
                />
              </div>
              <div className="shrink-0">
                <Button
                  label="Vidéo"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={Film} size="sm" />}
                  onClick={() => setMediaModal({ open: true, tab: 'video' })}
                />
              </div>
              <div className="shrink-0">
                <Button
                  label="Lien"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={Link2} size="sm" />}
                  onClick={() => setMediaModal({ open: true, tab: 'link' })}
                />
              </div>
              <div className="shrink-0">
                <Button
                  label="Todo"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={CheckSquare} size="sm" />}
                  onClick={() =>
                    createCard({
                      type: 'todo',
                      title: 'Checklist',
                      todos: [
                        { text: 'Première étape', done: false },
                        { text: 'Deuxième étape', done: false },
                      ],
                    })
                  }
                />
              </div>
              <div className="mx-1 h-4 w-px shrink-0 bg-border" />
              <div className="shrink-0">
                <IconButton
                  label="Aimant magnétique (20px)"
                  variant={snapToGrid ? 'primary' : 'ghost'}
                  size="sm"
                  icon={<Icon icon={Magnet} size="sm" />}
                  tooltip={snapToGrid ? 'Aimant actif (20px)' : 'Aimant désactivé'}
                  onClick={() => {
                    setSnapToGrid((s) => !s);
                    showToast({
                      body: !snapToGrid ? 'Alignement magnétique activé' : 'Placement libre',
                    });
                  }}
                />
              </div>
              <div className="shrink-0">
                <IconButton
                  label="Aligner en grille"
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={LayoutGrid} size="sm" />}
                  tooltip="Aligner toutes les cartes en grille"
                  onClick={tidyCardsInGrid}
                />
              </div>
            </div>
          </Card>
        </div>

        {/* CONNECTION HINT BANNER */}
        {connecting && (
          <div className="pointer-events-none absolute top-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-primary shadow-md">
            <span>Cliquez sur une autre carte pour la relier</span>
            <Kbd keys="Échap" />
          </div>
        )}

        {/* TRANSFORMED CANVAS LAYER */}
        <div
          id="mp-canvas-layer"
          style={{
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute top-0 left-0 h-full w-full will-change-transform"
        >
          <svg className="pointer-events-none absolute top-0 left-0 h-full w-full overflow-visible">
            <defs>
              <marker
                id="mp-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-accent)" />
              </marker>
            </defs>
            {renderConnections()}
            {renderTempConnection()}
          </svg>

          {renderConnectionLabels()}

          {cards.map((card) => (
            <CanvasCard
              key={card.id}
              card={card}
              isSelected={selectedCardIds.has(card.id)}
              isConnecting={connecting != null && connecting.fromId !== card.id}
              onMouseDownCard={handleCardMouseDown}
              onMouseUpCard={handleCardMouseUp}
              onStartConnect={(cardId, port, clientX, clientY) => {
                portDragRef.current = {
                  startedAt:
                    clientX !== undefined && clientY !== undefined
                      ? { x: clientX, y: clientY }
                      : null,
                  dragged: false,
                };
                setConnecting({ fromId: cardId, fromPort: port, cursorCanvas: null });
              }}
              onBeginEdit={pushHistory}
              onUpdateCard={updateCard}
              onCycleIcon={(cardId) => {
                const target = cards.find((c) => c.id === cardId);
                if (!target) return;
                pushHistory();
                const next =
                  ICON_CYCLE[(ICON_CYCLE.indexOf(target.icon || '📝') + 1) % ICON_CYCLE.length];
                updateCard(cardId, { icon: next });
              }}
              onDuplicate={duplicateCard}
              onCycleColor={(cardId) => {
                const target = cards.find((c) => c.id === cardId);
                if (!target) return;
                pushHistory();
                const next =
                  COLOR_CYCLE[
                    (COLOR_CYCLE.indexOf(target.borderColor || '#e5e7eb') + 1) %
                      COLOR_CYCLE.length
                  ];
                updateCard(cardId, { borderColor: next });
              }}
              onCreateConnectedNote={(cardId) => {
                const src = cards.find((c) => c.id === cardId);
                if (!src) return;
                const nc = createCard({ x: src.x + 290, y: src.y });
                setConnections((prev) => [
                  ...prev,
                  { id: uid('cn'), from: src.id, to: nc.id, style: 'dashed' },
                ]);
                scheduleSave();
              }}
              onDelete={(cardId) => deleteCards([cardId])}
              onOpenLightbox={(src, title) =>
                setLightboxMedia({ src, alt: title, caption: title, type: 'image' })
              }
              onToggleTodo={(cardId, idx, done) => {
                const target = cards.find((c) => c.id === cardId);
                if (!target?.todos) return;
                pushHistory();
                const nextTodos = target.todos.map((t, i) => (i === idx ? { ...t, done } : t));
                updateCard(cardId, { todos: nextTodos });
              }}
              onAddTodoItem={(cardId, text) => {
                const target = cards.find((c) => c.id === cardId);
                if (!target) return;
                pushHistory();
                updateCard(cardId, {
                  todos: [...(target.todos || []), { text, done: false }],
                });
              }}
              onRemoveTodoItem={(cardId, idx) => {
                const target = cards.find((c) => c.id === cardId);
                if (!target?.todos) return;
                pushHistory();
                updateCard(cardId, {
                  todos: target.todos.filter((_, i) => i !== idx),
                });
              }}
            />
          ))}
        </div>

        {/* MARQUEE LASSO */}
        {marquee && (
          <div
            style={{
              left: `${marquee.x}px`,
              top: `${marquee.y}px`,
              width: `${marquee.width}px`,
              height: `${marquee.height}px`,
            }}
            className="pointer-events-none absolute z-30 rounded-xs border border-accent bg-accent/10"
          />
        )}

        {/* MINIMAP */}
        <Minimap
          cards={cards}
          viewport={viewport}
          viewportSize={viewportSize}
          visible={showMinimap}
        />

        {/* FLOATING ZOOM CONTROLS */}
        <div
          className="absolute right-4 bottom-4 z-30"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Card elevation="med" padding={1}>
            <div className="flex flex-col items-center gap-0.5">
              <IconButton
                label="Zoom avant"
                tooltip="Zoom avant"
                icon={<Icon icon={ZoomIn} size="sm" />}
                variant="ghost"
                size="sm"
                onClick={() => zoomAt(1.2)}
              />
              <span className="py-0.5 font-mono text-[10px] font-medium text-secondary">
                {Math.round(viewport.zoom * 100)}%
              </span>
              <IconButton
                label="Zoom arrière"
                tooltip="Zoom arrière"
                icon={<Icon icon={ZoomOut} size="sm" />}
                variant="ghost"
                size="sm"
                onClick={() => zoomAt(0.83)}
              />
              <IconButton
                label="Ajuster la vue"
                tooltip="Tout afficher"
                icon={<Icon icon={Maximize2} size="sm" />}
                variant="ghost"
                size="sm"
                onClick={() => fitAllToScreen()}
              />
              <IconButton
                label="Afficher/Masquer la minimap"
                tooltip="Minimap"
                icon={<Icon icon={MapIcon} size="sm" />}
                variant={showMinimap ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setShowMinimap((m) => !m)}
              />
            </div>
          </Card>
        </div>
      </div>

      {/* COMMAND PALETTE (CTRL+K) */}
      <CommandPalette<CommandItem>
        isOpen={commandOpen}
        onOpenChange={setCommandOpen}
        searchSource={commandSource}
        label="Palette de commandes Mind Palace"
        emptySearchText="Aucun résultat trouvé"
        emptyBootstrapText="Tapez pour rechercher une carte, un tableau ou une action"
        onValueChange={(val) => {
          const match = commandItems.find((i) => i.id === val);
          if (match) {
            match.auxiliaryData.action();
            setCommandOpen(false);
          }
        }}
        renderItem={(item) => (
          <div className="flex w-full items-center justify-between gap-3">
            <span className="truncate text-sm">{item.label}</span>
            {item.auxiliaryData.hint && (
              <Badge variant="neutral" label={item.auxiliaryData.hint} />
            )}
          </div>
        )}
      />

      {/* MODALS & LIGHTBOX */}
      <MediaImportModal
        isOpen={mediaModal.open}
        initialTab={mediaModal.tab}
        onOpenChange={(open) => setMediaModal((m) => ({ ...m, open }))}
        onCreateCard={createCard}
        onUploadFile={(f, t) => handleUploadFile(f, t)}
      />

      <NewBoardModal
        isOpen={newBoardModal.open}
        folders={folders}
        presetFolderId={newBoardModal.presetFolderId}
        onOpenChange={(open) => setNewBoardModal((m) => ({ ...m, open }))}
        onCreate={async (title, folderId) => {
          const nb = await createBoardOnServer(title, folderId);
          await refreshBoardsList();
          await handleSwitchBoard(nb.id);
          showToast({ body: `Tableau "${title}" créé` });
        }}
      />

      <NewFolderModal
        isOpen={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        onCreate={async (name) => {
          await createFolderOnServer(name);
          await refreshBoardsList();
          showToast({ body: `Dossier "${name}" créé` });
        }}
      />

      <ConnectionEditModal
        connection={editingConn}
        onClose={() => setEditingConn(null)}
        onSave={(connId, label, style) => {
          pushHistory();
          setConnections((prev) =>
            prev.map((c) => (c.id === connId ? { ...c, label, style } : c)),
          );
          scheduleSave();
          showToast({ body: 'Connexion mise à jour' });
        }}
        onDelete={(connId) => {
          pushHistory();
          setConnections((prev) => prev.filter((c) => c.id !== connId));
          scheduleSave();
          showToast({ body: 'Lien supprimé' });
        }}
      />

      <SettingsModal
        isOpen={settingsOpen}
        boardTitle={boardMeta.title}
        apiToken={apiToken}
        onOpenChange={setSettingsOpen}
        onSaveTitle={(title) => {
          setBoardMeta((bm) => ({ ...bm, title }));
          setBoards((bs) =>
            bs.map((b) => (b.id === activeBoardId ? { ...b, title } : b)),
          );
          scheduleSave();
          showToast({ body: 'Paramètres enregistrés' });
        }}
      />

      <DeleteTargetAlert
        boardTarget={deleteBoardTarget}
        folderTarget={deleteFolderTarget}
        onClose={() => {
          setDeleteBoardTarget(null);
          setDeleteFolderTarget(null);
        }}
        onConfirmDeleteBoard={async (boardId) => {
          try {
            const res = await deleteBoardOnServer(boardId);
            await refreshBoardsList();
            if (res.activeBoardId) await handleSwitchBoard(res.activeBoardId);
            showToast({ body: 'Tableau supprimé' });
          } catch (err) {
            showToast({
              body: err instanceof Error ? err.message : 'Erreur lors de la suppression',
              type: 'error',
            });
            throw err;
          }
        }}
        onConfirmDeleteFolder={async (folderId) => {
          try {
            await deleteFolderOnServer(folderId);
            await refreshBoardsList();
            showToast({ body: 'Dossier supprimé' });
          } catch (err) {
            showToast({
              body: err instanceof Error ? err.message : 'Erreur lors de la suppression',
              type: 'error',
            });
            throw err;
          }
        }}
      />

      {lightboxMedia != null && (
        <Lightbox
          isOpen
          onOpenChange={(open) => {
            if (!open) setLightboxMedia(null);
          }}
          media={lightboxMedia}
          hasZoom
        />
      )}
    </AppShell>
  );
}

export default function App() {
  const [themeId, setThemeId] = useState<AstryxThemeId>('neutral');
  const [colorMode, setColorMode] = useState<'light' | 'dark'>('light');

  const resolvedMode: ThemeMode = themeId === 'gothic' ? 'dark' : colorMode;

  return (
    <Theme theme={THEMES[themeId]} mode={resolvedMode}>
      <LayerProvider toast={{ position: 'topEnd', maxVisible: 3 }}>
        <MindPalaceWorkspace
          themeId={themeId}
          colorMode={colorMode}
          onChangeTheme={setThemeId}
          onToggleColorMode={() =>
            setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))
          }
        />
      </LayerProvider>
    </Theme>
  );
}
