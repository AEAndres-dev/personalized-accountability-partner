// tests/storage/validate.test.ts — Zod 4.6.7 schema coverage for every
// persisted entity (02 §4.4: Zod only, strict objects, src/types as the
// single source of truth), plus redaction and mirror decoding helpers.

import { describe, expect, it } from 'vitest';
import {
  AI_HISTORY_CAP,
  entityTypeCompatibility,
  redactSettings,
  safeParseSettingsMirror,
  describeZodIssues,
  settingsSchema,
  taskSchema,
  streakDocSchema,
  streakRecordSchema,
  streakStateSchema,
  weatherCacheEntrySchema,
  aiHistoryEntrySchema,
  alarmSchema,
  pomodoroSchema,
  validateSettings,
  validateTask,
} from '../../src/storage/validate';
import {
  createDefaultSettings,
  type Task,
  type WeatherCacheEntry,
  type PomodoroState,
  type AIHistoryEntry,
  type AlarmSchedule,
  type StreakRecord,
  type StreakState,
} from '../../src/types/index';

function validTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'a7f2',
    text: 'ship T-02',
    completed: false,
    createdAt: '2026-12-29T00:00:00.000Z',
    order: 0,
    ...overrides,
  };
}

function validWeather(overrides: Partial<WeatherCacheEntry> = {}): WeatherCacheEntry {
  return {
    city: 'Manila',
    latitude: 14.5995,
    longitude: 120.9842,
    temperature: 30.5,
    feelsLike: 32,
    weatherCode: 1,
    weatherDescription: 'Mainly clear',
    windSpeed: 5.2,
    humidity: 60,
    fetchedAt: '2026-12-29T08:00:00.000Z',
    expiresAt: '2026-12-29T08:10:00.000Z',
    ...overrides,
  };
}

function validAIEntry(overrides: Partial<AIHistoryEntry> = {}): AIHistoryEntry {
  return {
    timestamp: '2026-12-29T08:00:00.000Z',
    source: 'local',
    note: 'keep going',
    trigger: 'manual',
    ...overrides,
  };
}

function validAlarm(overrides: Partial<AlarmSchedule> = {}): AlarmSchedule {
  return { id: 'time-in', enabled: true, time: '07:30', soundEnabled: true, volume: 0.4, ...overrides };
}

function validPomodoro(overrides: Partial<PomodoroState> = {}): PomodoroState {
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
    ...overrides,
  };
}

describe('settings schema', () => {
  it('accepts the canonical defaults and keeps them intact', () => {
    const defaults = createDefaultSettings();
    expect(validateSettings(defaults)).toEqual(defaults);
    expect(settingsSchema.parse(defaults)).toEqual(defaults);
  });

  it('accepts optional weather coordinates and the AI fields it governs', () => {
    const parsed = settingsSchema.parse({
      ...createDefaultSettings(),
      weatherLatitude: 14.5,
      weatherLongitude: 120.9,
      aiEndpoint: 'http://localhost:11434/v1',
      aiModel: 'gpt-oss:20b',
      aiApiKey: 'schema-check',
    });
    expect(parsed.weatherLatitude).toBe(14.5);
    expect(parsed.aiModel).toBe('gpt-oss:20b');
    expect(parsed.aiApiKey).toBe('schema-check');
  });

  it('rejects out-of-range pomodoro minutes and bad themes', () => {
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), pomodoroFocusMinutes: 0 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), pomodoroFocusMinutes: 241 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), theme: 'neon' }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), aiCheckinIntervalMinutes: -1 }).success).toBe(false);
  });

  it('is strict: unknown keys — including v1 alarm fields — are corruption', () => {
    expect(
      settingsSchema.safeParse({ ...createDefaultSettings(), timeInEnabled: true }).success,
    ).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), surprise: 1 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), version: 1 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...createDefaultSettings(), updatedAt: 'yesterday' }).success).toBe(false);
  });
});

describe('task schema', () => {
  it('accepts valid tasks including the completed transition', () => {
    const completed = validTask({ completed: true, completedAt: '2026-12-29T01:00:00.000Z' });
    expect(validateTask(completed)).toEqual(completed);
  });

  it('rejects empty text, out-of-range order, and unknown keys', () => {
    expect(taskSchema.safeParse(validTask({ text: '' })).success).toBe(false);
    expect(taskSchema.safeParse(validTask({ text: 'x'.repeat(201) })).success).toBe(false);
    expect(taskSchema.safeParse(validTask({ order: 3 })).success).toBe(false);
    expect(taskSchema.safeParse({ ...validTask(), extra: true }).success).toBe(false);
    expect(taskSchema.safeParse(validTask({ completedAt: 'soon' })).success).toBe(false);
  });
});

