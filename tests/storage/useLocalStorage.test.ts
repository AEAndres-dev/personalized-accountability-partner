// @vitest-environment jsdom
// tests/storage/useLocalStorage.test.ts — T-02 coverage for
// src/hooks/useLocalStorage.ts (02 §4.1 alarm-free redacted settings mirror).

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SETTINGS_MIRROR_KEY,
  closeStorageForTests,
  saveSettings,
} from '../../src/storage/db';
import {
  decodeSettingsMirror,
  useLocalStorage,
  useSettingsMirror,
} from '../../src/hooks/useLocalStorage';
import { createDefaultSettings } from '../../src/types/index';
import { installIdbMock } from './helpers/idbMock';
import { MemoryStorage, installLocalStorageMock } from './helpers/localStorageMock';

let storage: MemoryStorage;

beforeEach(() => {
  installIdbMock();
  storage = installLocalStorageMock();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await closeStorageForTests();
});

describe('decodeSettingsMirror', () => {
  it('decodes valid v2 settings payloads and returns null for corrupt or v1 payloads', () => {
    const valid = { ...createDefaultSettings(), theme: 'light' as const };
    expect(decodeSettingsMirror(JSON.stringify(valid))).toEqual(valid);
    expect(decodeSettingsMirror('{bad-json')).toBe(null);
    expect(decodeSettingsMirror(JSON.stringify({ ...valid, theme: 'neon' }))).toBe(null);
    expect(decodeSettingsMirror(JSON.stringify({ ...valid, timeInEnabled: true }))).toBe(null);
  });
});

describe('useLocalStorage', () => {
  it('hydrates from localStorage when present and falls back on corrupt payloads', () => {
    storage.setItem('test:key', JSON.stringify({ count: 7 }));
    const { result } = renderHook(() =>
      useLocalStorage('test:key', { count: 0 }, (raw) => {
        try {
          const parsed = JSON.parse(raw) as { count?: unknown };
          return typeof parsed.count === 'number' ? { count: parsed.count } : null;
        } catch {
          return null;
        }
      }),
    );
    expect(result.current[0]).toEqual({ count: 7 });

    storage.setItem('test:bad', 'not-json');
    const fallbackHook = renderHook(() =>
      useLocalStorage('test:bad', { count: 3 }, () => null),
    );
    expect(fallbackHook.result.current[0]).toEqual({ count: 3 });
  });

  it('persists updates and stays non-throwing when localStorage.setItem fails', () => {
    const { result } = renderHook(() =>
      useLocalStorage('test:write', 'initial', (raw) => JSON.parse(raw) as string),
    );

    act(() => {
      result.current[1]('updated');
    });
    expect(result.current[0]).toBe('updated');
    expect(storage.getItem('test:write')).toBe(JSON.stringify('updated'));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const throwingStorage = {
      getItem: (): string | null => null,
      setItem: (): void => {
        const err = new Error('quota');
        err.name = 'QuotaExceededError';
        throw err;
      },
    };
    (globalThis as unknown as { localStorage: Storage }).localStorage =
      throwingStorage as unknown as Storage;

    act(() => {
      result.current[1]('after-quota');
    });
    expect(result.current[0]).toBe('after-quota');
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});

describe('useSettingsMirror', () => {
  it('hydrates from the redacted settings mirror written by saveSettings', async () => {
    await saveSettings({
      ...createDefaultSettings(),
      theme: 'light',
      weatherCity: 'Davao',
      aiApiKey: 'mirror-secret',
    });

    const { result } = renderHook(() => useSettingsMirror());
    expect(result.current[0].theme).toBe('light');
    expect(result.current[0].weatherCity).toBe('Davao');
    expect('aiApiKey' in result.current[0]).toBe(false);
  });

  it('falls back to defaults when the mirror contains corrupt or legacy alarm fields', () => {
    storage.setItem(
      SETTINGS_MIRROR_KEY,
      JSON.stringify({ ...createDefaultSettings(), timeInEnabled: true }),
    );
    const { result } = renderHook(() => useSettingsMirror());
    expect(result.current[0].theme).toBe('dark');
    expect('timeInEnabled' in result.current[0]).toBe(false);
  });
});
