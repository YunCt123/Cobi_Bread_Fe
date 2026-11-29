'use client';

export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-32 animate-pulse rounded-2xl border border-[#E8DFD1] bg-white p-5"
        >
          <div className="h-4 w-24 rounded bg-stone-200" />
          <div className="mt-4 h-7 w-32 rounded bg-stone-200" />
          <div className="mt-3 h-3 w-20 rounded bg-stone-100" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E8DFD1] bg-white p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl bg-stone-100" />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-2xs animate-pulse"
        >
          <div className="aspect-[4/3] w-full bg-stone-200" />
          <div className="p-5 space-y-3">
            <div className="flex justify-between">
              <div className="h-3 w-24 rounded bg-stone-200" />
              <div className="h-3 w-14 rounded bg-stone-100" />
            </div>
            <div className="h-5 w-3/4 rounded bg-stone-200" />
            <div className="h-3 w-full rounded bg-stone-100" />
            <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
              <div className="h-6 w-24 rounded bg-stone-200" />
              <div className="h-9 w-24 rounded-xl bg-stone-200" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="bg-[#FAF7F2] min-h-screen py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-pulse">
        <div className="h-4 w-64 rounded bg-stone-200" />
        <div className="bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="aspect-[4/3] w-full rounded-2xl bg-stone-200" />
            <div className="space-y-5">
              <div className="h-5 w-32 rounded-full bg-stone-200" />
              <div className="h-8 w-3/4 rounded bg-stone-200" />
              <div className="h-4 w-full rounded bg-stone-100" />
              <div className="h-4 w-5/6 rounded bg-stone-100" />
              <div className="h-10 w-40 rounded bg-stone-200" />
              <div className="h-28 w-full rounded-2xl bg-stone-100" />
              <div className="h-12 w-full rounded-2xl bg-stone-200" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrderListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-3xl border border-stone-200/80 bg-white p-6 space-y-4 animate-pulse"
        >
          <div className="flex justify-between pb-3 border-b border-stone-100">
            <div className="h-6 w-44 rounded-full bg-stone-200" />
            <div className="h-6 w-28 rounded-full bg-stone-200" />
          </div>
          <div className="h-14 w-full rounded-2xl bg-stone-100" />
          <div className="h-16 w-full rounded-2xl bg-stone-100" />
          <div className="flex justify-between pt-3 border-t border-stone-100">
            <div className="h-6 w-36 rounded bg-stone-200" />
            <div className="h-9 w-32 rounded-xl bg-stone-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
