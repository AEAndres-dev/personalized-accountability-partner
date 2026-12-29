// In-memory localStorage substitute so storage tests behave identically under
// the node-environment aggregate runner (vitest.config.ts) and the jsdom
// coverage runners. No dependency installs (T-02 dispatch rule).

import { installGlobal } from './globals';

export class MemoryStorage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  keys(): string[] {
    return [...this.map.keys()];
  }
}

export function installLocalStorageMock(): MemoryStorage {
  const storage = new MemoryStorage();
  installGlobal('localStorage', storage as unknown as Storage);
  return storage;
}

export function corruptBackupKeys(storage: MemoryStorage): string[] {
  return storage.keys().filter((key) => key.startsWith('pap:corrupt-backup:'));
}
