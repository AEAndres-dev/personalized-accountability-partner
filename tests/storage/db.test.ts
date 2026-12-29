// tests/storage/db.test.ts — T-02 acceptance coverage for src/storage/db.ts
// (02 §4.1 store layout, §4.3 alarm records, §4.4 corruption/quota rules):
// seven-store bootstrap, per-store CRUD, alarms single-record-per-kind,
// pomodoro persistence, corruption reset + redacted backups + non-blocking
// notices, QuotaExceededError fallbacks, and the v1→v2 open-time migration.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CORRUPT_BACKUP_PREFIX,
  DB_NAME,
  DB_VERSION,
  SETTINGS_KEY,
  SETTINGS_MIRROR_KEY,
  SETTINGS_QUOTA_FALLBACK_KEY,
  STORE_NAMES,
  backupCorruptStore,
  clearAIHistory,
  clearPomodoro,
  clearStreaks,
  clearTasks,
  clearWeatherCache,
  closeStorageForTests,
  createDefaultPomodoro,
  createDefaultStreakState,
  deleteTask,
  getDatabase,
  listAIHistory,
  listAlarms,
  listTasks,
  listWeatherCache,
  loadAlarmMap,
  loadPomodoro,
  loadSettings,
  loadStreaks,
  saveAIHistory,
  saveAIHistoryEntry,
  saveAlarm,
  saveAlarms,
  savePomodoro,
  saveSettings,
  saveStreakRecord,
  saveStreakSnapshot,
  saveStreakState,
  saveTask,
  saveTasks,
  saveWeatherCache,
  saveWeatherCacheEntry,
  subscribeToStorageNotices,
  writeLocalStorageSafely,
  type StorageNotice,
  type StreakDoc,
} from '../../src/storage/db';
import {
  createDefaultSettings,
  type AIHistoryEntry,
  type AlarmSchedule,
  type AppSettings,
  type PomodoroState,
  type StreakRecord,
  type StreakState,
  type Task,
  type WeatherCacheEntry,
} from '../../src/types/index';
import {
  IDBDatabase,
  IDBObjectStore,
  installIdbMock,
  type FakeIndexedDB,
} from './helpers/idbMock';
import {
  MemoryStorage,
  corruptBackupKeys,
  installLocalStorageMock,
} from './helpers/localStorageMock';

let factory: FakeIndexedDB;
let storage: MemoryStorage;
let notices: StorageNotice[];
let unsubscribe: (() => void) | null = null;

function rawDb(): IDBDatabase {
  const db = factory.databases.get(DB_NAME);
  if (!db) throw new Error('mock database not opened yet');
  return db;
}

function rawStore(name: string): IDBObjectStore {
  const store = rawDb().stores.get(name);
  if (!store) throw new Error(`mock store ${name} missing`);
  return store;
}

function backupKeysFor(store: string): string[] {
  return corruptBackupKeys(storage).filter((key) => key.startsWith(`${CORRUPT_BACKUP_PREFIX}:${store}:`));
}

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return { ...createDefaultSettings(), ...overrides };
}

function makeTask(id: string, order: number, overrides: Partial<Task> = {}): Task {
  return {
    id,
    text: `task ${id}`,
    completed: false,
    createdAt: '2026-12-29T00:00:00.000Z',
    order,
    ...overrides,
  };
}

function makeAlarm(id: 'time-in' | 'time-out', overrides: Partial<AlarmSchedule> = {}): AlarmSchedule {
  return { id, enabled: true, time: '07:30', soundEnabled: true, volume: 0.4, ...overrides };
}

function makeWeather(city: string, temperature: number): WeatherCacheEntry {
  return {
    city,
    latitude: 14.5995,
    longitude: 120.9842,
    temperature,
    feelsLike: temperature + 1.5,
    weatherCode: 1,
    weatherDescription: 'Mainly clear',
    windSpeed: 5.2,
    humidity: 60,
    fetchedAt: '2026-12-29T08:00:00.000Z',
    expiresAt: '2026-12-29T08:10:00.000Z',
  };
}

