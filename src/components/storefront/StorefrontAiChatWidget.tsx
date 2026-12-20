'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toast } from 'sonner';
import {
  Ban,
  Eye,
  Loader2,
  MessageCircle,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { aiService, AI_MAX_MESSAGE_LENGTH } from '@/services/aiService';
import { useBranchStore } from '@/stores/branch.store';
import { useCartStore } from '@/stores/cart.store';
import { useMounted } from '@/hooks/useMounted';
import { canAddProductToCart } from '@/utils/stock';
import { formatCurrencyVND } from '@/utils/format';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import type { AiChatMessage, AiSuggestedProduct } from '@/types/ai';
import type { Product } from '@/types';

const STORAGE_MESSAGES = 'cobi_ai_chat_messages';
const STORAGE_SESSION = 'cobi_ai_chat_session';
const STORAGE_OPEN = 'cobi_ai_chat_open';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = sessionStorage.getItem(STORAGE_SESSION);
  if (!id) {
    id = `web_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(STORAGE_SESSION, id);
  }
  return id;
}

function newId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function ChatProductCard({ product }: { product: AiSuggestedProduct }) {
  const { t, locale } = useTranslation();
  const { selectedBranch, openLocationModal } = useBranchStore();
  const { items, addItem } = useCartStore();

  const name = locale === 'en' && product.nameEn ? product.nameEn : product.name;
  const branchStock = selectedBranch
    ? product.availableBranches.find((b) => b.branchId === selectedBranch.id)?.availableQty ?? 0
    : null;
  const qtyInCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;
  const outAtBranch = branchStock !== null && branchStock <= 0;
  const noStockAnywhere = !product.inStock && product.availableBranches.length === 0;

  const handleAdd = () => {
    if (!selectedBranch) {
      toast.info(t.aiChat.selectBranchToAdd);
      openLocationModal();
      return;
    }
    const guard = canAddProductToCart(qtyInCart, 1, branchStock ?? 0);
    if (!guard.allowed) {
      toast.warning(
        guard.reason === 'OUT_OF_STOCK'
          ? t.aiChat.noStockAtBranch
          : `${t.stockControl.onlyRemainingPrefix} ${guard.maxAllowed} ${t.stockControl.atBranchConnector} ${getLocalizedBranchName(selectedBranch, locale)}`
      );
      return;
    }
    // Minimal Product snapshot; BE recomputes the final price at order time.
    addItem(
      {
        id: product.id,
        sku: product.sku ?? '',
        name: product.name,
        nameEn: product.nameEn ?? null,
        slug: product.slug,
        categoryId: '',
        category: { id: '', name: product.categoryName ?? '', slug: '' },
        price: product.price,
        netWeightG: 0,
        storageType: product.storageType ?? 'FRESH',
        shelfLifeChilledDays: 0,
        isB2b: false,
        ingredients: '',
        images: product.image ? [product.image] : [],
        isActive: true,
      } as Product,
      1
    );
  };

  return (
    <div className="flex gap-3 p-2.5 rounded-2xl bg-white border border-stone-200/80 shadow-2xs">
      <img
        src={product.image || BRAND_ASSETS.heroImage}
        alt={name}
        loading="lazy"
        className="w-16 h-16 rounded-xl object-cover bg-stone-100 shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-bold text-[#231812] line-clamp-2 leading-snug">{name}</p>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-black text-[#F37021] tabular-nums">
            {formatCurrencyVND(product.price, locale)}
          </span>
          {noStockAnywhere || outAtBranch ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
              <Ban className="w-2.5 h-2.5" aria-hidden="true" />
              {t.aiChat.outOfStock}
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold tabular-nums">
              {t.aiChat.inStock} {branchStock ?? product.availableQty}
            </span>
          )}
        </div>
        {product.availableBranches.length > 0 && !selectedBranch && (
          <p className="text-[10px] text-stone-500 truncate">
            {t.aiChat.availableAt}: {product.availableBranches.map((b) => b.branchName).join(', ')}
          </p>
        )}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={handleAdd}
            disabled={noStockAnywhere || outAtBranch}
            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-[#231812] hover:bg-[#F37021] disabled:bg-stone-200 disabled:text-stone-500 text-white text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-3 h-3" aria-hidden="true" />
            {t.aiChat.addToCart}
          </button>
          <Link
            href={product.productPath}
            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-stone-200 hover:border-[#F37021] hover:text-[#F37021] text-[11px] font-bold text-stone-700 transition-colors"
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            {t.aiChat.viewProduct}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function StorefrontAiChatWidget() {
  const mounted = useMounted();
  const pathname = usePathname();
  const { t, locale } = useTranslation();
  const selectedBranch = useBranchStore((s) => s.selectedBranch);
  const cartOpen = useCartStore((s) => s.isOpen);

  const [open, setOpen] = useState<boolean>(() => readJson<boolean>(STORAGE_OPEN, false));
  const [messages, setMessages] = useState<AiChatMessage[]>(() =>
    readJson<AiChatMessage[]>(STORAGE_MESSAGES, [])
  );
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_MESSAGES, JSON.stringify(messages.slice(-30)));
    } catch {
      /* ignore */
    }
  }, [messages]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_OPEN, JSON.stringify(open));
    } catch {
      /* ignore */
    }
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, pending, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, AI_MAX_MESSAGE_LENGTH);
      if (!text || pending) return;

      const history = messages
        .filter((m) => m.content)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, { id: newId(), role: 'user', content: text }]);
      setInput('');
      setPending(true);

      const res = await aiService.chat({
        message: text,
        branchId: selectedBranch?.id,
        sessionId: getSessionId(),
        lang: locale === 'en' ? 'en' : 'vi',
        history,
      });

      const content =
        res.status === 'rate_limited'
          ? t.aiChat.rateLimited
          : res.status === 'unavailable'
          ? t.aiChat.unavailable
          : res.reply || t.aiChat.unavailable;

      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'assistant',
          content,
          status: res.status,
          products: res.products,
        },
      ]);
      setPending(false);
      inputRef.current?.focus();
    },
    [messages, pending, selectedBranch?.id, locale, t]
  );

  const hidden = useMemo(
    () => !mounted || cartOpen || pathname?.startsWith('/checkout'),
    [mounted, cartOpen, pathname]
  );
  if (hidden) return null;

  // Keep clear of the sticky B2B quote bar on wholesale pages.
  const launcherOffset = pathname?.startsWith('/b2b') ? 'bottom-28' : 'bottom-4';

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.aiChat.openLabel}
          className={`fixed ${launcherOffset} right-4 z-40 w-14 h-14 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white shadow-xl shadow-[#F37021]/30 flex items-center justify-center transition-colors cursor-pointer`}
        >
          <MessageCircle className="w-6 h-6" aria-hidden="true" />
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={t.aiChat.title}
          className="fixed z-40 inset-x-2 bottom-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[380px] h-[min(560px,calc(100dvh-5rem))] bg-[#FAF7F2] rounded-3xl border border-stone-200 shadow-2xl flex flex-col overflow-hidden"
        >
          <header className="px-4 py-3 bg-[#231812] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[#F37021] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">{t.aiChat.title}</h2>
                <p className="text-[11px] text-stone-300 truncate">
                  {selectedBranch
                    ? getLocalizedBranchName(selectedBranch, locale)
                    : t.aiChat.subtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  aria-label={t.aiChat.clearLabel}
                  title={t.aiChat.clearLabel}
                  className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.aiChat.closeLabel}
                className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">
            <div className="max-w-[88%] rounded-2xl rounded-tl-md bg-white border border-stone-200 px-3.5 py-2.5 text-xs text-[#231812] leading-relaxed">
              {t.aiChat.welcome}
            </div>

            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {t.aiChat.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="min-h-[36px] px-3 py-1.5 rounded-full bg-white border border-orange-200 hover:border-[#F37021] hover:bg-orange-50 text-[11px] font-bold text-[#9A3412] transition-colors cursor-pointer text-left"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'space-y-2'}>
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[88%] rounded-2xl rounded-tr-md bg-[#231812] text-white px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words'
                      : `max-w-[92%] rounded-2xl rounded-tl-md border px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          m.status === 'ok'
                            ? 'bg-white border-stone-200 text-[#231812]'
                            : 'bg-amber-50 border-amber-200 text-amber-950'
                        }`
                  }
                >
                  {m.content}
                </div>
                {m.role === 'assistant' && m.products && m.products.length > 0 && (
                  <div className="space-y-2">
                    {m.status === 'degraded' && (
                      <p className="text-[10px] font-semibold text-amber-800">
                        {t.aiChat.degradedNote}
                      </p>
                    )}
                    {m.products.slice(0, 4).map((p) => (
                      <ChatProductCard key={p.id} product={p} />
                    ))}
                  </div>
                )}
              </div>
            ))}

            {pending && (
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-2xl rounded-tl-md bg-white border border-stone-200 px-3.5 py-2.5 text-xs text-stone-600"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F37021]" aria-hidden="true" />
                {t.aiChat.thinking}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="p-3 border-t border-stone-200 bg-white shrink-0 space-y-1.5"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={AI_MAX_MESSAGE_LENGTH}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
                placeholder={t.aiChat.placeholder}
                aria-label={t.aiChat.placeholder}
                className="flex-1 resize-none max-h-24 px-3 py-2.5 rounded-xl border border-stone-200 bg-[#FAF7F2] text-base sm:text-xs focus:outline-none focus:border-[#F37021]"
              />
              <button
                type="submit"
                disabled={pending || !input.trim()}
                aria-label={t.aiChat.sendLabel}
                className="w-11 h-11 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:bg-stone-300 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[10px] text-stone-400 text-right tabular-nums">
              {input.length}/{AI_MAX_MESSAGE_LENGTH} {t.aiChat.counter}
            </p>
          </form>
        </section>
      )}
    </>
  );
}

export default StorefrontAiChatWidget;
