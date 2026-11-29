'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  QrCode,
  Camera,
  CameraOff,
  Keyboard,
  Sparkles,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { parseQrProductInput, type ParsedQrProductData } from '@/utils/qrProductParser';
import { useTranslation } from '@/hooks/useTranslation';

export interface ProductQrScannerProps {
  onParsedProduct: (
    data: ParsedQrProductData,
    format: 'JSON' | 'PIPE' | 'BARCODE',
    rawText: string
  ) => void;
}

interface Html5QrcodeInstance {
  start: (
    cameraConfig: { facingMode: string },
    config: { fps: number; qrbox: { width: number; height: number } },
    onSuccess: (decodedText: string) => void,
    onError: () => void
  ) => Promise<null>;
  stop: () => Promise<void>;
  clear: () => void;
}

export function ProductQrScanner({ onParsedProduct }: ProductQrScannerProps) {
  const { locale } = useTranslation();
  const scannerRegionId = `cobi-qr-reader-${useId().replace(/:/g, '')}`;

  const [scannerInput, setScannerInput] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [lastScannedSummary, setLastScannedSummary] = useState<string | null>(null);

  const html5QrRef = useRef<Html5QrcodeInstance | null>(null);
  const onParsedRef = useRef(onParsedProduct);

  useEffect(() => {
    onParsedRef.current = onParsedProduct;
  }, [onParsedProduct]);

  const stopCameraSafely = async () => {
    const instance = html5QrRef.current;
    html5QrRef.current = null;
    if (!instance) return;
    try {
      await instance.stop();
    } catch {
      // ignore if already stopped
    }
    try {
      instance.clear();
    } catch {
      // ignore cleanup error
    }
  };

  const processScannedText = (rawText: string) => {
    const result = parseQrProductInput(rawText);
    if (!result.ok) {
      const msg =
        result.errorCode === 'EMPTY'
          ? locale === 'en'
            ? 'Please enter or scan a QR/Barcode value.'
            : 'Vui lòng quét hoặc nhập chuỗi QR/Barcode.'
          : result.errorCode === 'INVALID_JSON'
          ? locale === 'en'
            ? 'Invalid QR JSON format.'
            : 'Chuỗi QR JSON không đúng định dạng.'
          : result.errorCode === 'INVALID_STORAGE'
          ? locale === 'en'
            ? 'Invalid storageType in QR (must be FRESH, FROZEN, or AMBIENT).'
            : 'Điều kiện bảo quản trong mã QR phải là FRESH, FROZEN hoặc AMBIENT.'
          : locale === 'en'
          ? 'Unrecognized QR / Barcode format.'
          : 'Định dạng chuỗi QR / Barcode không hợp lệ.';

      toast.error(msg);
      return false;
    }

    onParsedRef.current(result.data, result.format, rawText);
    setLastScannedSummary(
      result.data.sku || result.data.name || rawText.trim().slice(0, 32)
    );
    setScannerInput('');
    return true;
  };

  useEffect(() => {
    if (!isCameraOpen) {
      void stopCameraSafely();
      return;
    }

    let cancelled = false;
    const startScanner = async () => {
      setIsStartingCamera(true);
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;

        const scanner = new Html5Qrcode(scannerRegionId) as unknown as Html5QrcodeInstance;
        html5QrRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            if (cancelled) return;
            const ok = processScannedText(decodedText);
            if (ok) {
              setIsCameraOpen(false);
            }
          },
          () => {
            // ignore continuous frame read misses
          }
        );
      } catch {
        if (!cancelled) {
          toast.error(
            locale === 'en'
              ? 'Unable to access camera. Please allow camera permission or use a USB scanner.'
              : 'Không thể mở camera. Vui lòng cấp quyền camera hoặc dùng máy quét USB.'
          );
          setIsCameraOpen(false);
        }
      } finally {
        if (!cancelled) {
          setIsStartingCamera(false);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void stopCameraSafely();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCameraOpen, scannerRegionId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      processScannedText(scannerInput);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-orange-200/80 bg-gradient-to-r from-[#FFF8F2] via-white to-[#FAF6F0] p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#F37021] text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-[#231812] flex items-center gap-1.5">
              <span>
                {locale === 'en'
                  ? 'Quick Fill via QR / Barcode'
                  : 'Quét QR / Barcode Điền Nhanh Sản Phẩm'}
              </span>
              {lastScannedSummary && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  {lastScannedSummary}
                </span>
              )}
            </p>
            <p className="text-[11px] text-stone-500">
              {locale === 'en'
                ? 'Supports Cobi JSON QR, pipe string (SKU|Name|Price|...), or SKU Barcode.'
                : 'Hỗ trợ JSON tem Cobi, chuỗi gạch dọc (SKU|Tên|Giá|...) hoặc mã Barcode/SKU.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsCameraOpen((prev) => !prev)}
          className={`h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer ${
            isCameraOpen
              ? 'bg-red-100 text-red-700 hover:bg-red-200'
              : 'bg-[#231812] text-white hover:bg-[#3A281E]'
          }`}
        >
          {isCameraOpen ? (
            <>
              <CameraOff className="w-3.5 h-3.5" />
              <span>{locale === 'en' ? 'Close Camera' : 'Tắt Camera'}</span>
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5 text-[#F37021]" />
              <span>{locale === 'en' ? 'Scan with Camera' : 'Quét bằng Camera'}</span>
            </>
          )}
        </button>
      </div>

      {/* Mode 1: USB/Bluetooth Handheld Scanner Input */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Keyboard className="w-3.5 h-3.5 text-[#F37021] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={scannerInput}
            onChange={(e) => setScannerInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              locale === 'en'
                ? 'Ready for USB/Bluetooth QR scanner (or paste & press Enter)...'
                : 'Sẵn sàng quét bằng máy QR / Barcode (hoặc dán chuỗi rồi nhấn Enter)...'
            }
            className="h-9 w-full pl-8 pr-3 rounded-xl border border-orange-200 bg-white text-xs font-mono text-[#231812] placeholder:font-sans placeholder:text-stone-400 focus:outline-none focus:border-[#F37021] focus:ring-2 focus:ring-[#F37021]/20"
          />
        </div>
        <button
          type="button"
          onClick={() => processScannedText(scannerInput)}
          className="h-9 px-3 rounded-xl bg-orange-100 hover:bg-orange-200 text-[#C8530E] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{locale === 'en' ? 'Apply' : 'Điền'}</span>
        </button>
      </div>

      {/* Mode 2: Live Camera View */}
      {isCameraOpen && (
        <div className="rounded-xl border border-stone-200 bg-black/95 p-3 text-center space-y-2">
          {isStartingCamera && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-white/80">
              <Loader2 className="w-4 h-4 animate-spin text-[#F37021]" />
              <span>
                {locale === 'en' ? 'Starting camera...' : 'Đang khởi động camera quét QR...'}
              </span>
            </div>
          )}
          <div
            id={scannerRegionId}
            className="mx-auto max-w-xs overflow-hidden rounded-lg"
          />
        </div>
      )}
    </div>
  );
}
