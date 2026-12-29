// src/storage/db.ts — IndexedDB bootstrap for the seven canonical stores
// (02 §4.1) plus Zod-validated, corruption-tolerant repositories for each one
// (02 §4.4). `alarms` (keyPath 'id', one record per kind) and `pomodoro`
// (keyPath 'id', record 'current') are timer state; settings stays alarm-free.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AIHistoryEntry,
  AlarmSchedule,
  AppSettings,
  PomodoroState,
  StreakRecord,
  StreakState,
  Task,
  WeatherCacheEntry,
} from '../types/index';
import { createDefaultSettings } from '../types/index';
import {
  AI_HISTORY_CAP,
  aiHistoryEntrySchema,
  alarmSchema,
  pomodoroSchema,
  redactSettings,
  settingsSchema,
  streakDocSchema,
  taskSchema,
  validateAIHistoryEntry,
  validateAlarm,
  validatePomodoro,
  validateSettings,
  validateStreakRecord,
  validateStreakState,
  validateTask,
  validateWeatherEntry,
  weatherCacheEntrySchema,
  type AlarmId,
} from './validate';
import {
  ALARM_IDS,
  createDefaultAlarm,
  isLegacySettingsRecord,
  migrateLegacySettings,
} from './migrations';

export const DB_NAME = 'pap';
export const DB_VERSION = 2;
export const SETTINGS_KEY = 'settings';
export const SETTINGS_MIRROR_KEY = 'pap:settings:v1';
export const SETTINGS_QUOTA_FALLBACK_KEY = 'pap:settings:quota-fallback:v2';
export const CORRUPT_BACKUP_PREFIX = 'pap:corrupt-backup';

export const STORE_NAMES = [
  'settings',
  'tasks',
  'streaks',
  'weatherCache',
  'aiHistory',
  'alarms',
  'pomodoro',
] as const;
export type StoreName = (typeof STORE_NAMES)[number];

/** Typed doc persisted in the `streaks` store (keyPath 'id'). */
export type StreakDoc =
  | { id: 'state'; state: StreakState }
  | { id: `record:${string}`; record: StreakRecord };

interface PapDB extends DBSchema {
  settings: { value: AppSettings; key: string };
  tasks: { value: Task; key: string };
  streaks: { value: StreakDoc; key: string };
  weatherCache: { value: WeatherCacheEntry; key: string };
  aiHistory: { value: AIHistoryEntry; key: string };
  alarms: { value: AlarmSchedule; key: string };
  pomodoro: { value: PomodoroState; key: string };
}

export type PapDatabase = IDBPDatabase<PapDB>;

export function createDefaultPomodoro(): PomodoroState {
  return {
    id: 'current',
    phase: 'idle',
    remainingMs: 0,
    totalMs: 0,
    completedFocusCycles: 0,
    isRunning: false,
    isPaused: false,
  };
}

export function createDefaultStreakState(): StreakState {
  return { currentStreak: 0, longestStreak: 0, totalCompletions: 0 };
}

// ---------------------------------------------------------------- notices

/** Non-blocking storage notices (toast/banner payloads); UI wiring lands later. */
export type StorageNotice =
  | { kind: 'corrupt'; store: StoreName; message: string }
  | { kind: 'data-loss'; store: StoreName; message: string };

type NoticeListener = (notice: StorageNotice) => void;
const noticeListeners = new Set<NoticeListener>();

export function subscribeToStorageNotices(listener: NoticeListener): () => void {
  noticeListeners.add(listener);
  return () => noticeListeners.delete(listener);
}

function emitNotice(notice: StorageNotice): void {
  for (const listener of [...noticeListeners]) listener(notice);
}

export function emitCorruptNotice(store: StoreName): void {
  emitNotice({
    kind: 'corrupt',
    store,
    message: `Stored ${store} data was invalid and has been reset; a raw backup was kept.`,
  });
}

export function emitDataLossNotice(store: StoreName, detail: string): void {
  emitNotice({ kind: 'data-loss', store, message: detail });
}

// ---------------------------------------------------------------- helpers

