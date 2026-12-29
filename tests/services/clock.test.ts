// tests/services/clock.test.ts — T-03 acceptance coverage for src/services/clock.ts
// (F-01 / US-01, 06 §2 T-03):
// - wall-clock snapshots from Date.now() for explicit Intl timezones,
//   including DST fall-back (offset change + repeated local hour),
// - UTC-offset fallback via Date.getTimezoneOffset() when Intl is missing,
//   the zone is invalid, or the formatter throws,
// - offset derivation when Intl longOffset names cannot be parsed,
// - nextSecondDeadline alignment math,
// - rAF-as-display-only scheduling,
// - ticker wakes recomputed from the wall clock, paused while hidden, and
//   resynced on visibilitychange / focus / online with full listener cleanup.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installGlobal } from '../storage/helpers/globals';
import {
  clearClockFormatterCachesForTests,
  createWallClockTicker,
  detectSystemTimeZone,
  formatWallClock,
  nextSecondDeadline,
  resolveClockTimeZone,
  scheduleDisplayRefresh,
} from '../../src/services/clock';

const RealIntl = Intl;
const RealRequestAnimationFrame = globalThis.requestAnimationFrame;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FAKE_ZONE_OFFSET_MIN = 75; // +01:15 exercises non-quarter-hour offset math

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
}

class FakeDateTimeFormat {
  private readonly timeZone: string;
  private readonly longOffset: boolean;

  constructor(_locale?: string, options?: Intl.DateTimeFormatOptions) {
    const zone = typeof options?.timeZone === 'string' ? options.timeZone : '';
    if (zone === 'Boom/Zone') throw new RangeError('unsupported time zone');
    this.timeZone = zone;
    this.longOffset = options?.timeZoneName === 'longOffset';
  }

  resolvedOptions(): Intl.ResolvedDateTimeFormatOptions {
    return { timeZone: 'Fake/Zone' } as Intl.ResolvedDateTimeFormatOptions;
  }

  formatToParts(date: Date): Intl.DateTimeFormatPart[] {
    if (this.timeZone === 'Boom/Parts') throw new Error('formatToParts boom');
    if (this.longOffset) {
      return [{ type: 'timeZoneName', value: 'GMT nonsense' }];
    }
    const shifted = new Date(date.getTime() + FAKE_ZONE_OFFSET_MIN * 60_000);
    const parts: Intl.DateTimeFormatPart[] = [
      { type: 'hour', value: pad(shifted.getUTCHours()) },
      { type: 'minute', value: pad(shifted.getUTCMinutes()) },
      { type: 'second', value: pad(shifted.getUTCSeconds()) },
    ];
    if (this.timeZone !== 'No/Date') {
      parts.push(
        { type: 'weekday', value: WEEKDAYS[shifted.getUTCDay()] },
        { type: 'month', value: MONTHS[shifted.getUTCMonth()] },
        { type: 'day', value: String(shifted.getUTCDate()) },
        { type: 'year', value: String(shifted.getUTCFullYear()) },
        { type: 'timeZoneName', value: 'FKE' },
      );
    }
    return parts;
  }
}

beforeEach(() => {
  clearClockFormatterCachesForTests();
});

afterEach(() => {
  installGlobal('Intl', RealIntl);
  installGlobal('requestAnimationFrame', RealRequestAnimationFrame);
  clearClockFormatterCachesForTests();
  setHidden(false);
  vi.useRealTimers();
});

