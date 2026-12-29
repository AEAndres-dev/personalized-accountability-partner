// src/storage/validate.ts — Zod 4.6.7-only schemas for every persisted store
// (02 §4.4: validation is Zod, never typebox). Schemas mirror src/types/index.ts
// (the single source of truth) and are strict: schema mismatch is corruption.

import { z } from 'zod';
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

const isoTimestamp = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'must be an ISO-8601 timestamp');
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:mm');

export const ALARM_IDS = ['time-in', 'time-out'] as const;
export type AlarmId = (typeof ALARM_IDS)[number];

export function isAlarmId(value: string): value is AlarmId {
  return (ALARM_IDS as readonly string[]).includes(value);
}

export const settingsSchema = z.strictObject({
  timezone: z.string().min(1),
  useSystemTimezone: z.boolean(),
  theme: z.enum(['dark', 'light', 'system']),
  pomodoroFocusMinutes: z.number().int().min(1).max(240),
  pomodoroShortBreakMinutes: z.number().int().min(1).max(90),
  pomodoroLongBreakMinutes: z.number().int().min(1).max(180),
  pomodoroAutoStartBreaks: z.boolean(),
  pomodoroAutoStartFocus: z.boolean(),
  weatherCity: z.string().min(1),
  weatherLatitude: z.number().optional(),
  weatherLongitude: z.number().optional(),
  weatherUseGeolocation: z.boolean(),
  weatherUnit: z.enum(['celsius', 'fahrenheit']),
  aiEndpoint: z.string(),
  aiApiKey: z.string().optional(),
  aiModel: z.string().optional(),
  aiEnabled: z.boolean(),
  aiCheckinIntervalMinutes: z.number().int().min(0).max(1440),
  version: z.literal(2),
  updatedAt: isoTimestamp,
});

export const taskSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().min(1).max(200),
  completed: z.boolean(),
  createdAt: isoTimestamp,
  completedAt: isoTimestamp.optional(),
  order: z.number().int().min(0).max(2),
});

export const streakRecordSchema = z.strictObject({
  date: localDate,
  completedTaskCount: z.number().int().min(0).max(3),
});

export const streakStateSchema = z.strictObject({
  currentStreak: z.number().int().min(0),
  longestStreak: z.number().int().min(0),
  lastCompletionDate: localDate.optional(),
  totalCompletions: z.number().int().min(0),
});

// The `streaks` store persists a typed doc union under keyPath 'id': one
// 'state' doc plus one 'record:<date>' doc per completion day.
export const streakDocSchema = z.union([
  z.strictObject({ id: z.literal('state'), state: streakStateSchema }),
  z.strictObject({
    id: z.string().regex(/^record:/, "must start with 'record:'"),
    record: streakRecordSchema,
  }),
]);

export const weatherCacheEntrySchema = z.strictObject({
  city: z.string().min(1),
  latitude: z.number(),
  longitude: z.number(),
  temperature: z.number(),
  feelsLike: z.number(),
  weatherCode: z.number().int(),
  weatherDescription: z.string(),
  windSpeed: z.number(),
  humidity: z.number(),
  fetchedAt: isoTimestamp,
  expiresAt: isoTimestamp,
});

export const aiHistoryEntrySchema = z.strictObject({
  timestamp: isoTimestamp,
  source: z.enum(['local', 'offline']),
  note: z.string().min(1),
  trigger: z.enum(['manual', 'scheduled', 'event']),
});

export const alarmSchema = z.strictObject({
  id: z.enum(ALARM_IDS),
  enabled: z.boolean(),
  time: clockTime,
  nextFireTimestamp: z.number().optional(),
  lastFiredAt: z.number().optional(),
  soundEnabled: z.boolean(),
  volume: z.number().min(0).max(1),
  snoozeUntil: z.number().optional(),
});

export const pomodoroSchema = z
  .strictObject({
    id: z.literal('current'),
    phase: z.enum(['focus', 'shortBreak', 'longBreak', 'idle']),
    remainingMs: z.number().min(0),
    totalMs: z.number().min(0),
    completedFocusCycles: z.number().int().min(0).max(3),
    isRunning: z.boolean(),
    isPaused: z.boolean(),
    endsAt: z.number().optional(),
    lastTickAt: z.number().optional(),
  })
  .refine((value) => value.phase === 'idle' || value.totalMs > 0, {
    path: ['totalMs'],
    message: 'active pomodoro phase requires totalMs > 0',
  });

