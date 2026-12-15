import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { FileInput } from '@astryxdesign/core/FileInput';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { Banner } from '@astryxdesign/core/Banner';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Copy, Check } from 'lucide-react';
import type {
  BoardSummary,
  CardData,
  ConnectionData,
  FolderData,
} from '../types';
import {
  getDomain,
  sanitizeHttpUrl,
  sanitizeMediaUrl,
  validateUploadFile,
} from '../utils';

export type MediaTabType = 'image' | 'audio' | 'video' | 'link';

interface MediaModalProps {
  isOpen: boolean;
  initialTab: MediaTabType;
  onOpenChange: (open: boolean) => void;
  onCreateCard: (opts: Partial<CardData>) => void;
  onUploadFile: (file: File, type: 'image' | 'audio' | 'video') => Promise<void>;
}

export function MediaImportModal({
  isOpen,
  initialTab,
  onOpenChange,
  onCreateCard,
  onUploadFile,
}: MediaModalProps) {
  const [tab, setTab] = useState<MediaTabType>(initialTab);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setFile(null);
      setUrl('');
      setTitle('');
      setBody('');
      setUrlError(null);
      setFileError(null);
      setSubmitError(null);
    }
  }, [isOpen, initialTab]);

  const handleFileChange = (next: File | File[] | null) => {
    const chosen = Array.isArray(next) ? next[0] ?? null : next;
    setFileError(null);
    setSubmitError(null);
    if (!chosen) {
      setFile(null);
      return;
    }
    const validation = validateUploadFile(
      chosen,
      tab === 'link' ? undefined : tab,
    );
    if (!validation.ok) {
      setFile(null);
      setFileError(validation.reason);
      return;
    }
    setFile(chosen);
  };

  const handleSubmit = async () => {
    setUrlError(null);
    setSubmitError(null);

    if (tab !== 'link' && file) {
      setIsSubmitting(true);
      try {
        await onUploadFile(file, tab);
        onOpenChange(false);
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Erreur lors du téléversement.',
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const rawUrl = url.trim();
    if (!rawUrl) return;

    if (tab === 'link') {
      const safeLink = sanitizeHttpUrl(rawUrl);
      if (!safeLink) {
        setUrlError('Veuillez entrer une URL valide commençant par http:// ou https://.');
        return;
      }
      onCreateCard({
        type: 'link',
        title: title.trim() || getDomain(safeLink),
        linkUrl: safeLink,
        body: body.trim(),
        badge: 'Link',
        tags: ['#link'],
      });
      onOpenChange(false);
      return;
    }

    const safeMedia = sanitizeMediaUrl(rawUrl);
    if (!safeMedia) {
      setUrlError('URL média non valide ou schéma non autorisé (http/https uniquement).');
      return;
    }

    if (tab === 'image') {
      onCreateCard({
        type: 'image',
        title: title.trim() || 'Photo Reference',
        mediaUrl: safeMedia,
        badge: 'Photo',
        tags: ['#image'],
      });
    } else if (tab === 'audio') {
      onCreateCard({
        type: 'audio',
        title: title.trim() || 'Piste Audio',
        mediaUrl: safeMedia,
        body: body.trim(),
        badge: 'Audio',
        tags: ['#audio'],
      });
    } else {
      onCreateCard({
        type: 'video',
        title: title.trim() || 'Vidéo Note',
        mediaUrl: safeMedia,
        badge: 'Video',
        tags: ['#video'],
      });
    }
    onOpenChange(false);
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={480}
      purpose="form"
      padding={4}
    >
      <div className="flex flex-col gap-4">
        <DialogHeader
          title="Importer un média ou lien"
          subtitle="Glissez un fichier local ou collez une URL directe."
          onOpenChange={onOpenChange}
        />

        {submitError && <Banner status="error" title={submitError} />}

        <TabList
          value={tab}
          onChange={(v) => {
            setTab(v as MediaTabType);
            setFile(null);
            setFileError(null);
            setUrlError(null);
            setSubmitError(null);
          }}
          layout="fill"
          size="sm"
          hasDivider
        >
          <Tab value="image" label="Image" />
          <Tab value="audio" label="Audio" />
          <Tab value="video" label="Vidéo" />
          <Tab value="link" label="Lien Web" />
        </TabList>

        {tab !== 'link' && (
          <FileInput
            label={`Fichier ${tab}`}
            mode="dropzone"
            accept={
              tab === 'image'
                ? 'image/png,image/jpeg,image/webp,image/gif'
                : tab === 'audio'
                  ? 'audio/*'
                  : 'video/mp4,video/webm,video/quicktime'
            }
            value={file}
            onChange={handleFileChange}
            status={fileError ? { type: 'error', message: fileError } : undefined}
            placeholder={
              tab === 'image'
                ? 'Choisir ou déposer une image (PNG, JPG, WebP, GIF)'
                : tab === 'audio'
                  ? 'Choisir un audio (MP3, WAV, OGG, M4A)'
                  : 'Choisir une vidéo (MP4, WebM)'
            }
          />
        )}

        <TextInput
          type="url"
          label={tab === 'link' ? 'Adresse Web (URL)' : 'Ou saisir une URL'}
          placeholder={
            tab === 'video'
              ? 'https://www.youtube.com/watch?v=...'
              : 'https://...'
          }
          value={url}
          onChange={(val) => {
            setUrl(val);
            if (urlError) setUrlError(null);
          }}
          status={urlError ? { type: 'error', message: urlError } : undefined}
          onEnter={handleSubmit}
        />

        <TextInput
          label="Titre / Légende"
          isOptional
          placeholder="Nom de la carte..."
          value={title}
          onChange={setTitle}
          onEnter={handleSubmit}
        />

        {(tab === 'audio' || tab === 'link') && (
          <TextInput
            label="Description / Notes"
            isOptional
            placeholder="Contexte ou notes..."
            value={body}
            onChange={setBody}
            onEnter={handleSubmit}
          />
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button
            label="Annuler"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          />
          <Button
            label="Ajouter au tableau"
            variant="primary"
            isLoading={isSubmitting}
            isDisabled={(!file && !url.trim()) || isSubmitting}
            onClick={handleSubmit}
          />
        </div>
      </div>
    </Dialog>
  );
}

interface NewBoardModalProps {
  isOpen: boolean;
  folders: FolderData[];
  presetFolderId?: string;
  onOpenChange: (open: boolean) => void;
  onCreate: (title: string, folderId: string) => Promise<void>;
}

export function NewBoardModal({
  isOpen,
  folders,
  presetFolderId,
  onOpenChange,
  onCreate,
}: NewBoardModalProps) {
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setError(null);
      setFolderId(presetFolderId || folders[0]?.id || 'f_general');
    }
  }, [isOpen, presetFolderId, folders]);

  const submit = async () => {
    if (!title.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      await onCreate(title.trim(), folderId || folders[0]?.id || 'f_general');
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de créer le tableau.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={420}
      purpose="form"
      padding={4}
    >
      <div className="flex flex-col gap-4">
        <DialogHeader
          title="Nouveau travail"
          subtitle="Créez un tableau visuel vierge dans un dossier."
          onOpenChange={onOpenChange}
        />
        {error && <Banner status="error" title={error} />}
        <TextInput
          label="Nom du projet / tableau"
          placeholder="Ex: Plan Présentation 2, Script TikTok..."
          value={title}
          onChange={setTitle}
          onEnter={submit}
          hasAutoFocus
          isRequired
        />
        <Selector
          label="Dossier"
          value={folderId}
          onChange={(v) => v && setFolderId(v)}
          options={folders.map((f) => ({ value: f.id, label: f.name }))}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button
            label="Annuler"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          />
          <Button
            label="Créer le travail"
            variant="primary"
            isLoading={loading}
            isDisabled={!title.trim() || loading}
            onClick={submit}
          />
        </div>
      </div>
    </Dialog>
  );
}

interface NewFolderModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (name: string) => Promise<void>;
}

