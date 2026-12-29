// src/storage/exportImport.ts — US-09/F-09 JSON export/import across all seven
// stores (02 §4.1: no entity is localStorage-only except the settings mirror).
// Export redacts aiApiKey by default (explicit opt-in includes it); import
// validates the whole document with Zod before anything is written, so an
// invalid file leaves current data untouched.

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
import { ALARM_IDS, createDefaultAlarm } from './migrations';
import {
  clearAIHistory,
  clearStreaks,
  clearTasks,
  clearWeatherCache,
  listAIHistory,
  listAlarms,
  listTasks,
  listWeatherCache,
  loadPomodoro,
  loadSettings,
  loadStreaks,
  saveAIHistory,
  saveAlarms,
  savePomodoro,
  saveSettings,
  saveStreakSnapshot,
  saveTasks,
  saveWeatherCache,
  type AlarmMap,
  type StreakSnapshot,
} from './db';
import { AI_HISTORY_CAP, backupSchema, redactSettings, type AlarmId } from './validate';

export const BACKUP_FORMAT = 'pap-backup';
export const BACKUP_SCHEMA_VERSION = 2;

export interface BackupDocument {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  /** True unless the caller explicitly opted in to include aiApiKey. */
  aiApiKeyRedacted: boolean;
  settings: AppSettings;
  tasks: Task[];
  streaks: { state: StreakState; records: StreakRecord[] };
  weatherCache: WeatherCacheEntry[];
  aiHistory: AIHistoryEntry[];
  pomodoro: PomodoroState;
  alarms: AlarmSchedule[];
}

export interface ExportOptions {
  /** Explicit opt-in to embed aiApiKey (02 §4.4 egress rule). Default false. */
  includeApiKey?: boolean;
}

export interface ImportResultOk {
  ok: true;
  mode: 'merge' | 'replace';
  applied: {
    settings: boolean;
    tasks: number;
    streakRecords: number;
    weatherCache: number;
    aiHistory: number;
    alarms: number;
    pomodoro: boolean;
  };
}

export interface ImportResultError {
  ok: false;
  errors: string[];
}

export type ImportResult = ImportResultOk | ImportResultError;

export interface ImportOptions {
  mode: 'merge' | 'replace';
}

/** `accountability-partner-backup-YYYY-MM-DD.json` (US-09 export filename). */
export function backupFilename(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `accountability-partner-backup-${year}-${month}-${day}.json`;
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const merged = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

function mergeTasks(current: Task[], incoming: Task[]): Task[] {
  const merged = mergeById(current, incoming);
  return merged.sort((a, b) => a.order - b.order);
}

function mergeAIHistory(current: AIHistoryEntry[], incoming: AIHistoryEntry[]): AIHistoryEntry[] {
  const merged = new Map(current.map((item) => [item.timestamp, item]));
  for (const item of incoming) merged.set(item.timestamp, item);
  return [...merged.values()]
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
    .slice(0, AI_HISTORY_CAP);
}

function mergeStreakRecords(
  current: StreakRecord[],
  incoming: StreakRecord[],
): StreakRecord[] {
  const merged = new Map(current.map((item) => [item.date, item]));
  for (const item of incoming) merged.set(item.date, item);
  return [...merged.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

function mergeWeatherCache(
  current: WeatherCacheEntry[],
  incoming: WeatherCacheEntry[],
): WeatherCacheEntry[] {
  const merged = new Map(current.map((item) => [item.city, item]));
  for (const item of incoming) merged.set(item.city, item);
  return [...merged.values()];
}

/** Builds the seven-entity backup document from validated store reads. */
export async function exportBackup(
  options: ExportOptions = {},
): Promise<BackupDocument> {
  const includeApiKey = options.includeApiKey === true;
  const [settings, tasks, streaks, weatherCache, aiHistory, pomodoro, alarms] =
    await Promise.all([
      loadSettings(),
      listTasks(),
      loadStreaks(),
      listWeatherCache(),
      listAIHistory(),
      loadPomodoro(),
      listAlarms(),
    ]);
  const exportedSettings: AppSettings = includeApiKey
    ? settings
    : redactSettings(settings);
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    aiApiKeyRedacted: !includeApiKey,
    settings: exportedSettings,
    tasks: [...tasks],
    streaks: { state: { ...streaks.state }, records: [...streaks.records] },
    weatherCache: weatherCache.map((entry) => ({ ...entry })),
    aiHistory: aiHistory.map((entry) => ({ ...entry })),
    pomodoro: { ...pomodoro },
    alarms: alarms.map((alarm) => ({ ...alarm })),
  };
}

/** Zod gate for imported documents; failure lists human-readable issues. */
export function parseBackupDocument(raw: unknown): BackupDocument | ImportResultError {
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
      ),
    };
  }
  return parsed.data as BackupDocument;
}

