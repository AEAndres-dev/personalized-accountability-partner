// Clean in-memory IndexedDB mock for jsdom/node unit tests (T-02 dispatch rule:
// no fake-indexeddb dependency). Implements just enough of the IndexedDB surface
// for the pinned `idb@8.0.4` wrapper: openDB + upgrade events, per-store CRUD,
// transaction complete/abort events, and instanceof-checkable global classes.

import { installGlobal } from './globals';

type EventListener = (event: unknown) => void;

class FakeEventTarget {
  private readonly listeners = new Map<string, EventListener[]>();

  addEventListener(type: string, listener: EventListener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, listener: EventListener): void {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((item) => item !== listener),
    );
  }

  dispatch(type: string, event: unknown): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      listener(event);
    }
  }
}

export class IDBRequest extends FakeEventTarget {
  result: unknown = undefined;
  error: unknown = null;
  readyState: 'pending' | 'done' = 'pending';
  source: unknown = null;
  transaction: unknown = null;
}

export class IDBOpenDBRequest extends IDBRequest {}

interface StoreOptions {
  keyPath?: string | string[];
}

interface QuotaFailure {
  failNextWrites: number;
}

export class IDBObjectStore extends FakeEventTarget {
  readonly name: string;
  readonly keyPath: string | string[] | null;
  readonly records = new Map<string, unknown>();
  currentTx: IDBTransaction | null = null;
  quota: QuotaFailure = { failNextWrites: 0 };

  constructor(name: string, options?: StoreOptions) {
    super();
    this.name = name;
    this.keyPath = options?.keyPath ?? null;
  }

  index(name: string): IDBIndex {
    return new IDBIndex(name);
  }

  private extractKey(value: unknown, key: string | undefined): string | undefined {
    if (key !== undefined) return key;
    if (typeof this.keyPath === 'string') {
      const record = value as Record<string, unknown> | null;
      const extracted = record ? record[this.keyPath] : undefined;
      return typeof extracted === 'string' || typeof extracted === 'number'
        ? String(extracted)
        : undefined;
    }
    return undefined;
  }

  private makeRequest(
    tx: IDBTransaction | null,
    run: () => { result: unknown; error: unknown },
  ): IDBRequest {
    const request = new IDBRequest();
    const op = tx ? tx.scheduleOp() : null;
    queueMicrotask(() => {
      try {
        if (this.quota.failNextWrites > 0) {
          this.quota.failNextWrites -= 1;
          throw quotaError();
        }
        const outcome = run();
        request.result = outcome.result;
        request.error = null;
        request.readyState = 'done';
        request.dispatch('success', { target: request });
      } catch (error) {
        request.result = undefined;
        request.error = error;
        request.readyState = 'done';
        request.dispatch('error', { target: request });
      } finally {
        op?.();
      }
    });
    return request;
  }

  put(value: unknown, key?: string): IDBRequest {
    return this.makeRequest(this.currentTx, () => {
      const resolvedKey = this.extractKey(value, key);
      if (resolvedKey === undefined) throw dataError();
      this.records.set(resolvedKey, structuredClone(value));
      return { result: resolvedKey, error: null };
    });
  }

  add(value: unknown, key?: string): IDBRequest {
    return this.makeRequest(this.currentTx, () => {
      const resolvedKey = this.extractKey(value, key);
      if (resolvedKey === undefined) throw dataError();
      if (this.records.has(resolvedKey)) throw constraintError();
      this.records.set(resolvedKey, structuredClone(value));
      return { result: resolvedKey, error: null };
    });
  }

  get(key: string): IDBRequest {
    return this.makeRequest(this.currentTx, () => ({
      result: this.records.get(key),
      error: null,
    }));
  }

  getAll(): IDBRequest {
    return this.makeRequest(this.currentTx, () => ({
      result: [...this.records.values()],
      error: null,
    }));
  }

  getAllKeys(): IDBRequest {
    return this.makeRequest(this.currentTx, () => ({
      result: [...this.records.keys()],
      error: null,
    }));
  }

  getKey(key: string): IDBRequest {
    return this.makeRequest(this.currentTx, () => ({
      result: this.records.has(key) ? key : undefined,
      error: null,
    }));
  }

  count(): IDBRequest {
    return this.makeRequest(this.currentTx, () => ({
      result: this.records.size,
      error: null,
    }));
  }

  delete(key: string): IDBRequest {
    return this.makeRequest(this.currentTx, () => {
      this.records.delete(key);
      return { result: undefined, error: null };
    });
  }

  clear(): IDBRequest {
    return this.makeRequest(this.currentTx, () => {
      this.records.clear();
      return { result: undefined, error: null };
    });
  }
}

// idb probes read/write method presence on IDBObjectStore.prototype and
// IDBIndex.prototype when synthesizing db-level helpers, so the class must
// carry the method names on its prototype (they live there via class syntax).
export class IDBIndex extends FakeEventTarget {
  readonly name: string;

  constructor(name: string) {
    super();
    this.name = name;
  }
}

for (const method of [
  'get',
  'getKey',
  'getAll',
  'getAllKeys',
  'count',
  'put',
  'add',
  'delete',
  'clear',
] as const) {
  (IDBIndex.prototype as unknown as Record<string, () => void>)[method] = () => undefined;
}

export class IDBTransaction extends FakeEventTarget {
  readonly db: IDBDatabase;
  readonly objectStoreNames: string[];
  readonly mode: string;
  private pending = 0;
  private completed = false;
  private aborted = false;