function getLocalStorage(): Storage | null {
  const scope = globalThis as { localStorage?: Storage };
  return scope.localStorage ?? null;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function stripApiKey(record: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...record };
  delete copy.aiApiKey;
  return copy;
}

/**
 * Backs up raw store JSON to localStorage['pap:corrupt-backup:<store>:<ts>'].
 * aiApiKey never lands in a backup: for `settings`, the raw payload is only
 * written when it parses into a redactable object — unparseable/corrupt JSON
 * is skipped entirely (02 §4.4 egress rule).
 */
export function backupCorruptStore(store: StoreName, raw: unknown): void {
  const storage = getLocalStorage();
  if (!storage) return;
  const key = `${CORRUPT_BACKUP_PREFIX}:${store}:${Date.now()}`;
  if (store === 'settings') {
    const parsed = typeof raw === 'string' ? safeJsonParse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    storage.setItem(key, JSON.stringify(stripApiKey(parsed as Record<string, unknown>)));
    return;
  }
  let serialized: string;
  if (typeof raw === 'string') {
    serialized = raw;
  } else {
    try {
      serialized = JSON.stringify(raw);
    } catch {
      serialized = '"[unserializable]"';
    }
  }
  const parsedForRedaction = safeJsonParse(serialized);
  const finalText =
    parsedForRedaction && typeof parsedForRedaction === 'object'
      ? JSON.stringify(stripApiKey(parsedForRedaction as Record<string, unknown>))
      : serialized;
  storage.setItem(key, finalText);
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { name?: unknown; code?: unknown };
  return record.name === 'QuotaExceededError' || record.code === 22;
}

export function writeLocalStorageSafely(key: string, value: string): boolean {
  const storage = getLocalStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch (error) {
    emitDataLossNotice(
      'settings',
      isQuotaError(error)
        ? 'Local storage is full; settings changes may not survive a reload.'
        : 'Local storage write failed; settings changes may not survive a reload.',
    );
    return false;
  }
}

function mirrorSettings(settings: AppSettings): void {
  writeLocalStorageSafely(SETTINGS_MIRROR_KEY, JSON.stringify(redactSettings(settings)));
}

// ---------------------------------------------------------------- open

let dbPromise: Promise<PapDatabase> | null = null;

function ensureStores(db: PapDatabase): void {
  if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
  if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('streaks')) db.createObjectStore('streaks', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('weatherCache')) {
    db.createObjectStore('weatherCache', { keyPath: 'city' });
  }
  if (!db.objectStoreNames.contains('aiHistory')) {
    db.createObjectStore('aiHistory', { keyPath: 'timestamp' });
  }
  if (!db.objectStoreNames.contains('alarms')) db.createObjectStore('alarms', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('pomodoro')) {
    db.createObjectStore('pomodoro', { keyPath: 'id' });
  }
}

/** Opens the seven-store database and finishes the v1→v2 migration. */
export async function openAppDatabase(): Promise<PapDatabase> {
  const db = await openDB<PapDB>(DB_NAME, DB_VERSION, {
    upgrade(database) {
      ensureStores(database);
    },
  });
  await ensureAlarmRecords(db);
  await migrateSettingsIfNeeded(db);
  return db;
}

