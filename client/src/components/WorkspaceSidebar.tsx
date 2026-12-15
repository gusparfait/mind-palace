import { useMemo, useState } from 'react';
import { SideNav, SideNavHeading } from '@astryxdesign/core/SideNav';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { TreeList, type TreeListItemData } from '@astryxdesign/core/TreeList';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Badge } from '@astryxdesign/core/Badge';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Text } from '@astryxdesign/core/Text';
import { Divider } from '@astryxdesign/core/Divider';
import {
  Folder,
  FolderPlus,
  FilePlus2,
  FileText,
  Trash2,
  Layers,
  ListTree,
  Brain,
} from 'lucide-react';
import type { BoardSummary, CardData, FolderData } from '../types';

interface WorkspaceSidebarProps {
  folders: FolderData[];
  boards: BoardSummary[];
  activeBoardId: string;
  cards: CardData[];
  connectionsCount: number;
  selectedCardIds: Set<string>;
  onSwitchBoard: (boardId: string) => void;
  onOpenNewBoard: (presetFolderId?: string) => void;
  onOpenNewFolder: () => void;
  onRequestDeleteBoard: (board: BoardSummary) => void;
  onRequestDeleteFolder: (folder: FolderData) => void;
  onFocusCard: (cardId: string) => void;
}

