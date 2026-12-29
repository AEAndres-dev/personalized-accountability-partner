// src/hooks/useClock.ts — T-03 React binding for the wall-clock service.
//
// The snapshot value always comes from formatWallClock(Date.now(), zone):
// timezone changes re-render immediately (US-01 event-driven clause) and every
// ticker wake / visibility / focus / online resync recomputes from the wall
// clock. requestAnimationFrame only aligns the display update to the next
// paint (scheduleDisplayRefresh) and never supplies a time value.

import { useEffect, useRef, useState } from 'react';
import {
  createWallClockTicker,
  formatWallClock,
  resolveClockTimeZone,
  scheduleDisplayRefresh,
  type ClockSnapshot,
} from '../services/clock';

export interface UseClockOptions {
  /** Explicit IANA zone, honored when auto-detect is off or unavailable. */
  timeZone?: string;
  /** Default true: auto-detect the browser timezone (F-01). */
  useSystemTimezone?: boolean;
}

export function useClock(options: UseClockOptions = {}): ClockSnapshot {
  const { timeZone, useSystemTimezone = true } = options;

  const zoneRef = useRef<string>(resolveClockTimeZone(timeZone, useSystemTimezone));

  const [snapshot, setSnapshot] = useState<ClockSnapshot>(() =>
    formatWallClock(Date.now(), zoneRef.current),
  );

  // Timezone change → immediate re-render in the new zone, no reload.
  useEffect(() => {
    zoneRef.current = resolveClockTimeZone(timeZone, useSystemTimezone);
    setSnapshot(formatWallClock(Date.now(), zoneRef.current));
  }, [timeZone, useSystemTimezone]);

  useEffect(() => {
    const ticker = createWallClockTicker(() => {
      // Re-resolve the system zone on resync: a timezone change made while the
      // tab was hidden or the device asleep must show without a reload.
      if (useSystemTimezone) {
        zoneRef.current = resolveClockTimeZone(timeZone, true);
      }
      scheduleDisplayRefresh(() => {
        setSnapshot(formatWallClock(Date.now(), zoneRef.current));
      });
    });
    return () => ticker.stop();
  }, [timeZone, useSystemTimezone]);

  return snapshot;
}