export async function getDatabase(): Promise<PapDatabase> {
  if (!dbPromise) {
    dbPromise = openAppDatabase().catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/** Test seam: closes the memoized handle so the next open starts fresh. */
export async function closeStorageForTests(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (!pending) return;
  try {
    (await pending).close();
  } catch {
    /* already closed */
  }
}

async function ensureAlarmRecords(db: PapDatabase): Promise<void> {
  for (const id of ALARM_IDS) {
    const existing = await db.get('alarms', id);
    if (!existing) await db.put('alarms', createDefaultAlarm(id));
  }
}

async function migrateSettingsIfNeeded(db: PapDatabase): Promise<void> {
  const raw = await db.get('settings', SETTINGS_KEY);
  if (raw === undefined) return;
  if (!isLegacySettingsRecord(raw)) return;
  const { settings, alarmUpserts } = migrateLegacySettings(raw as unknown as Record<string, unknown>);
  await writeSettingsRecord(db, settings);
  for (const id of ALARM_IDS) {
    const existing = (await db.get('alarms', id)) ?? createDefaultAlarm(id);
    await db.put('alarms', { ...existing, ...alarmUpserts[id] });
  }
}

// ---------------------------------------------------------------- write guard

async function guardedWrite(
  store: StoreName,
  write: (db: PapDatabase) => Promise<unknown>,
): Promise<boolean> {
  const db = await getDatabase();
  try {
    await write(db);
    return true;
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    emitDataLossNotice(
      store,
      `IndexedDB is out of space; the ${store} write was not fully persisted.`,
    );
    return false;
  }
}

async function writeSettingsRecord(db: PapDatabase, settings: AppSettings): Promise<void> {
  try {
    await db.put('settings', settings, SETTINGS_KEY);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    emitDataLossNotice(
      'settings',
      'IndexedDB is out of space; settings were kept in a local storage fallback only.',
    );
    writeLocalStorageSafely(
      SETTINGS_QUOTA_FALLBACK_KEY,
      JSON.stringify(redactSettings(settings)),
    );
    return;
  }
  mirrorSettings(settings);
}

// ---------------------------------------------------------------- corruption

// ---------------------------------------------------------------- settings

export async function loadSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const raw = await db.get('settings', SETTINGS_KEY);
  if (raw === undefined) return createDefaultSettings();
  let candidate: unknown = raw;
  if (isLegacySettingsRecord(raw)) {
    const migrated = migrateLegacySettings(raw as unknown as Record<string, unknown>);
    candidate = migrated.settings;
    await writeSettingsRecord(db, migrated.settings);
    for (const id of ALARM_IDS) {
      const existing = (await db.get('alarms', id)) ?? createDefaultAlarm(id);
      await db.put('alarms', { ...existing, ...migrated.alarmUpserts[id] });
    }
  }
  const parsed = settingsSchema.safeParse(candidate);
  if (parsed.success) return parsed.data as AppSettings;
  backupCorruptStore('settings', raw);
  emitCorruptNotice('settings');
  const fallback = createDefaultSettings();
  await writeSettingsRecord(db, fallback);
  return fallback;
}

export async function saveSettings(settings: AppSettings): Promise<{ ok: boolean }> {
  const validated = validateSettings(settings);
  const db = await getDatabase();
  await writeSettingsRecord(db, validated);
  return { ok: true };
}

// ---------------------------------------------------------------- tasks

export async function listTasks(): Promise<Task[]> {
  const db = await getDatabase();
  const raw = await db.getAll('tasks');
  const tasks: Task[] = [];
  let corrupt = false;
  for (const item of raw) {
    const parsed = taskSchema.safeParse(item);
    if (!parsed.success) {
      corrupt = true;
      break;
    }
    tasks.push(parsed.data as Task);
  }
  if (corrupt) {
    backupCorruptStore('tasks', raw);
    emitCorruptNotice('tasks');
    await db.clear('tasks');
    return [];
  }
  return tasks.sort((a, b) => a.order - b.order);
}

export async function saveTask(task: Task): Promise<{ ok: boolean }> {
  validateTask(task);
  return { ok: await guardedWrite('tasks', (db) => db.put('tasks', task)) };
}

export async function deleteTask(id: string): Promise<{ ok: boolean }> {
  return { ok: await guardedWrite('tasks', (db) => db.delete('tasks', id)) };
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  for (const task of tasks) validateTask(task);
  await guardedWrite('tasks', async (db) => {
    for (const task of tasks) await db.put('tasks', task);
  });
}

export async function clearTasks(): Promise<void> {
  await guardedWrite('tasks', (db) => db.clear('tasks'));
}

// ---------------------------------------------------------------- streaks

export type StreakSnapshot = { state: StreakState; records: StreakRecord[] };

export async function loadStreaks(): Promise<StreakSnapshot> {
  const db = await getDatabase();
  const raw = await db.getAll('streaks');
  let state: StreakState | null = null;
  const records: StreakRecord[] = [];
  for (const doc of raw) {
    const parsed = streakDocSchema.safeParse(doc);
    if (!parsed.success) {
      backupCorruptStore('streaks', raw);
      emitCorruptNotice('streaks');
      const fallbackState = createDefaultStreakState();
      await db.clear('streaks');
      await db.put('streaks', { id: 'state', state: fallbackState });
      return { state: fallbackState, records: [] };
    }
    const value = parsed.data as StreakDoc;
    if (value.id === 'state') {
      state = value.state;
    } else {
      records.push(value.record);
    }
  }
  records.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    state: state ?? createDefaultStreakState(),
    records,
  };
}

