interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const publicCache = new Map<string, CacheEntry<any>>();
const DEFAULT_TTL_MS = 60 * 1000; // 60 seconds for public CMS & settings

export function getPublicCache<T>(key: string): T | null {
  const entry = publicCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    publicCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setPublicCache<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  publicCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidatePublicCache(prefix?: string): void {
  if (!prefix) {
    publicCache.clear();
    return;
  }
  for (const key of publicCache.keys()) {
    if (key.startsWith(prefix)) {
      publicCache.delete(key);
    }
  }
}