describe('formatWallClock — Intl wall-clock snapshots', () => {
  const manilaInstant = Date.UTC(2026, 11, 29, 3, 4, 5);

  it('formats an explicit IANA zone with DST-correct offset', () => {
    const snapshot = formatWallClock(manilaInstant, 'Asia/Manila');
    expect(snapshot.usedFallback).toBe(false);
    expect(snapshot.timeZone).toBe('Asia/Manila');
    expect(snapshot.timeLabel).toBe('11:04:05');
    expect(snapshot.hour).toBe(11);
    expect(snapshot.minute).toBe(4);
    expect(snapshot.second).toBe(5);
    expect(snapshot.utcOffsetMinutes).toBe(480);
    expect(snapshot.dateLabel).toBe('Tuesday, Dec 29, 2026');
    // Cached formatter is reused on the second call for the same zone.
    expect(formatWallClock(manilaInstant + 1000, 'Asia/Manila').timeLabel).toBe('11:04:06');
  });

  it('formats a positive-offset zone independently of the host zone', () => {
    expect(formatWallClock(manilaInstant, 'Asia/Tokyo').timeLabel).toBe('12:04:05');
    expect(formatWallClock(manilaInstant, 'Asia/Tokyo').utcOffsetMinutes).toBe(540);
  });

  it('renders UTC with a zero offset', () => {
    const snapshot = formatWallClock(manilaInstant, 'UTC');
    expect(snapshot.timeLabel).toBe('03:04:05');
    expect(snapshot.utcOffsetMinutes).toBe(0);
  });

  it('handles the DST fall-back hour: offset shifts and the local hour repeats', () => {
    // America/New_York leaves EDT (−4h) for EST (−5h) on 2026-11-01 at 06:00Z.
    const beforeFold = Date.UTC(2026, 10, 1, 5, 59, 0);
    const afterFold = Date.UTC(2026, 10, 1, 7, 0, 0);
    const edt = formatWallClock(beforeFold, 'America/New_York');
    const est = formatWallClock(afterFold, 'America/New_York');
    expect(edt.timeLabel).toBe('01:59:00');
    expect(est.timeLabel).toBe('02:00:00');
    expect(edt.utcOffsetMinutes).toBe(-240);
    expect(est.utcOffsetMinutes).toBe(-300);
    expect(edt.dateLabel).toBe('Sunday, Nov 01, 2026');
    expect(est.dateLabel).toBe('Sunday, Nov 01, 2026');
    expect(edt.usedFallback).toBe(false);
    expect(est.usedFallback).toBe(false);
  });

  it('derives the offset from formatted parts when longOffset names are unparsable', () => {
    // Fake Intl renders the fake zone at +01:15 but reports an unparsable
    // long-offset name, forcing deriveOffsetMinutesFromParts.
    installGlobal('Intl', { DateTimeFormat: FakeDateTimeFormat });
    clearClockFormatterCachesForTests();
    const snapshot = formatWallClock(manilaInstant, 'Fake/Zone');
    expect(snapshot.usedFallback).toBe(false);
    expect(snapshot.timeZone).toBe('Fake/Zone');
    expect(snapshot.timeLabel).toBe('04:19:05');
    expect(snapshot.utcOffsetMinutes).toBe(FAKE_ZONE_OFFSET_MIN);
    expect(snapshot.zoneLabel).toBe('FKE');
    expect(snapshot.dateLabel).toBe('Tuesday, Dec 29, 2026');
  });

  it('omits date/zone labels when the formatter returns no date parts', () => {
    installGlobal('Intl', { DateTimeFormat: FakeDateTimeFormat });
    clearClockFormatterCachesForTests();
    const snapshot = formatWallClock(manilaInstant, 'No/Date');
    expect(snapshot.dateLabel).toBe('');
    expect(snapshot.zoneLabel).toBe('UTC+01:15');
  });

  it('falls back to the UTC-offset path when formatter construction throws', () => {
    installGlobal('Intl', { DateTimeFormat: FakeDateTimeFormat });
    clearClockFormatterCachesForTests();
    const snapshot = formatWallClock(manilaInstant, 'Boom/Zone');
    expect(snapshot.usedFallback).toBe(true);
  });

  it('falls back when formatToParts throws mid-format', () => {
    installGlobal('Intl', { DateTimeFormat: FakeDateTimeFormat });
    clearClockFormatterCachesForTests();
    const snapshot = formatWallClock(manilaInstant, 'Boom/Parts');
    expect(snapshot.usedFallback).toBe(true);
  });
});