describe('streak schemas', () => {
  it('validates state and per-date records with their bounds', () => {
    const state: StreakState = { currentStreak: 2, longestStreak: 7, lastCompletionDate: '2026-12-28', totalCompletions: 11 };
    const record: StreakRecord = { date: '2026-12-28', completedTaskCount: 3 };
    expect(streakStateSchema.parse(state)).toEqual(state);
    expect(streakRecordSchema.parse(record)).toEqual(record);
    expect(streakStateSchema.safeParse({ ...state, currentStreak: -1 }).success).toBe(false);
    expect(streakRecordSchema.safeParse({ date: '28-12-2026', completedTaskCount: 1 }).success).toBe(false);
    expect(streakRecordSchema.safeParse({ date: '2026-12-28', completedTaskCount: 4 }).success).toBe(false);
  });

  it('validates the streaks store doc union: state doc and record docs only', () => {
    expect(streakDocSchema.safeParse({ id: 'state', state: { currentStreak: 0, longestStreak: 0, totalCompletions: 0 } }).success).toBe(true);
    expect(
      streakDocSchema.safeParse({ id: 'record:2026-12-28', record: { date: '2026-12-28', completedTaskCount: 1 } }).success,
    ).toBe(true);
    expect(streakDocSchema.safeParse({ id: 'other', state: { currentStreak: 0, longestStreak: 0, totalCompletions: 0 } }).success).toBe(false);
    expect(
      streakDocSchema.safeParse({ id: 'record:bad-date', record: { date: 'nope', completedTaskCount: 1 } }).success,
    ).toBe(false);
  });
});

describe('weather schema', () => {
  it('accepts valid entries and rejects malformed ones', () => {
    expect(weatherCacheEntrySchema.parse(validWeather())).toEqual(validWeather());
    expect(weatherCacheEntrySchema.safeParse({ ...validWeather(), temperature: 'hot' }).success).toBe(false);
    expect(weatherCacheEntrySchema.safeParse(validWeather({ weatherCode: 1.5 })).success).toBe(false);
    expect(weatherCacheEntrySchema.safeParse(validWeather({ expiresAt: 'later' })).success).toBe(false);
    expect(weatherCacheEntrySchema.safeParse(validWeather({ city: '' })).success).toBe(false);
  });
});

describe('ai history schema', () => {
  it('caps history at 50 entries and pins the enum fields', () => {
    expect(AI_HISTORY_CAP).toBe(50);
    expect(aiHistoryEntrySchema.parse(validAIEntry())).toEqual(validAIEntry());
    expect(aiHistoryEntrySchema.safeParse({ ...validAIEntry(), source: 'remote' }).success).toBe(false);
    expect(aiHistoryEntrySchema.safeParse({ ...validAIEntry(), trigger: 'whim' }).success).toBe(false);
    expect(aiHistoryEntrySchema.safeParse(validAIEntry({ timestamp: 'once' })).success).toBe(false);
    expect(aiHistoryEntrySchema.safeParse(validAIEntry({ note: '' })).success).toBe(false);
  });
});

describe('alarm schema', () => {
  it('accepts per-kind ids and timer fields within bounds', () => {
    expect(alarmSchema.parse(validAlarm())).toEqual(validAlarm());
    const withTimers = validAlarm({ nextFireTimestamp: 1893456000000, lastFiredAt: 1893455940000, snoozeUntil: 1893456030000 });
    expect(alarmSchema.parse(withTimers)).toEqual(withTimers);
    expect(alarmSchema.parse(validAlarm({ id: 'time-out' })).id).toBe('time-out');
  });

  it('rejects foreign ids, bad clock times, and out-of-range volume', () => {
    expect(alarmSchema.safeParse(validAlarm({ id: 'snooze' })).success).toBe(false);
    expect(alarmSchema.safeParse(validAlarm({ time: '7:30' })).success).toBe(false);
    expect(alarmSchema.safeParse(validAlarm({ time: '24:00' })).success).toBe(false);
    expect(alarmSchema.safeParse(validAlarm({ volume: 1.1 })).success).toBe(false);
    expect(alarmSchema.safeParse(validAlarm({ volume: -0.1 })).success).toBe(false);
    expect(alarmSchema.safeParse({ ...validAlarm(), enabled: 'yes' }).success).toBe(false);
  });
});