export const AI_HISTORY_CAP = 50;

export const backupSchema = z.strictObject({
  format: z.literal('pap-backup'),
  schemaVersion: z.literal(2),
  exportedAt: isoTimestamp,
  aiApiKeyRedacted: z.boolean(),
  settings: settingsSchema,
  tasks: z.array(taskSchema),
  streaks: z.strictObject({
    state: streakStateSchema,
    records: z.array(streakRecordSchema),
  }),
  weatherCache: z.array(weatherCacheEntrySchema),
  aiHistory: z.array(aiHistoryEntrySchema),
  pomodoro: pomodoroSchema,
  alarms: z.array(alarmSchema),
});

export type SettingsRecord = z.infer<typeof settingsSchema>;
export type TaskRecord = z.infer<typeof taskSchema>;
export type StreakRecordDoc = z.infer<typeof streakDocSchema>;
export type StreakStateRecord = z.infer<typeof streakStateSchema>;
export type StreakRecordEntry = z.infer<typeof streakRecordSchema>;
export type WeatherCacheRecord = z.infer<typeof weatherCacheEntrySchema>;
export type AIHistoryRecord = z.infer<typeof aiHistoryEntrySchema>;
export type AlarmRecord = z.infer<typeof alarmSchema>;
export type PomodoroRecord = z.infer<typeof pomodoroSchema>;
export type BackupRecord = z.infer<typeof backupSchema>;

// Compile-time compatibility bridges: the Zod-inferred records must stay
// structurally identical to the canonical src/types interfaces. Each bridge
// proves the Zod output type is assignable to the canonical interface (the
// literal fields — settings `version: 2`, alarm/pomodoro ids — widen into the
// canonical `number`/`string` fields, so the canonical-to-record direction is
// not checkable and must not be attempted).
export const entityTypeCompatibility = {
  settings: (value: SettingsRecord): AppSettings => value,
  task: (value: TaskRecord): Task => value,
  streakRecord: (value: StreakRecordEntry): StreakRecord => value,
  streakState: (value: StreakStateRecord): StreakState => value,
  weatherCache: (value: WeatherCacheRecord): WeatherCacheEntry => value,
  aiHistory: (value: AIHistoryRecord): AIHistoryEntry => value,
  alarm: (value: AlarmRecord): AlarmSchedule => value,
  pomodoro: (value: PomodoroRecord): PomodoroState => value,
};

export function validateSettings(raw: unknown): AppSettings {
  return settingsSchema.parse(raw) as AppSettings;
}

export function validateTask(raw: unknown): Task {
  return taskSchema.parse(raw) as Task;
}

export function validateAlarm(raw: unknown): AlarmSchedule {
  return alarmSchema.parse(raw) as AlarmSchedule;
}

export function validatePomodoro(raw: unknown): PomodoroState {
  return pomodoroSchema.parse(raw) as PomodoroState;
}

export function validateStreakState(raw: unknown): StreakState {
  return streakStateSchema.parse(raw) as StreakState;
}

export function validateStreakRecord(raw: unknown): StreakRecord {
  return streakRecordSchema.parse(raw) as StreakRecord;
}

export function validateWeatherEntry(raw: unknown): WeatherCacheEntry {
  return weatherCacheEntrySchema.parse(raw) as WeatherCacheEntry;
}

export function validateAIHistoryEntry(raw: unknown): AIHistoryEntry {
  return aiHistoryEntrySchema.parse(raw) as AIHistoryEntry;
}

/** Strips the AI key so it never reaches localStorage mirrors or backups. */
export function redactSettings(settings: AppSettings): AppSettings {
  const copy: AppSettings = { ...settings };
  delete copy.aiApiKey;
  return copy;
}

/** Settings-mirror decoder: null for absent/corrupt payloads (never throws). */
export function safeParseSettingsMirror(raw: string): AppSettings | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  const result = settingsSchema.safeParse(parsed);
  return result.success ? (result.data as AppSettings) : null;
}

export function describeZodIssues(error: unknown): string[] {
  if (error && typeof error === 'object' && 'issues' in error) {
    const issues = (error as { issues?: Array<{ path: PropertyKey[]; message: string }> }).issues;
    if (Array.isArray(issues)) {
      return issues.map(
        (issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
      );
    }
  }
  return ['unrecognized validation failure'];
}
