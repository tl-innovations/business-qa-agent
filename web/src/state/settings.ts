/**
 * The API token and history preference. The token lives in sessionStorage (gone when the tab
 * closes) unless the person ticks "remember on this device", which moves it to localStorage.
 */

import { useSyncExternalStore } from 'react';
import { readText, writeText } from '../lib/storage.ts';

const TOKEN_KEY = 'bqa.token';
const HISTORY_KEY = 'bqa.keepHistory';

export interface Settings {
  token: string;
  rememberToken: boolean;
  keepHistory: boolean;
}

function load(): Settings {
  const remembered = readText(TOKEN_KEY, 'local');
  return {
    token: remembered ?? readText(TOKEN_KEY, 'session') ?? '',
    rememberToken: remembered !== null,
    keepHistory: readText(HISTORY_KEY) !== 'false',
  };
}

let current: Settings = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  const token = current.token.trim();
  writeText(TOKEN_KEY, current.rememberToken && token ? token : null, 'local');
  writeText(TOKEN_KEY, !current.rememberToken && token ? token : null, 'session');
  writeText(HISTORY_KEY, current.keepHistory ? null : 'false');
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

/** Opening the settings dialog from anywhere (a 401, the header button). */
const openListeners = new Set<(reason: string | null) => void>();

export function openSettings(reason: string | null = null): void {
  for (const listener of openListeners) listener(reason);
}

export function onOpenSettings(listener: (reason: string | null) => void): () => void {
  openListeners.add(listener);
  return () => openListeners.delete(listener);
}
