export function uid(prefix = ''): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return prefix + hex;
}

export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * Only permit http(s) URLs for external bookmarks and web links.
 * Rejects javascript:, data:, vbscript:, file:, etc.
 */
export function sanitizeHttpUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Permit http(s), relative /uploads/ paths (without traversal),
 * and safe raster/media data URIs (explicitly excluding SVG & HTML).
 */
export function sanitizeMediaUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }

  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|audio\/(mpeg|mp3|wav|ogg|mp4|aac|webm)|video\/(mp4|webm|ogg));base64,[a-zA-Z0-9+/=]+$/i.test(
      trimmed,
    )
  ) {
    return trimmed;
  }

  return sanitizeHttpUrl(trimmed);
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const ALLOWED_AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac)$/i;
const ALLOWED_VIDEO_EXT = /\.(mp4|webm|mov)$/i;

export function validateUploadFile(
  file: File,
  forceType?: 'image' | 'audio' | 'video',
):
  | { ok: true; kind: 'image' | 'audio' | 'video' }
  | { ok: false; reason: string } {
  if (file.size <= 0) {
    return { ok: false, reason: 'Le fichier sélectionné est vide.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      reason: 'Fichier trop volumineux (limite de 25 Mo dépassée).',
    };
  }

  // Block SVG & HTML explicitly to prevent Stored XSS on static upload hosting
  if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml' || /\.html?$/i.test(file.name)) {
    return {
      ok: false,
      reason: 'Les fichiers SVG/HTML ne sont pas autorisés pour des raisons de sécurité.',
    };
  }

  const isVid =
    file.type.startsWith('video/') || ALLOWED_VIDEO_EXT.test(file.name);
  const isAud =
    file.type.startsWith('audio/') || ALLOWED_AUDIO_EXT.test(file.name);
  const isImg =
    (file.type.startsWith('image/') && file.type !== 'image/svg+xml') ||
    ALLOWED_IMAGE_EXT.test(file.name);

  if (forceType === 'video' && isVid) return { ok: true, kind: 'video' };
  if (forceType === 'audio' && isAud) return { ok: true, kind: 'audio' };
  if (forceType === 'image' && isImg) return { ok: true, kind: 'image' };

  if (!forceType) {
    if (isVid) return { ok: true, kind: 'video' };
    if (isAud) return { ok: true, kind: 'audio' };
    if (isImg) return { ok: true, kind: 'image' };
  }

  return {
    ok: false,
    reason: `Format non pris en charge (${file.name}). Formats acceptés : PNG, JPG, WebP, GIF, MP3, WAV, OGG, M4A, MP4, WebM.`,
  };
}

export function getYoutubeId(url: string): string | null {
  const safe = sanitizeHttpUrl(url);
  if (!safe) return null;
  const ytMatch = safe.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  return ytMatch ? ytMatch[1] : null;
}

export function getEmbedVideoUrl(url: string): string | null {
  const safe = sanitizeHttpUrl(url);
  if (!safe) return null;
  const ytId = getYoutubeId(safe);
  if (ytId) {
    return `https://www.youtube.com/embed/${ytId}`;
  }
  const vimeoMatch = safe.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }
  return null;
}

const TAG_PALETTE: Array<{ bg: string; color: string }> = [
  { bg: 'rgba(99, 102, 241, 0.14)', color: '#6366f1' },
  { bg: 'rgba(16, 185, 129, 0.14)', color: '#059669' },
  { bg: 'rgba(245, 158, 11, 0.14)', color: '#d97706' },
  { bg: 'rgba(236, 72, 153, 0.14)', color: '#db2777' },
  { bg: 'rgba(59, 130, 246, 0.14)', color: '#2563eb' },
  { bg: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed' },
];

export function getTagStyle(tag: string): { bg: string; color: string } {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
  }
  return TAG_PALETTE[hash % TAG_PALETTE.length];
}

export const CARD_ACCENTS = [
  { label: 'Neutre', value: '' },
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Émeraude', value: '#10b981' },
  { label: 'Ambre', value: '#f59e0b' },
  { label: 'Bleu', value: '#3b82f6' },
  { label: 'Rose', value: '#ec4899' },
  { label: 'Violet', value: '#8b5cf6' },
];
