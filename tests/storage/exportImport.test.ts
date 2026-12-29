// tests/storage/exportImport.test.ts — T-02 acceptance coverage for US-09
// JSON export/import across all seven canonical stores (02 §4.1/§4.4):
// filename format, aiApiKey redaction by default vs opt-in, Zod validation gate
// leaving data untouched on errors, merge vs replace modes, and 100% round-trip.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DB_NAME,
  closeStorageForTests,
  listAIHistory,
  listTasks,
  listWeatherCache,
  loadAlarmMap,
  loadPomodoro,
  loadSettings,
  loadStreaks,
  saveAIHistory,
  saveAlarm,
  savePomodoro,
  saveSettings,
  saveStreakSnapshot,
  saveTasks,
  saveWeatherCache,
} from '../../src/storage/db';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFilename,
  exportBackup,
  importBackup,
  parseBackupDocument,
} from '../../src/storage/exportImport';
import {
  createDefaultSettings,
  type AIHistoryEntry,
  type AlarmSchedule,
  type AppSettings,
  type PomodoroState,
  type Task,
  type WeatherCacheEntry,
} from '../../src/types/index';
import { installIdbMock, type FakeIndexedDB } from './helpers/idbMock';
import { installLocalStorageMock } from './helpers/localStorageMock';

let factory: FakeIndexedDB;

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

function makeWeather(city: string, temperature: number): WeatherCacheEntry {
  return {
    city,
    latitude: 14.5995,
    longitude: 120.9842,
    temperature,
    feelsLike: temperature + 1,
    weatherCode: 1,
    weatherDescription: 'Mainly clear',
    windSpeed: 5,
    humidity: 60,
    fetchedAt: '2026-12-29T08:00:00.000Z',
    expiresAt: '2026-12-29T08:10:00.000Z',
  };
}

function makeAIEntry(minute: number, note = `note ${minute}`): AIHistoryEntry {
  return {
    timestamp: new Date(Date.UTC(2026, 11, 29, 8, minute, 0)).toISOString(),
    source: 'local',
    note,
    trigger: 'manual',
  };
}

function makePomodoro(overrides: Partial<PomodoroState> = {}): PomodoroState {
  return {
    id: 'current',
    phase: 'focus',
    remainingMs: 120000,
    totalMs: 1500000,
    completedFocusCycles: 2,
    isRunning: true,
    isPaused: false,
    endsAt: 1893456000000,
    lastTickAt: 1893455880000,
    ...overrides,
  };
}

function makeAlarm(id: 'time-in' | 'time-out', overrides: Partial<AlarmSchedule> = {}): AlarmSchedule {
  return {
    id,
    enabled: true,
    time: id === 'time-in' ? '07:45' : '18:30',
    soundEnabled: true,
    volume: 0.65,
    ...overrides,
  };
}

async function seedFullDataset(apiKey?: string): Promise<void> {
  await saveSettings(makeSettings({ theme: 'light', weatherCity: 'Cebu', aiApiKey: apiKey }));
  await saveTasks([
    makeTask('t1', 0, { completed: true, completedAt: '2026-12-29T01:00:00.000Z' }),
    makeTask('t2', 1),
  ]);
  await saveStreakSnapshot({
    state: {
      currentStreak: 5,
      longestStreak: 12,
      lastCompletionDate: '2026-12-29',
      totalCompletions: 31,
    },
    records: [
      { date: '2026-12-28', completedTaskCount: 2 },
      { date: '2026-12-29', completedTaskCount: 1 },
    ],
  });
  await saveWeatherCache([makeWeather('Cebu', 31)]);
  await saveAIHistory([makeAIEntry(1, 'first'), makeAIEntry(2, 'second')]);
  await saveAlarm(makeAlarm('time-in', { snoozeUntil: 1893456030000 }));
  await saveAlarm(makeAlarm('time-out', { enabled: false }));
  await savePomodoro(makePomodoro());
}