  constructor(db: IDBDatabase, names: string[] | string, mode: string) {
    super();
    this.db = db;
    this.objectStoreNames = Array.isArray(names) ? names : [names];
    this.mode = mode;
  }

  objectStore(name: string): IDBObjectStore {
    const store = this.db.stores.get(name);
    if (!store) throw new Error(`NotFoundError: no store ${name}`);
    store.currentTx = this;
    return store;
  }

  abort(): void {
    this.aborted = true;
    this.dispatch('abort', { target: this });
  }

  scheduleOp(): () => void {
    this.pending += 1;
    return () => {
      this.pending = Math.max(0, this.pending - 1);
      queueMicrotask(() => {
        if (this.pending === 0 && !this.completed && !this.aborted) {
          this.completed = true;
          this.dispatch('complete', { target: this });
        }
      });
    };
  }
}

export class IDBDatabase extends FakeEventTarget {
  readonly name: string;
  version: number;
  readonly stores = new Map<string, IDBObjectStore>();
  readonly objectStoreNames = {
    contains: (name: string): boolean => this.stores.has(name),
  };

  constructor(name: string, version: number) {
    super();
    this.name = name;
    this.version = version;
  }

  createObjectStore(name: string, options?: StoreOptions): IDBObjectStore {
    if (this.stores.has(name)) throw new Error(`ConstraintError: store ${name} exists`);
    const store = new IDBObjectStore(name, options);
    this.stores.set(name, store);
    return store;
  }

  deleteObjectStore(name: string): void {
    this.stores.delete(name);
  }

  transaction(names: string[] | string, mode?: string): IDBTransaction {
    return new IDBTransaction(this, names, mode ?? 'readonly');
  }

  close(): void {
    this.dispatch('close', { target: this });
  }
}

// idb's wrapFunction path touches IDBCursor.prototype advance methods; the
// class only needs them to exist on the prototype.
export class IDBCursor extends FakeEventTarget {
  advance(): void {
    /* not exercised by storage tests */
  }
  continue(): void {
    /* not exercised by storage tests */
  }
  continuePrimaryKey(): void {
    /* not exercised by storage tests */
  }
}

function quotaError(): Error {
  const error = new Error('The current transaction exceeded its quota limitations.');
  error.name = 'QuotaExceededError';
  return error;
}

function dataError(): Error {
  const error = new Error('Data could not be stored because a key was not supplied.');
  error.name = 'DataError';
  return error;
}

function constraintError(): Error {
  const error = new Error('A record with the requested key already exists.');
  error.name = 'ConstraintError';
  return error;
}

interface UpgradeEvent {
  target: unknown;
  oldVersion: number;
  newVersion: number | null;
  transaction: IDBTransaction;
}

export class FakeIndexedDB extends FakeEventTarget {
  readonly databases = new Map<string, IDBDatabase>();

  open(name: string, version?: number): IDBOpenDBRequest {
    const request = new IDBOpenDBRequest();
    queueMicrotask(() => {
      const existing = this.databases.get(name);
      const targetVersion = version ?? existing?.version ?? 1;
      if (!existing) {
        const db = new IDBDatabase(name, targetVersion);
        this.databases.set(name, db);
        this.fireUpgrade(request, db, 0, targetVersion);
        return;
      }
      if (targetVersion > existing.version) {
        const prevVersion = existing.version;
        existing.version = targetVersion;
        this.fireUpgrade(request, existing, prevVersion, targetVersion);
        return;
      }
      request.result = existing;
      request.readyState = 'done';
      request.dispatch('success', { target: request });
    });
    return request;
  }

  deleteDatabase(name: string): IDBOpenDBRequest {
    const request = new IDBOpenDBRequest();
    queueMicrotask(() => {
      this.databases.delete(name);
      request.result = undefined;
      request.readyState = 'done';
      request.dispatch('success', { target: request });
    });
    return request;
  }

  private fireUpgrade(
    request: IDBOpenDBRequest,
    db: IDBDatabase,
    oldVersion: number,
    newVersion: number,
  ): void {
    // `idb` reads request.result inside the upgradeneeded handler to wrap the
    // raw database, so the result must be set BEFORE the event is dispatched.
    request.result = db;
    const upgradeTx = new IDBTransaction(db, [], 'versionchange');
    request.transaction = upgradeTx;
    const event: UpgradeEvent = {
      target: request,
      oldVersion,
      newVersion,
      transaction: upgradeTx,
    };
    request.dispatch('upgradeneeded', event);
    request.result = db;
    request.readyState = 'done';
    request.dispatch('success', { target: request });
    queueMicrotask(() => {
      upgradeTx.dispatch('complete', { target: upgradeTx });
    });
  }
}

/**
 * Installs the mock as the ambient `indexedDB` plus the IDB* classes `idb`
 * instanceof-checks against. Returns the factory so tests can poke at it.
 */
export function installIdbMock(): FakeIndexedDB {
  const factory = new FakeIndexedDB();
  installGlobal('indexedDB', factory);
  installGlobal('IDBRequest', IDBRequest);
  installGlobal('IDBOpenDBRequest', IDBOpenDBRequest);
  installGlobal('IDBDatabase', IDBDatabase);
  installGlobal('IDBObjectStore', IDBObjectStore);
  installGlobal('IDBIndex', IDBIndex);
  installGlobal('IDBTransaction', IDBTransaction);
  installGlobal('IDBCursor', IDBCursor);
  return factory;
}
