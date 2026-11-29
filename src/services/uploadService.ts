import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';

export interface UploadMediaResponse {
  url: string;
  publicId?: string;
  resourceType?: 'image' | 'video' | string;
  format?: string;
  bytes?: number;
  filename?: string;
  mimetype?: string;
  size?: number;
}

export const MAX_MEDIA_FILE_BYTES = 50 * 1024 * 1024; // 50MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export function validateMediaFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): { ok: true; kind: 'image' | 'video' } | { ok: false; code: 'INVALID_TYPE' | 'FILE_TOO_LARGE' } {
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  const isImage =
    (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime) ||
    /\.(jpe?g|png|webp)$/.test(lowerName);
  const isVideo =
    (ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mime) ||
    /\.(mp4|webm|mov)$/.test(lowerName);

  if (!isImage && !isVideo) {
    return { ok: false, code: 'INVALID_TYPE' };
  }

  if (file.size > MAX_MEDIA_FILE_BYTES) {
    return { ok: false, code: 'FILE_TOO_LARGE' };
  }

  return { ok: true, kind: isVideo ? 'video' : 'image' };
}

export function isVideoMediaUrl(url: string): boolean {
  const clean = url.split('?')[0].toLowerCase();
  return /\.(mp4|webm|mov)$/.test(clean) || clean.includes('/video/upload/');
}

export const uploadService = {
  uploadMedia: async (file: File): Promise<UploadMediaResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post<
      UploadMediaResponse | { data?: UploadMediaResponse }
    >(API_ENDPOINTS.UPLOADS.MEDIA, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    const resolved =
      data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : (data as Partial<UploadMediaResponse> & { path?: string });

    const r = resolved as Partial<UploadMediaResponse> & { path?: string };
    return {
      url: r.url || r.path || '',
      publicId: r.publicId,
      resourceType: r.resourceType,
      format: r.format,
      bytes: r.bytes ?? r.size,
      filename: r.filename,
      mimetype: r.mimetype,
      size: r.size ?? r.bytes,
    };
  },
};

export const uploadsApi = uploadService;