beforeEach(() => {
  factory = installIdbMock();
  installLocalStorageMock();
});

afterEach(async () => {
  await closeStorageForTests();
});

describe('backupFilename', () => {
  it('formats the US-09 backup filename with zero-padded month and day', () => {
    const date = new Date(2026, 0, 5, 12, 0, 0);
    expect(backupFilename(date)).toBe('accountability-partner-backup-2026-01-05.json');
  });
});

describe('exportBackup', () => {
  it('exports all seven stores and redacts aiApiKey by default', async () => {
    await seedFullDataset('export-secret');

    const doc = await exportBackup();
    expect(doc.format).toBe(BACKUP_FORMAT);
    expect(doc.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(Date.parse(doc.exportedAt)).not.toBeNaN();
    expect(doc.aiApiKeyRedacted).toBe(true);
    expect('aiApiKey' in doc.settings).toBe(false);
    expect(doc.tasks.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(doc.streaks.state.currentStreak).toBe(5);
    expect(doc.streaks.records.length).toBe(2);
    expect(doc.weatherCache.map((w) => w.city)).toEqual(['Cebu']);
    expect(doc.aiHistory.length).toBe(2);
    expect(doc.pomodoro.phase).toBe('focus');
    expect(doc.alarms.length).toBe(2);

    // Live DB retains aiApiKey.
    expect((await loadSettings()).aiApiKey).toBe('export-secret');
  });

  it('includes aiApiKey only when includeApiKey is explicitly true', async () => {
    await seedFullDataset('opt-in-key');

    const doc = await exportBackup({ includeApiKey: true });
    expect(doc.aiApiKeyRedacted).toBe(false);
    expect(doc.settings.aiApiKey).toBe('opt-in-key');
  });
});

describe('parseBackupDocument', () => {
  it('returns detailed Zod error paths when validation fails', async () => {
    await seedFullDataset();
    const doc = await exportBackup();

    const badFormat = parseBackupDocument({ ...doc, format: 'wrong' });
    expect('errors' in badFormat && badFormat.ok).toBe(false);
    if ('errors' in badFormat) {
      expect(badFormat.errors.some((e) => e.startsWith('format:'))).toBe(true);
    }

    const badPomodoro = parseBackupDocument({
      ...doc,
      pomodoro: { ...doc.pomodoro, remainingMs: -5 },
    });
    expect('errors' in badPomodoro && badPomodoro.ok).toBe(false);
    if ('errors' in badPomodoro) {
      expect(badPomodoro.errors.some((e) => e.includes('pomodoro.remainingMs'))).toBe(true);
    }

    const nonObject = parseBackupDocument('not-an-object');
    expect('errors' in nonObject && nonObject.ok).toBe(false);
  });
});

describe('importBackup', () => {
  it('leaves every existing store untouched when the backup fails validation', async () => {
    await seedFullDataset('keep-me');
    const valid = await exportBackup();

    const result = await importBackup(
      { ...valid, tasks: [{ id: 'bad', text: '', completed: false, createdAt: 'nope', order: 9 }] },
      { mode: 'replace' },
    );
    expect(result.ok).toBe(false);

    expect((await loadSettings()).weatherCity).toBe('Cebu');
    expect((await loadSettings()).aiApiKey).toBe('keep-me');
    expect((await listTasks()).map((t) => t.id)).toEqual(['t1', 't2']);
    expect((await loadPomodoro()).completedFocusCycles).toBe(2);
  });

  it('replace mode clears prior records and round-trips all seven entities', async () => {
    await seedFullDataset('roundtrip-key');
    const exported = await exportBackup({ includeApiKey: true });

    // Simulate a clean browser profile with different pre-existing data.
    await closeStorageForTests();
    factory.databases.delete(DB_NAME);
    await saveSettings(makeSettings({ theme: 'dark', weatherCity: 'Davao' }));
    await saveTasks([makeTask('old', 0)]);
    await saveWeatherCache([makeWeather('Davao', 33)]);
    await saveAIHistory([makeAIEntry(0, 'old note')]);

    const imported = await importBackup(exported, { mode: 'replace' });
    expect(imported).toEqual({
      ok: true,
      mode: 'replace',
      applied: {
        settings: true,
        tasks: 2,
        streakRecords: 2,
        weatherCache: 1,
        aiHistory: 2,
        alarms: 2,
        pomodoro: true,
      },
    });

    expect(await loadSettings()).toEqual(exported.settings);
    expect(await listTasks()).toEqual(exported.tasks);
    expect(await loadStreaks()).toEqual(exported.streaks);
    expect(await listWeatherCache()).toEqual(exported.weatherCache);
    expect(await listAIHistory()).toEqual(exported.aiHistory);
    expect(await loadPomodoro()).toEqual(exported.pomodoro);
    const alarms = await loadAlarmMap();
    expect(alarms['time-in']).toEqual(exported.alarms.find((a) => a.id === 'time-in'));
    expect(alarms['time-out']).toEqual(exported.alarms.find((a) => a.id === 'time-out'));
  });

  it('merge mode unions per entity key and preserves live aiApiKey over redacted or older keys', async () => {
    await seedFullDataset('live-key');
    const backup = await exportBackup(); // redacted

    // Update live state before merging a modified backup.
    await saveTasks([makeTask('t1', 0, { text: 'old t1' }), makeTask('live-only', 2)]);
    await saveWeatherCache([makeWeather('Manila', 29)]);
    await saveAIHistory([makeAIEntry(3, 'live newest')]);

    const incoming = {
      ...backup,
      settings: { ...backup.settings, aiApiKey: 'backup-key', weatherCity: 'Baguio' },
      tasks: [makeTask('t1', 0, { text: 'updated t1' }), makeTask('t2', 1)],
      streaks: {
        state: { ...backup.streaks.state, totalCompletions: 40 },
        records: [{ date: '2026-12-30', completedTaskCount: 3 }],
      },
      weatherCache: [makeWeather('Cebu', 31)],
      aiHistory: [makeAIEntry(1, 'first'), makeAIEntry(2, 'second')],
    };

    const result = await importBackup(incoming, { mode: 'merge' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.applied.tasks).toBe(3);
      expect(result.applied.weatherCache).toBe(2);
      expect(result.applied.streakRecords).toBe(3);
      expect(result.applied.aiHistory).toBe(3);
    }

    const settings = await loadSettings();
    expect(settings.weatherCity).toBe('Baguio');
    expect(settings.aiApiKey).toBe('live-key');

    const tasks = await listTasks();
    expect(tasks.map((t) => `${t.id}:${t.text}`)).toEqual([
      't1:updated t1',
      't2:task t2',
      'live-only:task live-only',
    ]);
    expect((await listWeatherCache()).map((w) => w.city)).toEqual(['Cebu', 'Manila']);
    expect((await listAIHistory()).map((e) => e.note)).toEqual([
      'live newest',
      'second',
      'first',
    ]);
  });

  it('caps aiHistory at 50 entries on import', async () => {
    await seedFullDataset();
    const base = await exportBackup();
    const manyNotes: AIHistoryEntry[] = [];
    for (let i = 0; i < 60; i += 1) {
      manyNotes.push({
        timestamp: new Date(Date.UTC(2026, 0, 1, 0, i, 0)).toISOString(),
        source: 'offline',
        note: `entry ${i}`,
        trigger: 'scheduled',
      });
    }

    const result = await importBackup({ ...base, aiHistory: manyNotes }, { mode: 'replace' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.applied.aiHistory).toBe(50);

    const stored = await listAIHistory();
    expect(stored.length).toBe(50);
    expect(stored[0].note).toBe('entry 59');
  });
});