export function NewFolderModal({
  isOpen,
  onOpenChange,
  onCreate,
}: NewFolderModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError(null);
    }
  }, [isOpen]);

  const submit = async () => {
    if (!name.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      await onCreate(name.trim());
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de créer le dossier.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={400}
      purpose="form"
      padding={4}
    >
      <div className="flex flex-col gap-4">
        <DialogHeader
          title="Nouveau dossier"
          subtitle="Regroupez plusieurs tableaux par thème ou client."
          onOpenChange={onOpenChange}
        />
        {error && <Banner status="error" title={error} />}
        <TextInput
          label="Nom du dossier"
          placeholder="Ex: Veille Créative, Clients..."
          value={name}
          onChange={setName}
          onEnter={submit}
          hasAutoFocus
          isRequired
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button
            label="Annuler"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          />
          <Button
            label="Créer le dossier"
            variant="primary"
            isLoading={loading}
            isDisabled={!name.trim() || loading}
            onClick={submit}
          />
        </div>
      </div>
    </Dialog>
  );
}

interface ConnectionEditModalProps {
  connection: ConnectionData | null;
  onClose: () => void;
  onSave: (connId: string, label: string, style: 'dashed' | 'solid') => void;
  onDelete: (connId: string) => void;
}

export function ConnectionEditModal({
  connection,
  onClose,
  onSave,
  onDelete,
}: ConnectionEditModalProps) {
  const [label, setLabel] = useState('');
  const [style, setStyle] = useState<'dashed' | 'solid'>('dashed');

  useEffect(() => {
    if (connection) {
      setLabel(connection.label || '');
      setStyle(connection.style === 'solid' ? 'solid' : 'dashed');
    }
  }, [connection]);

  return (
    <Dialog
      isOpen={connection != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      width={400}
      purpose="form"
      padding={4}
    >
      {connection && (
        <div className="flex flex-col gap-4">
          <DialogHeader
            title="Modifier la connexion"
            subtitle="Personnalisez l'étiquette et le tracé du lien."
            onOpenChange={(open) => {
              if (!open) onClose();
            }}
          />
          <TextInput
            label="Étiquette du lien"
            isOptional
            placeholder="Ex: Dépendance, Roadmap, Suite..."
            value={label}
            onChange={setLabel}
            onEnter={() => {
              onSave(connection.id, label.trim(), style);
              onClose();
            }}
            hasAutoFocus
          />
          <div className="flex flex-col gap-1.5">
            <Text type="label">Style du tracé</Text>
            <SegmentedControl
              label="Style de ligne"
              value={style}
              onChange={(v) => setStyle(v === 'solid' ? 'solid' : 'dashed')}
              size="sm"
            >
              <SegmentedControlItem value="dashed" label="Pointillés" />
              <SegmentedControlItem value="solid" label="Ligne continue" />
            </SegmentedControl>
          </div>
          <div className="flex items-center justify-between pt-2">
            <Button
              label="Supprimer le lien"
              variant="destructive"
              onClick={() => {
                onDelete(connection.id);
                onClose();
              }}
            />
            <div className="flex gap-2">
              <Button label="Annuler" variant="ghost" onClick={onClose} />
              <Button
                label="Appliquer"
                variant="primary"
                onClick={() => {
                  onSave(connection.id, label.trim(), style);
                  onClose();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

interface SettingsModalProps {
  isOpen: boolean;
  boardTitle: string;
  apiToken: string;
  onOpenChange: (open: boolean) => void;
  onSaveTitle: (title: string) => void;
}

export function SettingsModal({
  isOpen,
  boardTitle,
  apiToken,
  onOpenChange,
  onSaveTitle,
}: SettingsModalProps) {
  const [title, setTitle] = useState(boardTitle);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle(boardTitle);
      setCopied(false);
    }
  }, [isOpen, boardTitle]);

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={440}
      purpose="form"
      padding={4}
    >
      <div className="flex flex-col gap-4">
        <DialogHeader
          title="Paramètres & API Agents"
          subtitle="Configuration du tableau actif et accès Bearer REST."
          onOpenChange={onOpenChange}
        />
        <TextInput
          label="Titre du travail actuel"
          value={title}
          onChange={setTitle}
          onEnter={() => {
            onSaveTitle(title.trim() || boardTitle);
            onOpenChange(false);
          }}
        />
        <div className="flex flex-col gap-1.5">
          <Text type="label">Token API REST (/canvas/*)</Text>
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2 font-mono text-xs text-primary">
            <span className="truncate">{apiToken || 'mp-token'}</span>
            <IconButton
              label="Copier le token"
              icon={<Icon icon={copied ? Check : Copy} size="sm" />}
              variant="ghost"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(apiToken).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                });
              }}
            />
          </div>
          <Text type="supporting" color="secondary">
            Utilisez <code>Authorization: Bearer {'<token>'}</code> pour piloter ce
            tableau via des agents autonomes.
          </Text>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button
            label="Fermer"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          />
          <Button
            label="Enregistrer"
            variant="primary"
            onClick={() => {
              onSaveTitle(title.trim() || boardTitle);
              onOpenChange(false);
            }}
          />
        </div>
      </div>
    </Dialog>
  );
}

interface DeleteTargetAlertProps {
  boardTarget: BoardSummary | null;
  folderTarget: FolderData | null;
  onClose: () => void;
  onConfirmDeleteBoard: (boardId: string) => Promise<void>;
  onConfirmDeleteFolder: (folderId: string) => Promise<void>;
}

export function DeleteTargetAlert({
  boardTarget,
  folderTarget,
  onClose,
  onConfirmDeleteBoard,
  onConfirmDeleteFolder,
}: DeleteTargetAlertProps) {
  const [loading, setLoading] = useState(false);

  const isOpen = boardTarget != null || folderTarget != null;
  const title = boardTarget
    ? `Supprimer "${boardTarget.title}" ?`
    : folderTarget
      ? `Supprimer le dossier "${folderTarget.name}" ?`
      : '';
  const description = boardTarget
    ? 'Toutes les cartes et connexions de ce tableau seront définitivement supprimées.'
    : 'Les tableaux contenus dans ce dossier seront déplacés dans Général.';

  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={description}
      actionLabel="Supprimer"
      cancelLabel="Annuler"
      actionVariant="destructive"
      isActionLoading={loading}
      onAction={async () => {
        setLoading(true);
        try {
          if (boardTarget) await onConfirmDeleteBoard(boardTarget.id);
          else if (folderTarget) await onConfirmDeleteFolder(folderTarget.id);
          onClose();
        } catch {
          // Error toast is handled by the caller
        } finally {
          setLoading(false);
        }
      }}
    />
  );
}