export async function saveStreakState(state: StreakState): Promise<{ ok: boolean }> {
  validateStreakState(state);
  return {
    ok: await guardedWrite('streaks', (db) => db.put('streaks', { id: 'state', state })),
  };
}

export async function saveStreakRecord(record: StreakRecord): Promise<{ ok: boolean }> {
  validateStreakRecord(record);
  const doc: StreakDoc = { id: `record:${record.date}`, record };
  return { ok: await guardedWrite('streaks', (db) => db.put('streaks', doc)) };
}

export async function saveStreakSnapshot(
  snapshot: StreakSnapshot,
): Promise<void> {
  validateStreakState(snapshot.state);
  for (const record of snapshot.records) validateStreakRecord(record);
  await guardedWrite('streaks', async (db) => {
    await db.put('streaks', { id: 'state', state: snapshot.state });
    for (const record of snapshot.records) {
      const doc: StreakDoc = { id: `record:${record.date}`, record };
      await db.put('streaks', doc);
    }
  });
}

export async function clearStreaks(): Promise<void> {
  await guardedWrite('streaks', (db) => db.clear('streaks'));
}

// ---------------------------------------------------------------- weather

export async function listWeatherCache(): Promise<WeatherCacheEntry[]> {
  const db = await getDatabase();
  const raw = await db.getAll('weatherCache');
  const entries: WeatherCacheEntry[] = [];
  for (const item of raw) {
    const parsed = weatherCacheEntrySchema.safeParse(item);
    if (!parsed.success) {
      backupCorruptStore('weatherCache', raw);
      emitCorruptNotice('weatherCache');
      await db.clear('weatherCache');
      return [];
    }
    entries.push(parsed.data as WeatherCacheEntry);
  }
  return entries.sort((a, b) => (a.city < b.city ? -1 : a.city > b.city ? 1 : 0));
}

export async function saveWeatherCacheEntry(
  entry: WeatherCacheEntry,
): Promise<{ ok: boolean }> {
  validateWeatherEntry(entry);
  return {
    ok: await guardedWrite('weatherCache', (db) => db.put('weatherCache', entry)),
  };
}

export async function saveWeatherCache(
  entries: WeatherCacheEntry[],
): Promise<void> {
  for (const entry of entries) validateWeatherEntry(entry);
  await guardedWrite('weatherCache', async (db) => {
    for (const entry of entries) await db.put('weatherCache', entry);
  });
}

export async function clearWeatherCache(): Promise<void> {
  await guardedWrite('weatherCache', (db) => db.clear('weatherCache'));
}

// ---------------------------------------------------------------- aiHistory

export async function listAIHistory(): Promise<AIHistoryEntry[]> {
  const db = await getDatabase();
  const raw = await db.getAll('aiHistory');
  const entries: AIHistoryEntry[] = [];
  for (const item of raw) {
    const parsed = aiHistoryEntrySchema.safeParse(item);
    if (!parsed.success) {
      backupCorruptStore('aiHistory', raw);
      emitCorruptNotice('aiHistory');
      await db.clear('aiHistory');
      return [];
    }
    entries.push(parsed.data as AIHistoryEntry);
  }
  return entries.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
}

async function trimAIHistory(db: PapDatabase): Promise<void> {
  const all = await db.getAll('aiHistory');
  if (all.length <= AI_HISTORY_CAP) return;
  const sorted = [...all].sort((a, b) =>
    (a as AIHistoryEntry).timestamp < (b as AIHistoryEntry).timestamp ? 1 : -1,
  );
  for (const entry of sorted.slice(AI_HISTORY_CAP)) {
    await db.delete('aiHistory', (entry as AIHistoryEntry).timestamp);
  }
}