export function WorkspaceSidebar({
  folders,
  boards,
  activeBoardId,
  cards,
  connectionsCount,
  selectedCardIds,
  onSwitchBoard,
  onOpenNewBoard,
  onOpenNewFolder,
  onRequestDeleteBoard,
  onRequestDeleteFolder,
  onFocusCard,
}: WorkspaceSidebarProps) {
  const [activeTab, setActiveTab] = useState<'projects' | 'outliner'>('projects');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('all');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    cards.forEach((c) => (c.tags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((c) => {
      if (activeTag !== 'all' && !(c.tags || []).includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        (c.title || '').toLowerCase().includes(q) ||
        (c.body || '').toLowerCase().includes(q)
      );
    });
  }, [cards, activeTag, searchQuery]);

  const treeItems: TreeListItemData[] = useMemo(() => {
    const folderIds = new Set(folders.map((f) => f.id));
    const fallbackFolderId = folders.find((f) => f.id === 'f_general')?.id ?? folders[0]?.id;

    return folders.map((folder) => {
      const folderBoards = boards.filter((b) => {
        const effectiveFolderId =
          b.folderId && folderIds.has(b.folderId) ? b.folderId : fallbackFolderId;
        return effectiveFolderId === folder.id;
      });

      return {
        id: folder.id,
        label: folder.name,
        isExpanded: true,
        startContent: <Icon icon={Folder} size="sm" />,
        endContent: (
          <div
            className="flex items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <IconButton
              label={`Nouveau travail dans ${folder.name}`}
              icon={<Icon icon={FilePlus2} size="sm" />}
              variant="ghost"
              size="sm"
              tooltip="Nouveau travail ici"
              onClick={() => onOpenNewBoard(folder.id)}
            />
            {folder.id !== 'f_general' && (
              <IconButton
                label={`Supprimer le dossier ${folder.name}`}
                icon={<Icon icon={Trash2} size="sm" />}
                variant="ghost"
                size="sm"
                tooltip="Supprimer le dossier"
                onClick={() => onRequestDeleteFolder(folder)}
              />
            )}
          </div>
        ),
        children: folderBoards.map((board) => ({
          id: board.id,
          label: board.title,
          isSelected: board.id === activeBoardId,
          startContent: <Icon icon={FileText} size="sm" />,
          endContent: (
            <div
              className="flex items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <Badge
                variant={board.id === activeBoardId ? 'info' : 'neutral'}
                label={String(board.cardCount ?? 0)}
              />
              {boards.length > 1 && (
                <IconButton
                  label={`Supprimer ${board.title}`}
                  icon={<Icon icon={Trash2} size="sm" />}
                  variant="ghost"
                  size="sm"
                  onClick={() => onRequestDeleteBoard(board)}
                />
              )}
            </div>
          ),
          onClick: () => onSwitchBoard(board.id),
        })),
      };
    });
  }, [
    folders,
    boards,
    activeBoardId,
    onSwitchBoard,
    onOpenNewBoard,
    onRequestDeleteBoard,
    onRequestDeleteFolder,
  ]);

  return (
    <SideNav
      aria-label="Explorateur Mind Palace"
      collapsible={{ defaultIsCollapsed: false, hasButton: true }}
      resizable={{
        defaultWidth: 288,
        minWidth: 240,
        maxWidth: 400,
        autoSaveId: 'mp-astryx-sidenav',
      }}
      header={
        <SideNavHeading
          heading="Mind Palace"
          subheading="Studio Visuel"
          icon={<Icon icon={Brain} size="md" />}
        />
      }
      topContent={
        <div className="flex flex-col gap-2.5 px-1 pb-2">
          <SegmentedControl
            label="Mode de la barre latérale"
            value={activeTab}
            onChange={(val) =>
              setActiveTab(val === 'outliner' ? 'outliner' : 'projects')
            }
            size="sm"
          >
            <SegmentedControlItem
              value="projects"
              label="Dossiers"
              icon={<Icon icon={Layers} size="sm" />}
            />
            <SegmentedControlItem
              value="outliner"
              label="Outliner"
              icon={<Icon icon={ListTree} size="sm" />}
            />
          </SegmentedControl>

          {activeTab === 'projects' ? (
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                label="Travail"
                variant="primary"
                size="sm"
                icon={<Icon icon={FilePlus2} size="sm" />}
                onClick={() => onOpenNewBoard()}
              />
              <Button
                label="Dossier"
                variant="secondary"
                size="sm"
                icon={<Icon icon={FolderPlus} size="sm" />}
                onClick={onOpenNewFolder}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <TextInput
                type="search"
                label="Rechercher des cartes"
                isLabelHidden
                placeholder="Rechercher des cartes..."
                value={searchQuery}
                onChange={setSearchQuery}
                startIcon="search"
                hasClear
                size="sm"
              />
              <div className="flex flex-wrap gap-1">
                <Button
                  label="Tous"
                  size="sm"
                  variant={activeTag === 'all' ? 'primary' : 'ghost'}
                  onClick={() => setActiveTag('all')}
                />
                {allTags.map((tag) => (
                  <Button
                    key={tag}
                    label={tag}
                    size="sm"
                    variant={activeTag === tag ? 'primary' : 'ghost'}
                    onClick={() => setActiveTag(tag)}
                  />
                ))}
              </div>
            </div>
          )}
          <Divider />
        </div>
      }
      footer={
        <div className="flex items-center justify-between px-2 py-1.5">
          <Text type="supporting" color="secondary">
            {cards.length} carte{cards.length > 1 ? 's' : ''} · {connectionsCount}{' '}
            lien{connectionsCount > 1 ? 's' : ''}
          </Text>
          <Badge variant="neutral" label="Astryx UI" />
        </div>
      }
    >
      {activeTab === 'projects' ? (
        treeItems.length > 0 ? (
          <TreeList
            items={treeItems}
            density="compact"
            variant="lineGuides"
          />
        ) : (
          <EmptyState
            title="Aucun dossier"
            description="Créez un dossier pour organiser vos tableaux."
          />
        )
      ) : filteredCards.length > 0 ? (
        <div className="flex flex-col gap-1 px-1">
          {filteredCards.map((card) => {
            const isSel = selectedCardIds.has(card.id);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onFocusCard(card.id)}
                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isSel
                    ? 'bg-accent/15 font-semibold text-primary'
                    : 'text-secondary hover:bg-muted hover:text-primary'
                }`}
              >
                <span className="shrink-0 text-sm leading-none">
                  {card.icon || '📝'}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {card.title || 'Sans titre'}
                </span>
                {card.badge && (
                  <Badge variant="neutral" label={card.badge} />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="Aucune carte"
          description="Aucune carte ne correspond à ce filtre."
        />
      )}
    </SideNav>
  );
}
