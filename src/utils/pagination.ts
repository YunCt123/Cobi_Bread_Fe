export type PaginationToken = number | 'ellipsis';

export interface PaginationRange {
  start: number;
  end: number;
  totalItems: number;
  totalPages: number;
  safePage: number;
}

export interface PaginatedSlice<T> extends PaginationRange {
  items: T[];
}

export function clampPage(page: number, totalPages: number): number {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return 1;
  }
  const normalizedTotal = Math.floor(totalPages);
  if (!Number.isFinite(page) || page < 1) {
    return 1;
  }
  return Math.min(Math.floor(page), normalizedTotal);
}

export function getPaginationRange(
  totalItems: number,
  currentPage: number,
  pageSize: number
): PaginationRange {
  const safeSize = Math.max(1, Math.floor(pageSize || 1));
  const safeTotal = Math.max(0, Math.floor(totalItems || 0));

  if (safeTotal === 0) {
    return {
      start: 0,
      end: 0,
      totalItems: 0,
      totalPages: 0,
      safePage: 1,
    };
  }

  const totalPages = Math.ceil(safeTotal / safeSize);
  const safePage = clampPage(currentPage, totalPages);
  const start = (safePage - 1) * safeSize + 1;
  const end = Math.min(safePage * safeSize, safeTotal);

  return {
    start,
    end,
    totalItems: safeTotal,
    totalPages,
    safePage,
  };
}

export function paginateItems<T>(
  items: readonly T[],
  currentPage: number,
  pageSize: number
): PaginatedSlice<T> {
  const safeSize = Math.max(1, Math.floor(pageSize || 1));
  const range = getPaginationRange(items.length, currentPage, safeSize);

  if (range.totalItems === 0) {
    return {
      ...range,
      items: [],
    };
  }

  const startIdx = (range.safePage - 1) * safeSize;
  return {
    ...range,
    items: items.slice(startIdx, startIdx + safeSize),
  };
}

export function getPaginationTokens(
  currentPage: number,
  totalPages: number,
  siblingCount = 1
): PaginationToken[] {
  if (!Number.isFinite(totalPages) || totalPages <= 0) {
    return [];
  }

  const safeTotal = Math.floor(totalPages);
  if (safeTotal === 1) {
    return [1];
  }

  const safePage = clampPage(currentPage, safeTotal);
  const maxVisibleWithoutDots = siblingCount * 2 + 4;

  if (safeTotal <= maxVisibleWithoutDots) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  const leftSibling = Math.max(safePage - siblingCount, 1);
  const rightSibling = Math.min(safePage + siblingCount, safeTotal);

  const showLeftDots = leftSibling > 2;
  const showRightDots = rightSibling < safeTotal - 1;

  if (!showLeftDots && showRightDots) {
    const leftCount = 3 + siblingCount;
    const leftPages = Array.from({ length: leftCount }, (_, i) => i + 1);
    return [...leftPages, 'ellipsis', safeTotal];
  }

  if (showLeftDots && !showRightDots) {
    const rightCount = 3 + siblingCount;
    const rightStart = safeTotal - rightCount + 1;
    const rightPages = Array.from({ length: rightCount }, (_, i) => rightStart + i);
    return [1, 'ellipsis', ...rightPages];
  }

  const middlePages = Array.from(
    { length: rightSibling - leftSibling + 1 },
    (_, i) => leftSibling + i
  );
  return [1, 'ellipsis', ...middlePages, 'ellipsis', safeTotal];
}
