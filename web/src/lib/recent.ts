/**
 * Device-side history: recent searches (max 10) and recently viewed product ids (max 20).
 * localStorage can be blocked (private mode), so every access is wrapped in try/catch.
 * These are UI conveniences, never secrets.
 */
export const SEARCHES_KEY = 'brandapp.recentSearches';
export const VIEWED_KEY = 'brandapp.recentlyViewed';
export const MAX_SEARCHES = 10;
export const MAX_VIEWED = 20;

function readList(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}
function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* private mode / quota */
  }
}

// ---- recent searches ----
export const readSearches = () => readList(SEARCHES_KEY).slice(0, MAX_SEARCHES);

/** Newest first, case-insensitive de-duplication, capped. Returns the new list. */
export function addSearch(term: string): string[] {
  const clean = term.trim().slice(0, 100);
  if (clean.length < 2) return readSearches();
  const next = [clean, ...readSearches().filter(s => s.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_SEARCHES);
  writeList(SEARCHES_KEY, next);
  return next;
}
export function removeSearch(term: string): string[] {
  const next = readSearches().filter(s => s !== term);
  writeList(SEARCHES_KEY, next);
  return next;
}
export function clearSearches(): string[] {
  writeList(SEARCHES_KEY, []);
  return [];
}

// ---- recently viewed ----
export const readViewed = () => readList(VIEWED_KEY).slice(0, MAX_VIEWED);

export function addViewed(productId: string): string[] {
  const next = [productId, ...readViewed().filter(id => id !== productId)].slice(0, MAX_VIEWED);
  writeList(VIEWED_KEY, next);
  return next;
}

/** Device views first (they are the newest), then server-only ones; no duplicates; capped. */
export function mergeViewed(local: string[], server: string[]): string[] {
  return [...new Set([...local, ...server])].slice(0, MAX_VIEWED);
}

/**
 * Signed in: upload what this device saw (includes views made while signed out; the API is idempotent),
 * then merge the server list and keep it on the device. If the server is unreachable, show the device list.
 */
export async function syncViewed(upload: (ids: string[]) => Promise<void>, fetchServer: () => Promise<string[]>): Promise<string[]> {
  const local = readViewed();
  if (local.length) await upload(local).catch(() => undefined);
  try {
    const merged = mergeViewed(local, await fetchServer());
    writeList(VIEWED_KEY, merged);
    return merged;
  } catch {
    return local;
  }
}