export async function saveAIHistoryEntry(entry: AIHistoryEntry): Promise<{ ok: boolean }> {
  validateAIHistoryEntry(entry);
  return {
    ok: await guardedWrite('aiHistory', async (db) => {
      await db.put('aiHistory', entry);
      await trimAIHistory(db);
    }),
  };
}

export async function saveAIHistory(entries: AIHistoryEntry[]): Promise<void> {
  for (const entry of entries) validateAIHistoryEntry(entry);
  await guardedWrite('aiHistory', async (db) => {
    for (const entry of entries) await db.put('aiHistory', entry);
    await trimAIHistory(db);
  });
}

export async function clearAIHistory(): Promise<void> {
  await guardedWrite('aiHistory', (db) => db.clear('aiHistory'));
}

// ---------------------------------------------------------------- alarms

export async function listAlarms(): Promise<AlarmSchedule[]> {
  const db = await getDatabase();
  const raw = await db.getAll('alarms');
  const alarms: AlarmSchedule[] = [];
  for (const item of raw) {
    const parsed = alarmSchema.safeParse(item);
    if (!parsed.success) {
      backupCorruptStore('alarms', raw);
      emitCorruptNotice('alarms');
      const seeded = ALARM_IDS.map((id) => createDefaultAlarm(id));
      await db.clear('alarms');
      for (const alarm of seeded) await db.put('alarms', alarm);
      return seeded;
    }
    alarms.push(parsed.data as AlarmSchedule);
  }
  return alarms;
}

export type AlarmMap = Record<AlarmId, AlarmSchedule>;

export async function loadAlarmMap(): Promise<AlarmMap> {
  const db = await getDatabase();
  const map = {} as AlarmMap;
  for (const id of ALARM_IDS) {
    const raw = await db.get('alarms', id);
    if (raw === undefined) {
      map[id] = createDefaultAlarm(id);
      continue;
    }
    const parsed = alarmSchema.safeParse(raw);
    if (!parsed.success) {
      backupCorruptStore('alarms', raw);
      emitCorruptNotice('alarms');
      const fallback = createDefaultAlarm(id);
      await db.put('alarms', fallback);
      map[id] = fallback;
      continue;
    }
    map[id] = parsed.data as AlarmSchedule;
  }
  return map;
}

export async function saveAlarm(alarm: AlarmSchedule): Promise<{ ok: boolean }> {
  validateAlarm(alarm);
  return { ok: await guardedWrite('alarms', (db) => db.put('alarms', alarm)) };
}

export async function saveAlarms(alarms: AlarmSchedule[]): Promise<void> {
  for (const alarm of alarms) validateAlarm(alarm);
  await guardedWrite('alarms', async (db) => {
    for (const alarm of alarms) await db.put('alarms', alarm);
  });
}

export async function clearAlarms(): Promise<void> {
  await guardedWrite('alarms', (db) => db.clear('alarms'));
}

// ---------------------------------------------------------------- pomodoro

export async function loadPomodoro(): Promise<PomodoroState> {
  const db = await getDatabase();
  const raw = await db.get('pomodoro', 'current');
  if (raw === undefined) return createDefaultPomodoro();
  const parsed = pomodoroSchema.safeParse(raw);
  if (parsed.success) return parsed.data as PomodoroState;
  backupCorruptStore('pomodoro', raw);
  emitCorruptNotice('pomodoro');
  const fallback = createDefaultPomodoro();
  await db.put('pomodoro', fallback);
  return fallback;
}

export async function savePomodoro(state: PomodoroState): Promise<{ ok: boolean }> {
  validatePomodoro(state);
  return { ok: await guardedWrite('pomodoro', (db) => db.put('pomodoro', state)) };
}

export async function clearPomodoro(): Promise<void> {
  await guardedWrite('pomodoro', (db) => db.clear('pomodoro'));
}
