import type {
  BoardsListResponse,
  CardData,
  ConnectionData,
  FolderData,
  ServerStateResponse,
  ViewportData,
} from './types';

export async function fetchConfig(): Promise<{
  token: string;
  board: { id: string; title: string; folderId: string };
}> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error('Impossible de charger la configuration');
  return res.json();
}

export async function fetchBoardsList(): Promise<BoardsListResponse> {
  const res = await fetch('/api/boards');
  if (!res.ok) throw new Error('Impossible de charger les dossiers');
  return res.json();
}

export async function fetchActiveState(): Promise<ServerStateResponse> {
  const res = await fetch('/api/state');
  if (!res.ok) throw new Error('Impossible de charger le tableau actif');
  return res.json();
}

export async function saveActiveState(
  payload: {
    board: { title: string; folderId: string };
    cards: CardData[];
    connections: ConnectionData[];
    viewport: ViewportData;
    removeIds?: string[];
    force?: boolean;
  },
  options?: { keepalive?: boolean },
): Promise<void> {
  const res = await fetch('/api/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: options?.keepalive,
  });
  if (!res.ok) throw new Error('Échec de la sauvegarde sur le serveur');
}

export async function switchBoardOnServer(boardId: string): Promise<{
  ok: boolean;
  activeBoardId: string;
  board: {
    id: string;
    title: string;
    folderId: string;
    cards: CardData[];
    connections: ConnectionData[];
    viewport: ViewportData;
  };
}> {
  const res = await fetch('/api/boards/switch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ boardId }),
  });
  if (!res.ok) throw new Error('Impossible de changer de tableau');
  return res.json();
}

export async function createBoardOnServer(title: string, folderId: string) {
  const res = await fetch('/api/boards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, folderId }),
  });
  if (!res.ok) throw new Error('Erreur lors de la création du tableau');
  return res.json();
}

export async function updateBoardMetaOnServer(
  boardId: string,
  data: { title?: string; folderId?: string },
) {
  const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Erreur lors de la mise à jour du tableau');
  return res.json();
}

export async function deleteBoardOnServer(boardId: string): Promise<{ ok: boolean; activeBoardId: string }> {
  const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Impossible de supprimer ce tableau');
  }
  return res.json();
}

export async function createFolderOnServer(name: string): Promise<FolderData> {
  const res = await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error('Erreur lors de la création du dossier');
  return res.json();
}

export async function deleteFolderOnServer(folderId: string): Promise<void> {
  const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Erreur lors de la suppression du dossier');
}

export async function uploadMediaToServer(
  file: File,
): Promise<{ ok: boolean; url: string; filename: string }> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture fichier échouée'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, data: base64 }),
  });
  if (!res.ok) throw new Error('Téléversement échoué');
  return res.json();
}