function makeAIEntry(index: number, overrides: Partial<AIHistoryEntry> = {}): AIHistoryEntry {
  return {
    timestamp: new Date(Date.UTC(2026, 0, 1, 0, index, 0)).toISOString(),
    source: 'local',
    note: `note ${index}`,
    trigger: 'manual',
    ...overrides,
  };
}

function makeRunningPomodoro(): PomodoroState {
  return {
    id: 'current',
    phase: 'focus',
    remainingMs: 60000,
    totalMs: 1500000,
    completedFocusCycles: 1,
    isRunning: true,
    isPaused: false,
    endsAt: 1893456000000,
    lastTickAt: 1893455940000,
  };
}

// Intentionally invalid fixtures: typed casts so raw IndexedDB writes below
// can bypass repository validation exactly like real-world corruption.
function corruptSettings(value: Record<string, unknown>): AppSettings {
  return value as unknown as AppSettings;
}
function corruptStreakDoc(value: Record<string, unknown>): StreakDoc {
  return value as unknown as StreakDoc;
}
function corruptWeather(value: Record<string, unknown>): WeatherCacheEntry {
  return value as unknown as WeatherCacheEntry;
}
function corruptAIEntry(value: Record<string, unknown>): AIHistoryEntry {
  return value as unknown as AIHistoryEntry;
}
function corruptAlarm(value: Record<string, unknown>): AlarmSchedule {
  return value as unknown as AlarmSchedule;
}

beforeEach(() => {
  factory = installIdbMock();
  storage = installLocalStorageMock();
  notices = [];
  unsubscribe = subscribeToStorageNotices((notice) => notices.push(notice));
});

afterEach(async () => {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  await closeStorageForTests();
});

describe('db bootstrap', () => {
  it('opens exactly the seven canonical stores with the 02 §4.1 keyPaths', async () => {
    await getDatabase();

    expect(STORE_NAMES).toEqual([
      'settings',
      'tasks',
      'streaks',
      'weatherCache',
      'aiHistory',
      'alarms',
      'pomodoro',
    ]);
    for (const name of STORE_NAMES) {
      expect(rawDb().objectStoreNames.contains(name)).toBe(true);
    }
    expect(rawDb().version).toBe(DB_VERSION);
    expect(rawStore('settings').keyPath).toBe(null);
    expect(rawStore('tasks').keyPath).toBe('id');
    expect(rawStore('streaks').keyPath).toBe('id');
    expect(rawStore('weatherCache').keyPath).toBe('city');
    expect(rawStore('aiHistory').keyPath).toBe('timestamp');
    expect(rawStore('alarms').keyPath).toBe('id');
    expect(rawStore('pomodoro').keyPath).toBe('id');
  });

  it('seeds exactly one alarm record per kind and nothing else in alarms', async () => {
    const map = await loadAlarmMap();

    expect(Object.keys(map).sort()).toEqual(['time-in', 'time-out']);
    expect(map['time-in']).toMatchObject({ enabled: false, time: '09:00' });
    expect(map['time-out']).toMatchObject({ enabled: false, time: '18:00' });
    expect([...rawStore('alarms').records.keys()].sort()).toEqual(['time-in', 'time-out']);
  });
});

describe('tasks store', () => {
  it('round-trips tasks and returns them ordered by the drag-reorder field', async () => {
    await saveTask(makeTask('c', 2));
    await saveTask(makeTask('a', 0, { completed: true, completedAt: '2026-12-29T01:00:00.000Z' }));
    await saveTask(makeTask('b', 1));

    const tasks = await listTasks();
    expect(tasks.map((task) => task.id)).toEqual(['a', 'b', 'c']);
    expect(tasks[0]).toMatchObject({ completed: true, completedAt: '2026-12-29T01:00:00.000Z' });

    await deleteTask('b');
    expect((await listTasks()).map((task) => task.id)).toEqual(['a', 'c']);

    await saveTasks([makeTask('d', 1)]);
    expect((await listTasks()).length).toBe(3);

    await clearTasks();
    expect(await listTasks()).toEqual([]);
  });

  it('rejects schema-invalid tasks before any write happens', async () => {
    await getDatabase();
    await expect(saveTask(makeTask('bad', 9))).rejects.toThrow();
    expect(rawStore('tasks').records.size).toBe(0);
    expect(notices).toEqual([]);
  });
});

