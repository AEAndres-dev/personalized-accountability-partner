// tests/storage/migrations.test.ts — pure-function coverage of the v1→v2
// settings/alarms migration (02 §4.3/§4.4): detection, stripping, alarm
// upsert derivation, defaults, and idempotency.

import { describe, expect, it } from 'vitest';
import {
  ALARM_IDS,
  createDefaultAlarm,
  isLegacySettingsRecord,
  migrateLegacySettings,
} from '../../src/storage/migrations';
import { createDefaultSettings } from '../../src/types/index';

function v1Record(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...createDefaultSettings(),
    version: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
    timeInEnabled: true,
    timeInTime: '07:30',
    timeOutEnabled: false,
    timeOutTime: '20:45',
    alarmSoundEnabled: true,
    alarmVolume: 0.35,
    ...overrides,
  };
}

describe('createDefaultAlarm', () => {
  it('seeds per-kind defaults with distinct times', () => {
    expect(createDefaultAlarm('time-in')).toEqual({
      id: 'time-in',
      enabled: false,
      time: '09:00',
      soundEnabled: true,
      volume: 0.8,
    });
    expect(createDefaultAlarm('time-out')).toEqual({
      id: 'time-out',
      enabled: false,
      time: '18:00',
      soundEnabled: true,
      volume: 0.8,
    });
    expect(ALARM_IDS).toEqual(['time-in', 'time-out']);
  });
});

describe('isLegacySettingsRecord', () => {
  it('flags records carrying any v1 alarm field', () => {
    expect(isLegacySettingsRecord(v1Record())).toBe(true);
    expect(isLegacySettingsRecord({ ...createDefaultSettings(), timeInEnabled: false })).toBe(true);
    expect(isLegacySettingsRecord({ ...createDefaultSettings(), alarmVolume: 0.2 })).toBe(true);
  });

  it('flags records whose version predates schema v2', () => {
    expect(isLegacySettingsRecord({ ...createDefaultSettings(), version: 1 })).toBe(true);
    expect(isLegacySettingsRecord({ version: 1 })).toBe(true);
  });

  it('passes already-migrated v2 records through untouched', () => {
    expect(isLegacySettingsRecord(createDefaultSettings())).toBe(false);
    expect(isLegacySettingsRecord(undefined)).toBe(false);
    expect(isLegacySettingsRecord('settings')).toBe(false);
    expect(isLegacySettingsRecord(null)).toBe(false);
    expect(isLegacySettingsRecord(42)).toBe(false);
  });
});

describe('migrateLegacySettings', () => {
  it('strips every v1 alarm field and stamps schema version 2', () => {
    const { settings } = migrateLegacySettings(v1Record());
    const record = settings as unknown as Record<string, unknown>;
    expect(record.version).toBe(2);
    expect(typeof record.updatedAt).toBe('string');
    expect(Date.parse(String(record.updatedAt))).not.toBeNaN();
    for (const field of [
      'timeInEnabled',
      'timeInTime',
      'timeOutEnabled',
      'timeOutTime',
      'alarmSoundEnabled',
      'alarmVolume',
    ]) {
      expect(field in record).toBe(false);
    }
    expect(record.timezone).toBe('Asia/Manila');
  });

  it('derives canonical alarm upserts from the legacy fields', () => {
    const { alarmUpserts } = migrateLegacySettings(v1Record());
    expect(alarmUpserts['time-in']).toEqual({
      enabled: true,
      time: '07:30',
      soundEnabled: true,
      volume: 0.35,
    });
    expect(alarmUpserts['time-out']).toEqual({
      enabled: false,
      time: '20:45',
      soundEnabled: true,
      volume: 0.35,
    });
  });

  it('falls back to alarm defaults for absent legacy fields', () => {
    const { alarmUpserts } = migrateLegacySettings({ ...createDefaultSettings(), version: 1 });
    expect(alarmUpserts['time-in']).toEqual({
      enabled: false,
      time: '09:00',
      soundEnabled: true,
      volume: 0.8,
    });
    expect(alarmUpserts['time-out']).toEqual({
      enabled: false,
      time: '18:00',
      soundEnabled: true,
      volume: 0.8,
    });
  });

  it('keeps non-alarm settings fields and aiApiKey intact', () => {
    const { settings } = migrateLegacySettings(
      v1Record({ theme: 'light', aiApiKey: 'legacy-check' }),
    );
    const record = settings as unknown as Record<string, unknown>;
    expect(record.theme).toBe('light');
    expect(record.aiApiKey).toBe('legacy-check');
  });

  it('is idempotent: migrated settings pass the legacy guard and keep v2 fields intact', () => {
    const first = migrateLegacySettings(v1Record());
    expect(isLegacySettingsRecord(first.settings)).toBe(false);

    const second = migrateLegacySettings(first.settings as unknown as Record<string, unknown>);
    const firstRecord = first.settings as unknown as Record<string, unknown>;
    const secondRecord = second.settings as unknown as Record<string, unknown>;
    expect(Object.keys(secondRecord).sort()).toEqual(Object.keys(firstRecord).sort());
    expect(secondRecord.version).toBe(2);
    expect({ ...secondRecord, updatedAt: firstRecord.updatedAt }).toEqual(firstRecord);
    expect(second.alarmUpserts['time-in']).toEqual({
      enabled: false,
      time: '09:00',
      soundEnabled: true,
      volume: 0.8,
    });
  });
});