/**
 * Applies a backup document. Validation happens up front (invalid files leave
 * data unchanged); merge unions per entity key while replace clears each store
 * first. aiApiKey is never silently restored: the live key always wins unless
 * the document explicitly carries one (opt-in export) and none is stored.
 */
export async function importBackup(
  raw: unknown,
  options: ImportOptions,
): Promise<ImportResult> {
  const document = parseBackupDocument(raw);
  if ('errors' in document) return document;

  const doc: BackupDocument = document;
  const mode = options.mode;

  const liveSettings = await loadSettings();
  const settingsToApply: AppSettings = { ...doc.settings };
  if (doc.settings.aiApiKey !== undefined) {
    settingsToApply.aiApiKey =
      liveSettings.aiApiKey !== undefined ? liveSettings.aiApiKey : doc.settings.aiApiKey;
  } else if (liveSettings.aiApiKey !== undefined) {
    settingsToApply.aiApiKey = liveSettings.aiApiKey;
  }

  const alarmMap: AlarmMap = {
    'time-in': createDefaultAlarm('time-in'),
    'time-out': createDefaultAlarm('time-out'),
  };
  for (const alarm of doc.alarms) alarmMap[alarm.id as AlarmId] = alarm;
  const alarmsToWrite: AlarmSchedule[] = ALARM_IDS.map(
    (id) => alarmMap[id] ?? createDefaultAlarm(id),
  );

  const emptyStreaks: StreakSnapshot = {
    state: { currentStreak: 0, longestStreak: 0, totalCompletions: 0 },
    records: [],
  };
  let currentTasks: Task[] = [];
  let currentStreaks: StreakSnapshot = emptyStreaks;
  let currentWeather: WeatherCacheEntry[] = [];
  let currentAIHistory: AIHistoryEntry[] = [];

  if (mode === 'replace') {
    await Promise.all([
      clearTasks(),
      clearStreaks(),
      clearWeatherCache(),
      clearAIHistory(),
    ]);
  } else {
    [currentTasks, currentStreaks, currentWeather, currentAIHistory] = await Promise.all([
      listTasks(),
      loadStreaks(),
      listWeatherCache(),
      listAIHistory(),
    ]);
  }

  const tasksToWrite = mode === 'replace' ? doc.tasks : mergeTasks(currentTasks, doc.tasks);
  const streakSnapshot: StreakSnapshot = {
    state: doc.streaks.state,
    records:
      mode === 'replace'
        ? doc.streaks.records
        : mergeStreakRecords(currentStreaks.records, doc.streaks.records),
  };
  const weatherToWrite =
    mode === 'replace' ? doc.weatherCache : mergeWeatherCache(currentWeather, doc.weatherCache);
  const aiHistoryToWrite =
    mode === 'replace'
      ? [...doc.aiHistory]
          .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
          .slice(0, AI_HISTORY_CAP)
      : mergeAIHistory(currentAIHistory, doc.aiHistory);

  await saveSettings(settingsToApply);
  await saveTasks(tasksToWrite);
  await saveStreakSnapshot(streakSnapshot);
  await saveWeatherCache(weatherToWrite);
  await saveAIHistory(aiHistoryToWrite);
  await saveAlarms(alarmsToWrite);
  await savePomodoro(doc.pomodoro);

  return {
    ok: true,
    mode,
    applied: {
      settings: true,
      tasks: tasksToWrite.length,
      streakRecords: streakSnapshot.records.length,
      weatherCache: weatherToWrite.length,
      aiHistory: aiHistoryToWrite.length,
      alarms: alarmsToWrite.length,
      pomodoro: true,
    },
  };
}