describe('pomodoro schema', () => {
  it('accepts the single current record with optional epoch fields and idle zero durations', () => {
    expect(pomodoroSchema.parse(validPomodoro())).toEqual(validPomodoro());
    expect(
      pomodoroSchema.parse({
        id: 'current',
        phase: 'idle',
        remainingMs: 0,
        totalMs: 0,
        completedFocusCycles: 0,
        isRunning: false,
        isPaused: false,
      }),
    ).toMatchObject({ phase: 'idle', totalMs: 0 });
    expect(pomodoroSchema.safeParse({ ...validPomodoro(), id: 'other' }).success).toBe(false);
  });

  it('rejects negative durations and cycle counts beyond the long-break reset', () => {
    expect(pomodoroSchema.safeParse(validPomodoro({ remainingMs: -1 })).success).toBe(false);
    expect(pomodoroSchema.safeParse(validPomodoro({ totalMs: 0 })).success).toBe(false);
    expect(pomodoroSchema.safeParse(validPomodoro({ completedFocusCycles: 4 })).success).toBe(false);
    expect(pomodoroSchema.safeParse(validPomodoro({ completedFocusCycles: 1.5 })).success).toBe(false);
    expect(pomodoroSchema.safeParse({ ...validPomodoro(), phase: 'pause' }).success).toBe(false);
  });
});

describe('entityTypeCompatibility bridge', () => {
  it('maps every Zod record onto its canonical src/types interface', () => {
    expect(entityTypeCompatibility.settings(createDefaultSettings() as unknown as Parameters<typeof entityTypeCompatibility.settings>[0])).toBeDefined();
    expect(entityTypeCompatibility.task(validTask())).toEqual(validTask());
    expect(entityTypeCompatibility.alarm(validAlarm() as unknown as Parameters<typeof entityTypeCompatibility.alarm>[0])).toEqual(validAlarm());
    expect(entityTypeCompatibility.pomodoro(validPomodoro())).toEqual(validPomodoro());
    expect(entityTypeCompatibility.weatherCache(validWeather())).toEqual(validWeather());
    expect(entityTypeCompatibility.aiHistory(validAIEntry())).toEqual(validAIEntry());
    expect(entityTypeCompatibility.streakState({ currentStreak: 1, longestStreak: 1, totalCompletions: 1 })).toEqual({
      currentStreak: 1,
      longestStreak: 1,
      totalCompletions: 1,
    });
    expect(entityTypeCompatibility.streakRecord({ date: '2026-12-28', completedTaskCount: 2 })).toEqual({
      date: '2026-12-28',
      completedTaskCount: 2,
    });
  });
});

describe('settings redaction and mirror decoding', () => {
  it('redactSettings strips aiApiKey without touching anything else', () => {
    const input = createDefaultSettings();
    input.aiApiKey = 'redact-check';
    const redacted = redactSettings(input);
    expect(redacted.aiApiKey).toBeUndefined();
    expect('aiApiKey' in redacted).toBe(false);
    expect(redacted.theme).toBe(input.theme);
    expect(input.aiApiKey).toBe('redact-check');
  });

  it('safeParseSettingsMirror accepts valid payloads and nulls anything else', () => {
    const withKey = createDefaultSettings();
    withKey.aiApiKey = 'mirror-check';
    const decoded = safeParseSettingsMirror(JSON.stringify(withKey));
    expect(decoded?.aiApiKey).toBe('mirror-check');
    expect(safeParseSettingsMirror(JSON.stringify(createDefaultSettings()))?.theme).toBe('dark');
    expect(safeParseSettingsMirror('not json')).toBe(null);
    expect(safeParseSettingsMirror('')).toBe(null);
    expect(
      safeParseSettingsMirror(JSON.stringify({ ...createDefaultSettings(), theme: 'neon' })),
    ).toBe(null);
    expect(
      safeParseSettingsMirror(JSON.stringify({ ...createDefaultSettings(), timeInEnabled: true })),
    ).toBe(null);
  });

  it('describeZodIssues renders Zod failures and degrades gracefully', () => {
    const failed = settingsSchema.safeParse({ nope: true });
    expect(failed.success).toBe(false);
    const issues = failed.success ? [] : describeZodIssues(failed.error);
    expect(issues.length).toBeGreaterThan(0);
    expect(String(issues[0])).toContain(':');
    expect(describeZodIssues(new Error('plain'))).toEqual(['unrecognized validation failure']);
    expect(describeZodIssues(null)).toEqual(['unrecognized validation failure']);
  });
});
