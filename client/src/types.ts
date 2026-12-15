export type CardType = 'note' | 'image' | 'audio' | 'video' | 'link' | 'todo';

export interface TodoItem {
  text: string;
  done: boolean;
}

export interface CardData {
  id: string;
  type: CardType;
  x: number;
  y: number;
  icon?: string;
  title: string;
  body?: string;
  mediaUrl?: string;
  linkUrl?: string;
  todos?: TodoItem[];
  tags?: string[];
  badge?: string;
  borderColor?: string;
}

export interface ConnectionData {
  id: string;
  from: string;
  to: string;
  label?: string;
  style?: 'dashed' | 'solid';
}

export interface ViewportData {
  x: number;
  y: number;
  zoom: number;
}

export interface FolderData {
  id: string;
  name: string;
}

export interface BoardSummary {
  id: string;
  folderId: string;
  title: string;
  updatedAt?: string;
  cardCount: number;
}

export interface BoardMeta {
  id: string;
  title: string;
  folderId: string;
  updatedAt?: string;
}

export interface ServerStateResponse {
  board: BoardMeta;
  cards: CardData[];
  connections: ConnectionData[];
  viewport: ViewportData;
  activeBoardId: string;
  folders: FolderData[];
  apiToken: string;
}

export interface BoardsListResponse {
  activeBoardId: string;
  folders: FolderData[];
  boards: BoardSummary[];
}

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export type AstryxThemeId = 'neutral' | 'stone' | 'matcha' | 'gothic';
