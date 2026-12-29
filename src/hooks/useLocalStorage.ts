// src/hooks/useLocalStorage.ts — alarm-free settings mirror hook (02 §4.1).
// The IndexedDB settings record stays canonical; the localStorage mirror at
// 'pap:settings:v1' carries the redacted (no aiApiKey) settings for a fast
// first paint. Parse failures are non-blocking: warn and fall back.

import { useCallback, useState } from 'react';
import { SETTINGS_MIRROR_KEY } from '../storage/db';
import { safeParseSettingsMirror } from '../storage/validate';
import {
  createDefaultSettings,
  type AppSettings,
} from '../types/index';

export type LocalStorageDecoder<T> = (raw: string) => T | null;

function readMirror<T>(key: string, fallback: T, decode: LocalStorageDecoder<T>): T {
  const scope = globalThis as { localStorage?: Storage };
  const storage = scope.localStorage;
  if (!storage) return fallback;
  const raw = storage.getItem(key);
  if (raw === null) return fallback;
  const decoded = decode(raw);
  return decoded ?? fallback;
}

function writeMirror(key: string, value: string): void {
  const scope = globalThis as { localStorage?: Storage };
  const storage = scope.localStorage;
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch (error) {
    console.warn('localStorage mirror write failed', error);
  }
}

/**
 * Generic localStorage-backed state. Never throws: unreadable/corrupt values
 * fall back to the provided default and are reported to the console only.
 */
export function useLocalStorage<T>(
  key: string,
  fallback: T,
  decode: LocalStorageDecoder<T>,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readMirror(key, fallback, decode));

  const set = useCallback(
    (next: T) => {
      setValue(next);
      writeMirror(key, JSON.stringify(next));
    },
    [key],
  );

  return [value, set];
}

/** Zod-validated settings mirror decoder: null on any corrupt payload. */
export function decodeSettingsMirror(raw: string): AppSettings | null {
  return safeParseSettingsMirror(raw);
}

/**
 * Settings mirror hook: hydrates from 'pap:settings:v1' (validated with Zod,
 * alarm-free by schema) and defaults to createDefaultSettings() when absent.
 * Persisting settings still flows through saveSettings() in src/storage/db.ts,
 * which writes this same mirror redacted.
 */
export function useSettingsMirror(): [AppSettings, (value: AppSettings) => void] {
  return useLocalStorage(SETTINGS_MIRROR_KEY, createDefaultSettings(), decodeSettingsMirror);
}