describe('streaks store', () => {
  it('round-trips the single state doc plus per-date record docs', async () => {
    const state: StreakState = {
      currentStreak: 4,
      longestStreak: 9,
      lastCompletionDate: '2026-12-28',
      totalCompletions: 27,
    };
    const records: StreakRecord[] = [
      { date: '2026-12-27', completedTaskCount: 1 },
      { date: '2026-12-28', completedTaskCount: 3 },
    ];

    await saveStreakState(state);
    await saveStreakRecord(records[0]);
    await saveStreakRecord(records[1]);

    const snapshot = await loadStreaks();
    expect(snapshot.state).toEqual(state);
    expect(snapshot.records).toEqual(records);

    await clearStreaks();
    const cleared = await loadStreaks();
    expect(cleared.state).toEqual(createDefaultStreakState());
    expect(cleared.records).toEqual([]);
  });

  it('saveStreakSnapshot replaces both parts of the store atomically', async () => {
    const state: StreakState = { currentStreak: 2, longestStreak: 5, totalCompletions: 8 };
    await saveStreakSnapshot({ state, records: [{ date: '2026-12-01', completedTaskCount: 2 }] });

    const snapshot = await loadStreaks();
    expect(snapshot.state).toEqual(state);
    expect(snapshot.records).toEqual([{ date: '2026-12-01', completedTaskCount: 2 }]);
  });
});

describe('weatherCache store', () => {
  it('round-trips entries keyed by city', async () => {
    await saveWeatherCacheEntry(makeWeather('Manila', 30.5));
    await saveWeatherCache([makeWeather('Cebu', 29)]);

    const entries = await listWeatherCache();
    expect(entries.map((entry) => entry.city).sort()).toEqual(['Cebu', 'Manila']);
    expect(entries[0]).toEqual(makeWeather('Cebu', 29));

    await clearWeatherCache();
    expect(await listWeatherCache()).toEqual([]);
  });
});

describe('aiHistory store', () => {
  it('round-trips entries newest-first and trims to the 50-entry cap', async () => {
    const entries: AIHistoryEntry[] = [];
    for (let index = 0; index < 52; index += 1) entries.push(makeAIEntry(index));
    await saveAIHistory(entries);

    const listed = await listAIHistory();
    expect(listed.length).toBe(50);
    expect(listed[0]).toEqual(makeAIEntry(51));
    expect(listed.map((entry) => entry.note)).not.toContain('note 0');
    expect(listed.map((entry) => entry.note)).not.toContain('note 1');
    expect(rawStore('aiHistory').records.size).toBe(50);

    await saveAIHistoryEntry(makeAIEntry(999));
    expect((await listAIHistory())[0].note).toBe('note 999');

    await clearAIHistory();
    expect(await listAIHistory()).toEqual([]);
  });
});

describe('alarms store', () => {
  it('keeps one record per kind across repeated saves, persisting timer fields', async () => {
    await saveAlarm(makeAlarm('time-in', { nextFireTimestamp: 1893456000000 }));
    await saveAlarm(makeAlarm('time-in', { time: '08:00', snoozeUntil: 1893456030000 }));
    expect((await loadAlarmMap())['time-in']).toEqual(
      makeAlarm('time-in', { time: '08:00', snoozeUntil: 1893456030000 }),
    );

    await saveAlarms([
      makeAlarm('time-in', { snoozeUntil: 1893456030000 }),
      makeAlarm('time-out', { enabled: false, time: '22:15' }),
    ]);

    expect([...rawStore('alarms').records.keys()].sort()).toEqual(['time-in', 'time-out']);
    const map = await loadAlarmMap();
    expect(map['time-in']).toEqual(
      makeAlarm('time-in', { snoozeUntil: 1893456030000 }),
    );
    expect(map['time-out']).toEqual(makeAlarm('time-out', { enabled: false, time: '22:15' }));
    const listed = await listAlarms();
    expect(listed.length).toBe(2);
  });

  it('rejects schema-invalid alarms before any write happens', async () => {
    await getDatabase();
    await expect(
      saveAlarm(makeAlarm('time-in', { volume: 4 })),
    ).rejects.toThrow();
    expect(rawStore('alarms').records.get('time-in')).toMatchObject({ time: '09:00' });
  });
});