describe('formatWallClock — UTC-offset fallback (Date.getTimezoneOffset)', () => {
  const instant = Date.UTC(2026, 11, 29, 3, 4, 5);

  function expectedFallbackParts(now: number): { timeLabel: string; offset: number; zoneLabel: string } {
    const offsetMinutes = -new Date(now).getTimezoneOffset();
    const shifted = new Date(now + offsetMinutes * 60_000);
    return {
      timeLabel: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`,
      offset: offsetMinutes,
      zoneLabel: `UTC${offsetMinutes < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offsetMinutes) / 60))}:${pad(Math.abs(offsetMinutes) % 60)}`,
    };
  }

  it('uses getTimezoneOffset arithmetic for an invalid zone', () => {
    const expected = expectedFallbackParts(instant);
    const snapshot = formatWallClock(instant, 'Not/AZone');
    expect(snapshot.usedFallback).toBe(true);
    expect(snapshot.timeLabel).toBe(expected.timeLabel);
    expect(snapshot.utcOffsetMinutes).toBe(expected.offset);
    expect(snapshot.zoneLabel).toBe(expected.zoneLabel);
    expect(snapshot.dateLabel.length).toBeGreaterThan(0);
  });

  it('uses the fallback for an empty zone', () => {
    const expected = expectedFallbackParts(instant);
    const snapshot = formatWallClock(instant, '');
    expect(snapshot.usedFallback).toBe(true);
    expect(snapshot.timeLabel).toBe(expected.timeLabel);
    expect(snapshot.utcOffsetMinutes).toBe(expected.offset);
  });

  it('uses the fallback when Intl is unavailable entirely', () => {
    installGlobal('Intl', undefined);
    expect(detectSystemTimeZone()).toBe('');
    expect(resolveClockTimeZone(undefined, true)).toBe('');
    const expected = expectedFallbackParts(instant);
    const snapshot = formatWallClock(instant, 'Asia/Manila');
    expect(snapshot.usedFallback).toBe(true);
    expect(snapshot.timeLabel).toBe(expected.timeLabel);
    expect(snapshot.utcOffsetMinutes).toBe(expected.offset);
    expect(snapshot.zoneLabel).toBe(expected.zoneLabel);
  });
});

describe('resolveClockTimeZone', () => {
  it('prefers the detected system zone when auto-detect is on', () => {
    expect(resolveClockTimeZone('Asia/Tokyo', true)).toBe(detectSystemTimeZone());
    expect(detectSystemTimeZone().length).toBeGreaterThan(0);
  });

  it('honors an explicit zone when auto-detect is off', () => {
    expect(resolveClockTimeZone('Asia/Tokyo', false)).toBe('Asia/Tokyo');
  });

  it('falls back to detection when no explicit zone is given', () => {
    expect(resolveClockTimeZone('', false)).toBe(detectSystemTimeZone());
    expect(resolveClockTimeZone(undefined, false)).toBe(detectSystemTimeZone());
  });
});

describe('alignment + display-only rAF', () => {
  it('computes the next whole-second boundary', () => {
    expect(nextSecondDeadline(1_234_567)).toBe(1_235_000);
    expect(nextSecondDeadline(1_235_000)).toBe(1_236_000);
  });

  it('runs the callback immediately when requestAnimationFrame is absent', () => {
    installGlobal('requestAnimationFrame', undefined);
    let ran = false;
    scheduleDisplayRefresh(() => {
      ran = true;
    });
    expect(ran).toBe(true);
  });

  it('defers the callback to requestAnimationFrame when present (display-only)', () => {
    const captured: FrameRequestCallback[] = [];
    installGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      captured.push(cb);
      return 1;
    });
    let ran = false;
    scheduleDisplayRefresh(() => {
      ran = true;
    });
    expect(ran).toBe(false);
    expect(captured).toHaveLength(1);
    captured[0]?.(0);
    expect(ran).toBe(true);
  });
});

describe('createWallClockTicker', () => {
  it('wakes roughly each second, recomputed from the wall clock', () => {
    vi.useFakeTimers();
    let resyncs = 0;
    const ticker = createWallClockTicker(() => {
      resyncs += 1;
    });
    expect(resyncs).toBe(0);
    vi.advanceTimersByTime(2_100);
    expect(resyncs).toBeGreaterThanOrEqual(2);
    ticker.resync();
    expect(resyncs).toBeGreaterThanOrEqual(3);
    ticker.stop();
  });

  it('stops waking and detaches every listener on stop()', () => {
    vi.useFakeTimers();
    let resyncs = 0;
    const ticker = createWallClockTicker(() => {
      resyncs += 1;
    });
    vi.advanceTimersByTime(1_100);
    ticker.stop();
    const afterStop = resyncs;
    vi.advanceTimersByTime(5_000);
    expect(resyncs).toBe(afterStop);
    actEventsAfterStop();
    expect(resyncs).toBe(afterStop);

    function actEventsAfterStop(): void {
      window.dispatchEvent(new window.Event('focus'));
      window.dispatchEvent(new window.Event('online'));
      document.dispatchEvent(new window.Event('visibilitychange'));
    }
  });

  it('resyncs immediately on focus and online events', () => {
    vi.useFakeTimers();
    let resyncs = 0;
    const ticker = createWallClockTicker(() => {
      resyncs += 1;
    });
    window.dispatchEvent(new window.Event('focus'));
    expect(resyncs).toBe(1);
    window.dispatchEvent(new window.Event('online'));
    expect(resyncs).toBe(2);
    ticker.stop();
  });

  it('pauses scheduling while hidden and resumes with an immediate resync', () => {
    vi.useFakeTimers();
    let resyncs = 0;
    const ticker = createWallClockTicker(() => {
      resyncs += 1;
    });
    setHidden(true);
    document.dispatchEvent(new window.Event('visibilitychange'));
    vi.advanceTimersByTime(5_000);
    expect(resyncs).toBe(0);

    setHidden(false);
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect(resyncs).toBe(1);
    vi.advanceTimersByTime(2_100);
    expect(resyncs).toBeGreaterThanOrEqual(3);
    ticker.stop();
  });

  it('survives a missing document/window global without throwing', () => {
    vi.useFakeTimers();
    const savedDocument = globalThis.document;
    const savedWindow = globalThis.window;
    installGlobal('document', undefined);
    installGlobal('window', undefined);
    let resyncs = 0;
    const ticker = createWallClockTicker(() => {
      resyncs += 1;
    });
    vi.advanceTimersByTime(1_100);
    expect(resyncs).toBeGreaterThanOrEqual(1);
    ticker.stop();
    installGlobal('document', savedDocument);
    installGlobal('window', savedWindow);
  });
});
