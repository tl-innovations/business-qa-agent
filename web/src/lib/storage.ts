/**
 * Browser storage that never throws: private windows, blocked site data and full quotas all
 * fall back to "nothing saved" instead of breaking the page.
 */

type Area = 'local' | 'session';

function area(which: Area): Storage | null {
  try {
    return which === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readText(key: string, which: Area = 'local'): string | null {
  try {
    return area(which)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns false when the value couldn't be saved (quota, blocked storage). */
export function writeText(key: string, value: string | null, which: Area = 'local'): boolean {
  try {
    const store = area(which);
    if (!store) return false;
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readJson<T>(key: string, fallback: T, which: Area = 'local'): T {
  const text = readText(key, which);
  if (text === null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
