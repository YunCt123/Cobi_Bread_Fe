'use client';

import React, { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  UploadCloud,
  Loader2,
  Trash2,
  Link2,
  Plus,
  Image as ImageIcon,
  Film,
} from 'lucide-react';
import {
  uploadsApi,
  validateMediaFile,
  isVideoMediaUrl,
} from '@/services/uploadService';
import { useTranslation } from '@/hooks/useTranslation';
import { getApiErrorMessage } from '@/utils/error';

export interface MediaUploaderProps {
  value: string[];
  onChange: (urls: string[]) => void;
  maxItems?: number;
}

export function MediaUploader({ value, onChange, maxItems = 10 }: MediaUploaderProps) {
  const { locale } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [manualUrl, setManualUrl] = useState('');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    if (value.length + files.length > maxItems) {
      toast.error(
        locale === 'en'
          ? `You can attach up to ${maxItems} media items.`
          : `Chỉ có thể đính kèm tối đa ${maxItems} tệp hình ảnh/video.`
      );
      return;
    }

    const validFiles: File[] = [];
    for (const f of files) {
      const check = validateMediaFile(f);
      if (!check.ok) {
        if (check.code === 'INVALID_TYPE') {
          toast.error(
            locale === 'en'
              ? `Unsupported file "${f.name}". Allowed: jpg, png, webp, mp4, webm, mov.`
              : `Định dạng tệp "${f.name}" không hỗ trợ. Chỉ nhận jpg, png, webp, mp4, webm, mov.`
          );
        } else {
          toast.error(
            locale === 'en'
              ? `File "${f.name}" exceeds the 50MB limit.`
              : `Tệp "${f.name}" vượt quá giới hạn tối đa 50MB.`
          );
        }
        continue;
      }
      validFiles.push(f);
    }

    if (validFiles.length === 0) return;

    setIsUploading(true);
    const uploadedUrls: string[] = [];
    try {
      for (const file of validFiles) {
        const res = await uploadsApi.uploadMedia(file);
        if (res.url) {
          uploadedUrls.push(res.url);
        }
      }

      if (uploadedUrls.length > 0) {
        const nextList = [...value];
        for (const u of uploadedUrls) {
          if (!nextList.includes(u)) {
            nextList.push(u);
          }
        }
        onChange(nextList);
        toast.success(
          locale === 'en'
            ? `Uploaded ${uploadedUrls.length} media file(s) successfully!`
            : `Đã tải lên ${uploadedUrls.length} tệp media thành công!`
        );
      }
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to upload media file' : 'Không thể tải tệp media lên máy chủ'
        )
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleAddManualUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    if (value.includes(trimmed)) {
      toast.info(
        locale === 'en' ? 'This media URL is already added.' : 'URL này đã có trong danh sách.'
      );
      return;
    }
    if (value.length >= maxItems) {
      toast.error(
        locale === 'en'
          ? `Maximum ${maxItems} media items reached.`
          : `Đã đạt giới hạn ${maxItems} tệp media.`
      );
      return;
    }
    onChange([...value, trimmed]);
    setManualUrl('');
    toast.success(
      locale === 'en' ? 'Added media URL!' : 'Đã thêm đường dẫn ảnh/video!'
    );
  };

  const handleRemoveItem = (idx: number) => {
    const next = value.filter((_, i) => i !== idx);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={`relative rounded-2xl border-2 border-dashed p-4 text-center transition-all cursor-pointer ${
          isDragging
            ? 'border-[#F37021] bg-orange-50/70'
            : 'border-stone-300 bg-[#FAF8F5] hover:border-[#F37021]/60 hover:bg-orange-50/30'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-1.5">
          <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#F37021] flex items-center justify-center">
            {isUploading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <UploadCloud className="w-5 h-5" />
            )}
          </div>
          <p className="text-xs font-bold text-[#231812]">
            {isUploading
              ? locale === 'en'
                ? 'Uploading media to Cobi Cloud...'
                : 'Đang tải ảnh / video lên hệ thống...'
              : locale === 'en'
              ? 'Drag & drop or click to upload Photos / Videos'
              : 'Kéo thả hoặc bấm để tải Ảnh / Video lên'}
          </p>
          <p className="text-[11px] text-stone-500">
            {locale === 'en'
              ? 'Supports JPG, PNG, WEBP, MP4, WEBM, MOV • Max 50MB/file'
              : 'Hỗ trợ JPG, PNG, WEBP, MP4, WEBM, MOV • Tối đa 50MB/tệp'}
          </p>
        </div>
      </div>

      {/* Media Previews Grid */}
      {value.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {value.map((url, idx) => {
            const isVideo = isVideoMediaUrl(url);
            return (
              <div
                key={`${url}-${idx}`}
                className="group relative rounded-xl border border-stone-200 bg-white overflow-hidden aspect-square shadow-2xs"
              >
                {isVideo ? (
                  <video
                    src={url}
                    controls
                    className="w-full h-full object-cover bg-black"
                  />
                ) : (
                  <img
                    src={url}
                    alt={`Product media ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                )}

                <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-bold flex items-center gap-1">
                  {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                  <span>{idx === 0 ? (locale === 'en' ? 'Cover' : 'Ảnh chính') : `#${idx + 1}`}</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveItem(idx);
                  }}
                  aria-label="Remove media"
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center shadow-xs transition-opacity sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Optional Manual URL Paste Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleAddManualUrl();
              }
            }}
            placeholder={
              locale === 'en'
                ? 'Or paste image/video URL (/cobi/... or https://...)'
                : 'Hoặc dán URL ảnh/video thủ công (/cobi/... hoặc https://...)'
            }
            className="h-9 w-full pl-8 pr-3 rounded-xl border border-stone-300 text-xs font-mono bg-white focus:outline-none focus:border-[#F37021]"
          />
        </div>
        <button
          type="button"
          onClick={handleAddManualUrl}
          className="h-9 px-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-[#231812] inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#F37021]" />
          <span>{locale === 'en' ? 'Add URL' : 'Thêm URL'}</span>
        </button>
      </div>
    </div>
  );
}
