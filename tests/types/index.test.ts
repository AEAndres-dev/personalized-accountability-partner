import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultSettings,
  MAX_TASKS,
  type AlarmSchedule,
  type PomodoroState,
} from '../../src/types/index';

describe('src/types/index.ts (02 §4.2 v1.5 migration)', () => {
  it('creates default settings with schema version 2 and no alarm fields', () => {
    const settings = createDefaultSettings();
    expect(settings.version).toBe(2);
    expect(settings.timezone).toBe('Asia/Manila');
    expect(settings.theme).toBe('dark');
    expect(settings.pomodoroFocusMinutes).toBe(25);
    expect(settings.pomodoroShortBreakMinutes).toBe(5);
    expect(settings.pomodoroLongBreakMinutes).toBe(15);
    expect(settings.weatherCity).toBe('Manila');
    expect(settings.aiEndpoint).toBe('');
    expect(settings.aiEnabled).toBe(true);
    expect(settings.aiCheckinIntervalMinutes).toBe(60);

    // `alarms` is canonical (02 §4.3): AppSettings carries zero alarm fields.
    const v1AlarmFields = [
      'timeInEnabled',
      'timeInTime',
      'timeOutEnabled',
      'timeOutTime',
      'alarmSoundEnabled',
      'alarmVolume',
    ] as const;
    for (const field of v1AlarmFields) {
      expect(settings).not.toHaveProperty(field);
    }
  });

  it('stamps a fresh updatedAt on every factory call, not at module load', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const first = createDefaultSettings();
    vi.setSystemTime(new Date('2026-01-01T00:00:01Z'));
    const second = createDefaultSettings();
    expect(first.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(second.updatedAt).toBe('2026-01-01T00:00:01.000Z');
    expect(first.updatedAt).not.toBe(second.updatedAt);
    expect(Number.isNaN(Date.parse(first.updatedAt))).toBe(false);
    vi.useRealTimers();
  });

  it('caps daily tasks at three', () => {
    expect(MAX_TASKS).toBe(3);
  });

  it('types pomodoro state with epoch deadlines and the idb keyPath id', () => {
    const pomodoro: PomodoroState = {
      id: 'current',
      phase: 'focus',
      remainingMs: 25 * 60 * 1000,
      totalMs: 25 * 60 * 1000,
      completedFocusCycles: 0,
      isRunning: false,
      isPaused: false,
      endsAt: Date.now() + 25 * 60 * 1000,
      lastTickAt: Date.now(),
    };
    expect(pomodoro.id).toBe('current');
    expect(pomodoro.endsAt).toBeGreaterThan(pomodoro.lastTickAt as number);
    expect(pomodoro.remainingMs).toBe(pomodoro.totalMs);
  });

  it('types alarm schedules with the snooze and duplicate-guard fields', () => {
    const alarm: AlarmSchedule = {
      id: 'time-in',
      enabled: true,
      time: '09:00',
      soundEnabled: true,
      volume: 0.8,
      nextFireTimestamp: Date.now() + 60_000,
      lastFiredAt: Date.now() - 60_000,
      snoozeUntil: undefined,
    };
    expect(alarm.id).toBe('time-in');
    expect(alarm.snoozeUntil).toBeUndefined();
  });
});
