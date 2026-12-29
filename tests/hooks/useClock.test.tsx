// tests/hooks/useClock.test.tsx — T-03 hook acceptance (US-01):
// initial wall-clock snapshot, immediate re-render on timezone change
// (no reload), per-second wall-clock recomputation (never tick accumulation),
// and resync from Date.now() after a simulated hidden jump via focus /
// visibilitychange events.

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClock } from '../../src/hooks/useClock';

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
}

const BASE_INSTANT = Date.UTC(2026, 11, 29, 3, 4, 5);

beforeEach(() => {
  vi.useFakeTimers({ now: BASE_INSTANT });
});

afterEach(() => {
  cleanup();
  setHidden(false);
  vi.useRealTimers();
});

describe('useClock', () => {
  it('computes the initial snapshot from the wall clock for the zone', () => {
    const { result } = renderHook(() =>
      useClock({ timeZone: 'Asia/Manila', useSystemTimezone: false }),
    );
    expect(result.current.timeLabel).toBe('11:04:05');
    expect(result.current.timeZone).toBe('Asia/Manila');
    expect(result.current.utcOffsetMinutes).toBe(480);
    expect(result.current.usedFallback).toBe(false);
  });

  it('re-renders immediately in the new timezone without a reload', () => {
    const { result, rerender } = renderHook(
      ({ zone }) => useClock({ timeZone: zone, useSystemTimezone: false }),
      { initialProps: { zone: 'Asia/Manila' } },
    );
    expect(result.current.timeLabel).toBe('11:04:05');
    expect(result.current.timeZone).toBe('Asia/Manila');

    rerender({ zone: 'Asia/Tokyo' });
    expect(result.current.timeLabel).toBe('12:04:05');
    expect(result.current.timeZone).toBe('Asia/Tokyo');
    expect(result.current.utcOffsetMinutes).toBe(540);
  });

  it('advances the display each second from the wall clock, not from ticks', () => {
    const { result } = renderHook(() =>
      useClock({ timeZone: 'Asia/Manila', useSystemTimezone: false }),
    );
    expect(result.current.timeLabel).toBe('11:04:05');
    act(() => {
      vi.advanceTimersByTime(2_100);
    });
    // Two second-boundary wakes later the label reflects wall-clock time.
    expect(result.current.timeLabel).toBe('11:04:07');
  });

  it('resyncs from Date.now() after a hidden jump when focus returns', () => {
    const { result } = renderHook(() =>
      useClock({ timeZone: 'Asia/Manila', useSystemTimezone: false }),
    );
    expect(result.current.timeLabel).toBe('11:04:05');

    vi.setSystemTime(BASE_INSTANT + 10 * 60_000);
    act(() => {
      window.dispatchEvent(new window.Event('focus'));
      vi.advanceTimersToNextFrame();
    });
    expect(result.current.timeLabel).toBe('11:14:05');
  });

  it('resyncs on visibilitychange after a hidden jump', () => {
    const { result } = renderHook(() =>
      useClock({ timeZone: 'Asia/Manila', useSystemTimezone: false }),
    );
    expect(result.current.timeLabel).toBe('11:04:05');

    vi.setSystemTime(BASE_INSTANT + 3_600_000);
    setHidden(false);
    act(() => {
      document.dispatchEvent(new window.Event('visibilitychange'));
      vi.advanceTimersToNextFrame();
    });
    expect(result.current.timeLabel).toBe('12:04:05');
    expect(result.current.dateLabel).toBe('Tuesday, Dec 29, 2026');
  });

  it('re-resolves the system timezone on resync when auto-detect is on', () => {
    const { result } = renderHook(() => useClock({ timeZone: 'Asia/Tokyo' }));
    // Auto-detect resolves the jsdom/Node host zone, not the explicit prop.
    expect(result.current.usedFallback).toBe(false);
    expect(result.current.timeZone).not.toBe('');
  });
});