describe('pomodoro store', () => {
  it('persists the single current record across database reopenings with full fidelity', async () => {
    await savePomodoro(makeRunningPomodoro());
    await closeStorageForTests();

    const loaded = await loadPomodoro();
    expect(loaded).toEqual(makeRunningPomodoro());
    expect([...rawStore('pomodoro').records.keys()]).toEqual(['current']);

    await clearPomodoro();
    await closeStorageForTests();
    expect(await loadPomodoro()).toEqual(createDefaultPomodoro());
  });

  it('rejects schema-invalid pomodoro state before any write happens', async () => {
    await getDatabase();
    await expect(savePomodoro({ ...makeRunningPomodoro(), remainingMs: -1 })).rejects.toThrow();
    expect(rawStore('pomodoro').records.size).toBe(0);
  });
});

describe('settings store', () => {
  it('round-trips settings, keeping aiApiKey canonical and mirroring redacted', async () => {
    await saveSettings(makeSettings({ theme: 'light', aiApiKey: 'mirror-check' }));

    const loaded = await loadSettings();
    expect(loaded.theme).toBe('light');
    expect(loaded.aiApiKey).toBe('mirror-check');

    const raw = storage.getItem(SETTINGS_MIRROR_KEY);
    expect(typeof raw).toBe('string');
    const mirrored = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(mirrored.theme).toBe('light');
    expect('aiApiKey' in mirrored).toBe(false);
    expect(raw ?? '').not.toContain('mirror-check');
  });

  it('rejects schema-invalid settings before any write happens', async () => {
    await getDatabase();
    await expect(
      saveSettings(makeSettings({ pomodoroFocusMinutes: 999 })),
    ).rejects.toThrow();
    expect(rawStore('settings').records.size).toBe(0);
    expect(storage.getItem(SETTINGS_MIRROR_KEY)).toBe(null);
  });
});

