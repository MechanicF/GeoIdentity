import type { GeneratedIdentity } from '../types/identity';

const HISTORY_KEY = 'geo_identity_history_v1';
const FAVORITES_KEY = 'geo_identity_favorites_v1';
const MAX_HISTORY = 50;
const MAX_FAVORITES = 200;

function safeParse(key: string): GeneratedIdentity[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      try {
        localStorage.removeItem(key);
      } catch {}
      return [];
    }
    // Keep valid entries; drop only malformed ones instead of wiping all.
    const valid = parsed.filter(
      item => item !== null && typeof item === 'object' && typeof (item as GeneratedIdentity).id === 'string'
    ) as GeneratedIdentity[];
    if (valid.length !== parsed.length && valid.length === 0) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
    return valid;
  } catch (e) {
    return [];
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {}
}

function isQuotaError(e: unknown): e is DOMException {
  return e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
}

function trySetWithRetry(key: string, value: GeneratedIdentity[]): boolean {
  if (!Array.isArray(value)) {
    console.error(`Attempted to save non-array to ${key}`);
    return false;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    if (isQuotaError(e)) {
      const half = Math.max(1, Math.floor(value.length / 2));
      try {
        localStorage.setItem(key, JSON.stringify(value.slice(0, half)));
        return true;
      } catch (e2) {
        console.error(`Failed to save ${key} after truncation`, e2);
        return false;
      }
    }
    console.error(`Failed to save ${key}`, e);
    return false;
  }
}

export function getHistory(): GeneratedIdentity[] {
  return safeParse(HISTORY_KEY);
}

export function saveToHistory(identity: GeneratedIdentity): void {
  const list = getHistory();
  const filtered = list.filter(item => item.id !== identity.id);
  const updated = [identity, ...filtered].slice(0, MAX_HISTORY);
  trySetWithRetry(HISTORY_KEY, updated);
}

export function clearHistory(): void {
  safeRemove(HISTORY_KEY);
}

export function getFavorites(): GeneratedIdentity[] {
  return safeParse(FAVORITES_KEY);
}

export function toggleFavorite(identity: GeneratedIdentity): boolean {
  const favorites = getFavorites();
  const existsIndex = favorites.findIndex(item => item.id === identity.id);
  let isNowFav = false;

  if (existsIndex >= 0) {
    favorites.splice(existsIndex, 1);
    isNowFav = false;
  } else {
    favorites.unshift({ ...identity, isFavorite: true });
    isNowFav = true;
  }

  if (favorites.length > MAX_FAVORITES) {
    console.warn(`Favorites exceeded ${MAX_FAVORITES}; truncating oldest entries`);
  }
  const toSave = favorites.slice(0, MAX_FAVORITES);

  if (!trySetWithRetry(FAVORITES_KEY, toSave)) {
    return false;
  }
  return isNowFav;
}

export function isIdentityFavorite(id: string): boolean {
  const favorites = getFavorites();
  return favorites.some(item => item.id === id);
}
