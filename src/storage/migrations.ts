// src/storage/migrations.ts — v1→v2 settings/alarms migration (02 §4.3/§4.4).
// v1 kept Time-In/Time-Out fields on settings; v2 stores canonical records in
// the `alarms` store (keyPath 'id', one record per kind) and settings is
// alarm-free. Every function here is pure and idempotent (03 §6 recovery row).

import type { AlarmSchedule, AppSettings } from '../types/index';
import { ALARM_IDS, type AlarmId } from './validate';

export const V1_ALARM_FIELDS = [
  'timeInEnabled',
  'timeInTime',
  'timeOutEnabled',
  'timeOutTime',
  'alarmSoundEnabled',
  'alarmVolume',
] as const;

export type V1AlarmFields = {
  timeInEnabled?: boolean;
  timeInTime?: string;
  timeOutEnabled?: boolean;
  timeOutTime?: string;
  alarmSoundEnabled?: boolean;
  alarmVolume?: number;
};

/** v2 canonical alarm fields carried from a v1 settings record. */
export type AlarmUpsert = Pick<
  AlarmSchedule,
  'enabled' | 'time' | 'soundEnabled' | 'volume'
>;

export function createDefaultAlarm(id: AlarmId): AlarmSchedule {
  return {
    id,
    enabled: false,
    time: id === 'time-in' ? '09:00' : '18:00',
    soundEnabled: true,
    volume: 0.8,
  };
}

function readV1AlarmFields(record: Record<string, unknown>): V1AlarmFields {
  const fields: V1AlarmFields = {};
  const booleans: Array<['timeInEnabled' | 'timeOutEnabled' | 'alarmSoundEnabled', string]> = [
    ['timeInEnabled', 'timeInEnabled'],
    ['timeOutEnabled', 'timeOutEnabled'],
    ['alarmSoundEnabled', 'alarmSoundEnabled'],
  ];
  for (const [field, key] of booleans) {
    const value = record[key];
    if (typeof value === 'boolean') fields[field] = value;
  }
  const timeInTime = record.timeInTime;
  if (typeof timeInTime === 'string') fields.timeInTime = timeInTime;
  const timeOutTime = record.timeOutTime;
  if (typeof timeOutTime === 'string') fields.timeOutTime = timeOutTime;
  const alarmVolume = record.alarmVolume;
  if (typeof alarmVolume === 'number') fields.alarmVolume = alarmVolume;
  return fields;
}

/** True when a raw settings-shaped record still carries v1 alarm state. */
export function isLegacySettingsRecord(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const record = raw as Record<string, unknown>;
  const version = record.version;
  const hasLegacyField = V1_ALARM_FIELDS.some((field) => field in record);
  return hasLegacyField || (typeof version === 'number' && version < 2);
}

function alarmUpsertFromLegacy(id: AlarmId, legacy: V1AlarmFields): AlarmUpsert {
  const defaults = createDefaultAlarm(id);
  const isTimeIn = id === 'time-in';
  const enabled = isTimeIn ? legacy.timeInEnabled : legacy.timeOutEnabled;
  const time = isTimeIn ? legacy.timeInTime : legacy.timeOutTime;
  return {
    enabled: enabled ?? defaults.enabled,
    time: time ?? defaults.time,
    soundEnabled: legacy.alarmSoundEnabled ?? defaults.soundEnabled,
    volume: legacy.alarmVolume ?? defaults.volume,
  };
}

/**
 * Strips v1 alarm fields, stamps schema version 2 with a fresh updatedAt, and
 * derives the canonical `alarms` upserts for both kinds. Pure and safe to
 * re-run on an already-migrated record (settings fields stay unchanged; callers
 * guard with `isLegacySettingsRecord` before upserting alarms).
 */
export function migrateLegacySettings(raw: Record<string, unknown>): {
  settings: AppSettings;
  alarmUpserts: Record<AlarmId, AlarmUpsert>;
} {
  const legacy = readV1AlarmFields(raw);
  const stripped: Record<string, unknown> = { ...raw };
  for (const field of V1_ALARM_FIELDS) delete stripped[field];
  stripped.version = 2;
  stripped.updatedAt = new Date().toISOString();
  const alarmUpserts: Record<AlarmId, AlarmUpsert> = {
    'time-in': alarmUpsertFromLegacy('time-in', legacy),
    'time-out': alarmUpsertFromLegacy('time-out', legacy),
  };
  return { settings: stripped as unknown as AppSettings, alarmUpserts };
}

export { ALARM_IDS };