describe('corruption handling (02 §4.4)', () => {
  it('resets corrupt settings, backs up redacted raw JSON, and emits a notice', async () => {
    const db = await getDatabase();
    await db.put('settings', corruptSettings({ version: 2, theme: 'suspicious', aiApiKey: 'leak-check' }), SETTINGS_KEY);

    const loaded = await loadSettings();
    expect(loaded).toEqual({
      ...createDefaultSettings(),
      updatedAt: expect.any(String),
    });

    const keys = backupKeysFor('settings');
    expect(keys.length).toBe(1);
    const backup = JSON.parse(storage.getItem(keys[0] ?? '') ?? '{}') as Record<string, unknown>;
    expect(backup.theme).toBe('suspicious');
    expect('aiApiKey' in backup).toBe(false);
    expect(storage.getItem(keys[0] ?? '') ?? '').not.toContain('leak-check');
    expect(notices).toContainEqual({
      kind: 'corrupt',
      store: 'settings',
      message: 'Stored settings data was invalid and has been reset; a raw backup was kept.',
    });
    expect(rawStore('settings').records.get(SETTINGS_KEY)).toEqual(loaded);
  });

  it('clears corrupt tasks back to empty with a backup and notice', async () => {
    await saveTask(makeTask('a', 0));
    const db = await getDatabase();
    await db.put('tasks', makeTask('bad', 1, { text: '' }));

    expect(await listTasks()).toEqual([]);
    expect(rawStore('tasks').records.size).toBe(0);
    expect(backupKeysFor('tasks').length).toBe(1);
    expect(notices).toContainEqual(expect.objectContaining({ kind: 'corrupt', store: 'tasks' }));
  });

  it('resets corrupt streak docs to the default state doc with a backup', async () => {
    await saveStreakState({ currentStreak: 3, longestStreak: 3, totalCompletions: 3 });
    const db = await getDatabase();
    await db.put('streaks', corruptStreakDoc({ id: 'state', state: { currentStreak: 'many' } }));

    const snapshot = await loadStreaks();
    expect(snapshot.state).toEqual(createDefaultStreakState());
    expect(snapshot.records).toEqual([]);
    expect([...rawStore('streaks').records.keys()]).toEqual(['state']);
    expect(rawStore('streaks').records.get('state')).toEqual({
      id: 'state',
      state: createDefaultStreakState(),
    });
    expect(backupKeysFor('streaks').length).toBe(1);
    expect(notices).toContainEqual(expect.objectContaining({ kind: 'corrupt', store: 'streaks' }));
  });

  it('clears corrupt weather cache entries with a backup and notice', async () => {
    await saveWeatherCacheEntry(makeWeather('Manila', 30.5));
    const db = await getDatabase();
    await db.put('weatherCache', corruptWeather({ ...makeWeather('Cebu', 29), temperature: 'hot' }));

    expect(await listWeatherCache()).toEqual([]);
    expect(rawStore('weatherCache').records.size).toBe(0);
    expect(backupKeysFor('weatherCache').length).toBe(1);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'corrupt', store: 'weatherCache' }),
    );
  });

  it('clears corrupt ai history with a backup and notice', async () => {
    await saveAIHistoryEntry(makeAIEntry(1));
    const db = await getDatabase();
    await db.put('aiHistory', corruptAIEntry({ ...makeAIEntry(2), source: 'nowhere' }));

    expect(await listAIHistory()).toEqual([]);
    expect(rawStore('aiHistory').records.size).toBe(0);
    expect(backupKeysFor('aiHistory').length).toBe(1);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'corrupt', store: 'aiHistory' }),
    );
  });

  it('re-seeds default alarms when alarm records are corrupt', async () => {
    await saveAlarm(makeAlarm('time-out', { time: '22:00' }));
    const db = await getDatabase();
    await db.put('alarms', corruptAlarm({ id: 'time-in', enabled: 'yes', time: '07:30' }));

    const listed = await listAlarms();
    expect(listed.sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual([
      { id: 'time-in', enabled: false, time: '09:00', soundEnabled: true, volume: 0.8 },
      { id: 'time-out', enabled: false, time: '18:00', soundEnabled: true, volume: 0.8 },
    ]);
    expect(backupKeysFor('alarms').length).toBe(1);
    expect(notices).toContainEqual(expect.objectContaining({ kind: 'corrupt', store: 'alarms' }));
  });

  it('loadAlarmMap resets only the corrupt alarm kind and keeps the healthy one', async () => {
    await saveAlarm(makeAlarm('time-out', { time: '22:00' }));
    const db = await getDatabase();
    await db.put('alarms', corruptAlarm({ id: 'time-in', enabled: 'yes', time: '07:30' }));

    const map = await loadAlarmMap();
    expect(map['time-in']).toEqual({ id: 'time-in', enabled: false, time: '09:00', soundEnabled: true, volume: 0.8 });
    expect(map['time-out']).toEqual(makeAlarm('time-out', { time: '22:00' }));
    expect(backupKeysFor('alarms').length).toBe(1);
    expect(notices).toContainEqual(expect.objectContaining({ kind: 'corrupt', store: 'alarms' }));
  });

  it('resets a corrupt pomodoro record to defaults with a backup and notice', async () => {
    await savePomodoro(makeRunningPomodoro());
    const db = await getDatabase();
    await db.put('pomodoro', { ...makeRunningPomodoro(), completedFocusCycles: 9 });

    expect(await loadPomodoro()).toEqual(createDefaultPomodoro());
    expect(rawStore('pomodoro').records.get('current')).toEqual(createDefaultPomodoro());
    expect(backupKeysFor('pomodoro').length).toBe(1);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'corrupt', store: 'pomodoro' }),
    );
  });

  it('never writes a settings backup for unparseable raw payloads', () => {
    backupCorruptStore('settings', '{not-json-at-all');
    backupCorruptStore('settings', '[]');
    backupCorruptStore('settings', null);
    expect(backupKeysFor('settings')).toEqual([]);
  });

  it('redacts aiApiKey from non-settings corruption backups too', () => {
    backupCorruptStore('pomodoro', { id: 'current', aiApiKey: 'leak-check', phase: 'focus' });
    const keys = backupKeysFor('pomodoro');
    expect(keys.length).toBe(1);
    expect(storage.getItem(keys[0] ?? '') ?? '').not.toContain('leak-check');
  });
});

