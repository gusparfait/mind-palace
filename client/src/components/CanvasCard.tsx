import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ContextMenu, type ContextMenuOption } from '@astryxdesign/core/ContextMenu';
import { DropdownMenu, type DropdownMenuOption } from '@astryxdesign/core/DropdownMenu';
import { Badge } from '@astryxdesign/core/Badge';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { Link } from '@astryxdesign/core/Link';
import {
  MoreHorizontal,
  ExternalLink,
  Music2,
  ImageOff,
  Plus,
  Play,
  Film,
  X,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { CardData, PortSide } from '../types';
import {
  getDomain,
  getEmbedVideoUrl,
  getTagStyle,
  getYoutubeId,
  sanitizeHttpUrl,
  sanitizeMediaUrl,
} from '../utils';

interface CanvasCardProps {
  card: CardData;
  isSelected: boolean;
  isConnecting: boolean;
  onMouseDownCard: (e: MouseEvent<HTMLDivElement>, cardId: string) => void;
  onMouseUpCard: (e: MouseEvent<HTMLDivElement>, cardId: string) => void;
  onStartConnect: (cardId: string, port: PortSide, clientX?: number, clientY?: number) => void;
  onBeginEdit: () => void;
  onUpdateCard: (cardId: string, patch: Partial<CardData>) => void;
  onCycleIcon: (cardId: string) => void;
  onDuplicate: (cardId: string) => void;
  onCycleColor: (cardId: string) => void;
  onCreateConnectedNote: (cardId: string) => void;
  onDelete: (cardId: string) => void;
  onOpenLightbox: (src: string, title: string) => void;
  onToggleTodo: (cardId: string, todoIdx: number, done: boolean) => void;
  onAddTodoItem: (cardId: string, text: string) => void;
  onRemoveTodoItem: (cardId: string, todoIdx: number) => void;
}

export function CanvasCard({
  card,
  isSelected,
  isConnecting,
  onMouseDownCard,
  onMouseUpCard,
  onStartConnect,
  onBeginEdit,
  onUpdateCard,
  onCycleIcon,
  onDuplicate,
  onCycleColor,
  onCreateConnectedNote,
  onDelete,
  onOpenLightbox,
  onToggleTodo,
  onAddTodoItem,
  onRemoveTodoItem,
}: CanvasCardProps) {
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasSnapshotRef = useRef(false);

  const safeMediaUrl = useMemo(
    () => sanitizeMediaUrl(card.mediaUrl),
    [card.mediaUrl],
  );
  const safeLinkUrl = useMemo(
    () => sanitizeHttpUrl(card.linkUrl),
    [card.linkUrl],
  );
  const embedUrl = useMemo(
    () => (card.type === 'video' && safeMediaUrl ? getEmbedVideoUrl(safeMediaUrl) : null),
    [card.type, safeMediaUrl],
  );
  const ytId = useMemo(
    () => (card.type === 'video' && safeMediaUrl ? getYoutubeId(safeMediaUrl) : null),
    [card.type, safeMediaUrl],
  );

  // Keep textarea height fitted to body content without cursor jumps
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.max(24, ta.scrollHeight)}px`;
  }, [card.body]);

  useEffect(() => {
    setAudioFailed(false);
  }, [card.mediaUrl]);

  const menuOptions = useMemo<ContextMenuOption[]>(
    () => [
      {
        id: 'connect',
        label: 'Relier à une autre carte',
        onClick: () => onStartConnect(card.id, 'right'),
      },
      {
        id: 'new-note',
        label: 'Connecter une nouvelle note',
        onClick: () => onCreateConnectedNote(card.id),
      },
      {
        id: 'duplicate',
        label: 'Dupliquer',
        onClick: () => onDuplicate(card.id),
      },
      { type: 'divider' },
      {
        id: 'color',
        label: "Changer la couleur d'accent",
        onClick: () => onCycleColor(card.id),
      },
      { type: 'divider' },
      {
        id: 'delete',
        label: 'Supprimer la carte',
        onClick: () => onDelete(card.id),
      },
    ],
    [
      card.id,
      onStartConnect,
      onCreateConnectedNote,
      onDuplicate,
      onCycleColor,
      onDelete,
    ],
  );

  const widthClass = card.type === 'image' ? 'w-[276px]' : 'w-[244px]';
  const accentColor =
    card.borderColor && card.borderColor !== '#e5e7eb'
      ? card.borderColor
      : undefined;

  const handleFieldFocus = () => {
    if (!hasSnapshotRef.current) {
      hasSnapshotRef.current = true;
      onBeginEdit();
    }
  };

  const handleFieldBlur = () => {
    hasSnapshotRef.current = false;
  };

  return (
    <div
      data-card-id={card.id}
      style={{
        left: `${Number.isFinite(card.x) ? card.x : 0}px`,
        top: `${Number.isFinite(card.y) ? card.y : 0}px`,
        borderColor: !isSelected && accentColor ? accentColor : undefined,
      }}
      onMouseDown={(e) => onMouseDownCard(e, card.id)}
      onMouseUp={(e) => {
        if (isConnecting) {
          onMouseUpCard(e, card.id);
        }
      }}
      className={`mp-canvas-card group absolute select-none rounded-lg border bg-surface transition-[box-shadow,border-color] duration-150 ${widthClass} ${
        isSelected
          ? 'z-20 border-accent shadow-lg ring-2 ring-accent/30'
          : 'z-10 border-border shadow-sm hover:border-strong hover:shadow-md'
      } ${isConnecting ? 'hover:ring-2 hover:ring-accent/50' : ''}`}
    >
      <ContextMenu items={menuOptions} label={`Options pour ${card.title}`}>
        <div className="overflow-hidden rounded-lg">
          {accentColor && (
            <div
              className="h-1 w-full"
              style={{ backgroundColor: accentColor }}
            />
          )}

          {/* IMAGE MEDIA */}
          {card.type === 'image' && card.mediaUrl && (
            safeMediaUrl ? (
              <button
                type="button"
                className="relative block max-h-[205px] w-full cursor-zoom-in overflow-hidden bg-muted text-left"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLightbox(safeMediaUrl, card.title || 'Image');
                }}
                title="Agrandir dans Lightbox"
              >
                <img
                  src={safeMediaUrl}
                  alt={card.title || 'Image'}
                  loading="lazy"
                  className="block max-h-[205px] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.style.display = 'none';
                    const fallback = target.nextElementSibling as HTMLElement | null;
                    if (fallback) fallback.style.display = 'flex';
                  }}
                />
                <div className="hidden h-28 w-full flex-col items-center justify-center gap-1 text-xs text-secondary">
                  <ImageOff className="h-5 w-5 opacity-60" />
                  <span>Image introuvable</span>
                </div>
              </button>
            ) : (
              <div className="flex h-20 w-full items-center justify-center gap-1.5 bg-muted text-xs text-error">
                <ShieldAlert className="h-4 w-4" />
                <span>URL média bloquée</span>
              </div>
            )
          )}

          {/* AUDIO MEDIA */}
          {card.type === 'audio' && card.mediaUrl && (
            <div
              className="flex flex-col gap-2 border-b border-border bg-muted/60 px-3 py-2.5"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Music2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="truncate text-xs font-semibold text-primary">
                    {card.title || 'Piste Audio'}
                  </span>
                </div>
                <Badge variant="pink" label="Audio" />
              </div>
              {safeMediaUrl ? (
                audioFailed ? (
                  <div className="rounded-sm bg-muted px-2 py-1.5 text-[11px] text-secondary">
                    Source audio indisponible hors ligne
                  </div>
                ) : (
                  <audio
                    className="h-8 w-full"
                    src={safeMediaUrl}
                    controls
                    preload="none"
                    onError={() => setAudioFailed(true)}
                  />
                )
              ) : (
                <div className="flex items-center gap-1 text-[11px] text-error">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>URL audio non autorisée</span>
                </div>
              )}
            </div>
          )}

          {/* VIDEO MEDIA */}
          {card.type === 'video' && card.mediaUrl && (
            <div
              className="relative w-full overflow-hidden border-b border-border bg-neutral-900"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {!safeMediaUrl ? (
                <div className="flex h-20 w-full items-center justify-center gap-1.5 bg-muted text-xs text-error">
                  <ShieldAlert className="h-4 w-4" />
                  <span>URL vidéo bloquée</span>
                </div>
              ) : embedUrl ? (
                isVideoPlaying ? (
                  <div className="relative h-[150px] w-full">
                    <iframe
                      src={`${embedUrl}?autoplay=1`}
                      title={card.title || 'Vidéo'}
                      className="block h-full w-full border-0"
                      allowFullScreen
                      sandbox="allow-scripts allow-same-origin allow-presentation"
                      allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                    />
                    <button
                      type="button"
                      aria-label="Fermer le lecteur vidéo"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsVideoPlaying(false);
                      }}
                      className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsVideoPlaying(true);
                    }}
                    className="relative flex h-[150px] w-full cursor-pointer items-center justify-center overflow-hidden bg-neutral-900 text-white"
                    title="Lire la vidéo"
                  >
                    {ytId ? (
                      <img
                        src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                        alt={card.title || 'Aperçu vidéo'}
                        loading="lazy"
                        className="h-full w-full object-cover opacity-85 transition-opacity group-hover:opacity-100"
                      />
                    ) : (
                      <Film className="h-8 w-8 opacity-60" />
                    )}
                    <div className="absolute flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white shadow-lg ring-1 ring-white/25 transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </div>
                  </button>
                )
              ) : (
                <video
                  src={safeMediaUrl}
                  controls
                  preload="metadata"
                  className="block h-[150px] w-full object-cover"
                />
              )}
            </div>
          )}

          {/* LINK BANNER */}
          {card.type === 'link' && card.linkUrl && (
            <div
              className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2 text-xs text-secondary"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {safeLinkUrl ? (
                <>
                  <span className="truncate font-medium">
                    {getDomain(safeLinkUrl)}
                  </span>
                  <Link href={safeLinkUrl} target="_blank" rel="noopener noreferrer">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      Ouvrir <ExternalLink className="h-3 w-3" />
                    </span>
                  </Link>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-error">
                  <ShieldAlert className="h-3.5 w-3.5" /> Lien invalide ou bloqué
                </span>
              )}
            </div>
          )}

          {/* CARD BODY */}
          <div className="flex flex-col gap-2 px-3.5 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  title="Changer l'icône"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCycleIcon(card.id);
                  }}
                  className="shrink-0 rounded-sm px-1 py-0.5 text-base leading-none hover:bg-muted"
                >
                  {card.icon || '📝'}
                </button>
                <input
                  type="text"
                  value={card.title || ''}
                  placeholder="Titre de la carte"
                  onMouseDown={(e) => e.stopPropagation()}
                  onFocus={handleFieldFocus}
                  onBlur={handleFieldBlur}
                  onChange={(e) =>
                    onUpdateCard(card.id, { title: e.target.value })
                  }
                  className="min-w-0 flex-1 rounded-xs bg-transparent px-1 py-0.5 text-[13px] font-semibold text-primary outline-none focus:bg-muted"
                />
              </div>
              {card.badge && <Badge variant="neutral" label={card.badge} />}
            </div>

            {(card.body || card.type === 'note') && (
              <textarea
                ref={textareaRef}
                rows={1}
                value={card.body || ''}
                placeholder="Ajouter une note..."
                onMouseDown={(e) => e.stopPropagation()}
                onFocus={handleFieldFocus}
                onBlur={handleFieldBlur}
                onChange={(e) =>
                  onUpdateCard(card.id, { body: e.target.value })
                }
                className="w-full resize-none overflow-hidden rounded-xs bg-transparent px-1 py-0.5 text-xs leading-relaxed text-secondary outline-none placeholder:text-secondary/60 focus:bg-muted"
              />
            )}

            {/* CHECKLIST */}
            {card.type === 'todo' && (
              <div
                className="flex flex-col gap-1 pt-0.5"
                onMouseDown={(e) => e.stopPropagation()}
              >
                {(card.todos || []).map((item, idx) => (
                  <div
                    key={`${card.id}-todo-${idx}`}
                    className="group/todo flex items-center justify-between gap-1"
                  >
                    <div
                      className={`min-w-0 flex-1 ${
                        item.done ? 'opacity-60 line-through' : ''
                      }`}
                    >
                      <CheckboxInput
                        size="sm"
                        label={item.text}
                        value={item.done}
                        onChange={(checked) =>
                          onToggleTodo(card.id, idx, checked)
                        }
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Supprimer ${item.text}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTodoItem(card.id, idx);
                      }}
                      className="rounded-xs p-0.5 text-secondary opacity-0 transition-opacity hover:text-error group-hover/todo:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddTodoItem(card.id, `Étape ${(card.todos?.length || 0) + 1}`);
                  }}
                  className="mt-1 inline-flex items-center gap-1 self-start rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-secondary hover:bg-muted hover:text-primary"
                >
                  <Plus className="h-3 w-3" /> Ajouter une tâche
                </button>
              </div>
            )}

            {/* TAGS & MENU FOOTER */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-1">
                {(card.tags || []).map((tag) => {
                  const st = getTagStyle(tag);
                  return (
                    <span
                      key={tag}
                      style={{ backgroundColor: st.bg, color: st.color }}
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>

              <div
                className="opacity-0 transition-opacity group-hover:opacity-100"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <DropdownMenu
                  items={menuOptions as DropdownMenuOption[]}
                  placement="below"
                  alignment="end"
                  renderTrigger={(triggerProps) => (
                    <IconButton
                      {...triggerProps}
                      label="Options de la carte"
                      icon={<Icon icon={MoreHorizontal} size="sm" />}
                      variant="ghost"
                      size="sm"
                    />
                  )}
                />
              </div>
            </div>
          </div>
        </div>
      </ContextMenu>

      {/* 4 CARDINAL CONNECTION PORTS */}
      <button
        type="button"
        aria-label="Relier depuis le haut"
        title="Glisser ou cliquer pour relier"
        onMouseDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onStartConnect(card.id, 'top', e.clientX, e.clientY);
        }}
        className="mp-card-port -top-1.5 left-1/2 -translate-x-1/2 hover:scale-125"
      />
      <button
        type="button"
        aria-label="Relier depuis la droite"
        title="Glisser ou cliquer pour relier"
        onMouseDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onStartConnect(card.id, 'right', e.clientX, e.clientY);
        }}
        className="mp-card-port top-1/2 -right-1.5 -translate-y-1/2 hover:scale-125"
      />
      <button
        type="button"
        aria-label="Relier depuis le bas"
        title="Glisser ou cliquer pour relier"
        onMouseDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onStartConnect(card.id, 'bottom', e.clientX, e.clientY);
        }}
        className="mp-card-port -bottom-1.5 left-1/2 -translate-x-1/2 hover:scale-125"
      />
      <button
        type="button"
        aria-label="Relier depuis la gauche"
        title="Glisser ou cliquer pour relier"
        onMouseDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onStartConnect(card.id, 'left', e.clientX, e.clientY);
        }}
        className="mp-card-port top-1/2 -left-1.5 -translate-y-1/2 hover:scale-125"
      />
    </div>
  );
}
