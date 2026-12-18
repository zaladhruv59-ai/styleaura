export const FIRESTORE_SAFE_BATCH_LIMIT = 450;

export interface PaginatedSlice<T> {
  items: T[];
  hasMore: boolean;
  lastItem: T | null;
}

export function clampPageSize(pageSize: number, min = 1, max = 100): number {
  if (!Number.isFinite(pageSize)) return min;
  return Math.min(max, Math.max(min, Math.floor(pageSize)));
}

export function slicePaginatedDocs<T>(docs: readonly T[], pageSize: number): PaginatedSlice<T> {
  const safeSize = clampPageSize(pageSize);
  const hasMore = docs.length > safeSize;
  const items = hasMore ? docs.slice(0, safeSize) : [...docs];
  return {
    items,
    hasMore,
    lastItem: items.length > 0 ? items[items.length - 1] : null,
  };
}

export function chunkOperations<T>(items: readonly T[], chunkSize = FIRESTORE_SAFE_BATCH_LIMIT): T[][] {
  if (items.length === 0) return [];
  const safeChunk = Math.max(1, Math.min(500, Math.floor(chunkSize)));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeChunk) {
    chunks.push(items.slice(i, i + safeChunk));
  }
  return chunks;
}

export function isFreshCacheTimestamp(
  cachedAt: number | undefined | null,
  nowMs: number,
  maxAgeMs: number,
): boolean {
  if (typeof cachedAt !== 'number' || !Number.isFinite(cachedAt)) return false;
  if (maxAgeMs <= 0) return false;
  const age = nowMs - cachedAt;
  return age >= 0 && age < maxAgeMs;
}