describe('quota handling', () => {
  it('reports guarded writes as failed without throwing on QuotaExceededError', async () => {
    await saveTask(makeTask('a', 0));
    rawStore('tasks').quota.failNextWrites = 1;

    const result = await saveTask(makeTask('b', 1));
    expect(result).toEqual({ ok: false });
    expect(rawStore('tasks').records.size).toBe(1);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'data-loss', store: 'tasks' }),
    );
  });

  it('falls back to the localStorage settings slot when IndexedDB is full', async () => {
    await getDatabase();
    rawStore('settings').quota.failNextWrites = 1;

    const result = await saveSettings(makeSettings({ theme: 'light', aiApiKey: 'quota-check' }));
    expect(result).toEqual({ ok: true });

    const raw = storage.getItem(SETTINGS_QUOTA_FALLBACK_KEY);
    expect(typeof raw).toBe('string');
    const fallback = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(fallback.theme).toBe('light');
    expect('aiApiKey' in fallback).toBe(false);
    expect(raw ?? '').not.toContain('quota-check');
    expect(storage.getItem(SETTINGS_MIRROR_KEY)).toBe(null);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'data-loss', store: 'settings' }),
    );
  });

  it('reports data loss when the localStorage write itself exceeds quota', async () => {
    const throwing = {
      setItem: (): void => {
        const error = new Error('full');
        error.name = 'QuotaExceededError';
        throw error;
      },
      getItem: (): string | null => null,
    };
    (globalThis as unknown as { localStorage: Storage }).localStorage =
      throwing as unknown as Storage;

    expect(writeLocalStorageSafely('any-key', 'any-value')).toBe(false);
    expect(notices).toContainEqual(
      expect.objectContaining({ kind: 'data-loss', store: 'settings' }),
    );
  });
});

describe('v1 → v2 migration (02 §4.3/§4.4)', () => {
  it('upserts both alarm records from legacy settings and strips v1 alarm fields on open', async () => {
    const db = await getDatabase();
    const legacy = {
      ...makeSettings({ aiApiKey: 'legacy-check' }),
      version: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
      timeInEnabled: true,
      timeInTime: '07:30',
      timeOutEnabled: false,
      timeOutTime: '20:45',
      alarmSoundEnabled: true,
      alarmVolume: 0.35,
    };
    await db.put('settings', legacy, SETTINGS_KEY);
    await closeStorageForTests();

    const migratedSettings = await loadSettings();
    expect(migratedSettings.version).toBe(2);
    expect(migratedSettings.aiApiKey).toBe('legacy-check');

    const storedSettings = rawStore('settings').records.get(SETTINGS_KEY) as Record<string, unknown>;
    expect(storedSettings.version).toBe(2);
    for (const field of [
      'timeInEnabled',
      'timeInTime',
      'timeOutEnabled',
      'timeOutTime',
      'alarmSoundEnabled',
      'alarmVolume',
    ]) {
      expect(field in storedSettings).toBe(false);
    }

    const map = await loadAlarmMap();
    expect(map['time-in']).toEqual({
      id: 'time-in',
      enabled: true,
      time: '07:30',
      soundEnabled: true,
      volume: 0.35,
    });
    expect(map['time-out']).toEqual({
      id: 'time-out',
      enabled: false,
      time: '20:45',
      soundEnabled: true,
      volume: 0.35,
    });

    // Re-running the migration over an already-migrated record is a no-op.
    await closeStorageForTests();
    const again = await loadSettings();
    expect(again).toEqual(migratedSettings);
    expect((await loadAlarmMap())['time-in']).toEqual(map['time-in']);
  });

  it('re-derives legacy alarms even when the settings record is alarm-free but versioned v1', async () => {
    const db = await getDatabase();
    await db.put(
      'settings',
      { ...makeSettings(), version: 1, updatedAt: '2026-01-01T00:00:00.000Z' },
      SETTINGS_KEY,
    );
    await closeStorageForTests();

    const map = await loadAlarmMap();
    expect(map['time-in']).toEqual({ id: 'time-in', enabled: false, time: '09:00', soundEnabled: true, volume: 0.8 });
    expect((await loadSettings()).version).toBe(2);
  });
});
