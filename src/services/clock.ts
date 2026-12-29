// src/services/clock.ts — T-03 wall-clock service (F-01 Live Clock / US-01).
//
// Invariants (AGENTS §4.5, 03-app-flow US-01, 06 §2 T-03):
// - `Date.now()` is the ONLY source of elapsed/displayed time. Every snapshot
//   is recomputed from the wall clock; nothing is ever accumulated from ticks.
// - The ticker's setTimeout calls are wake-ups only (the AGENTS §4.5 one-shot
//   wake exception): each wake re-reads `Date.now()` and re-aligns to the next
//   whole second, so hidden-tab throttling can delay a repaint but never drift
//   the clock. Scheduling pauses while `document.hidden` and resumes with an
//   immediate resync on `visibilitychange` / `focus` / `online`.
// - requestAnimationFrame is display-only (`scheduleDisplayRefresh`) and never
//   feeds any time value.
// - Intl.DateTimeFormat renders an explicit IANA timeZone (DST-correct per
//   instant because each format() call receives the epoch). When Intl is
//   unavailable, throws, or the zone is invalid, formatting falls back to UTC
//   arithmetic against `Date.getTimezoneOffset()` (US-01 exception clause).

const DAY_MS = 86_400_000;

export interface ClockSnapshot {
  /** Epoch ms the snapshot was computed from (wall clock — authoritative). */
  now: number;
  /** Resolved IANA zone when Intl formatted it; system-detected zone or '' on fallback. */
  timeZone: string;
  /** "HH:MM:SS" in the target zone (h23, zero-padded, tabular-rendered). */
  timeLabel: string;
  hour: number;
  minute: number;
  second: number;
  /** e.g. "Tuesday, Dec 29, 2026" in the target zone. */
  dateLabel: string;
  /** Short zone name from Intl ("PHT" / "EDT") or "UTC±HH:MM" on fallback. */
  zoneLabel: string;
  /** Zone offset east of UTC in minutes at this instant (DST-aware). */
  utcOffsetMinutes: number;
  /** True when the Intl path was unavailable and getTimezoneOffset was used. */
  usedFallback: boolean;
}

const FALLBACK_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const FALLBACK_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

interface ZoneFormatters {
  main: Intl.DateTimeFormat;
  offset: Intl.DateTimeFormat;
}

const formatterCache = new Map<string, ZoneFormatters>();

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function hasIntl(): boolean {
  return typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function';
}

/** Test hook: drop cached formatters so Intl stubs take effect. */
export function clearClockFormatterCachesForTests(): void {
  formatterCache.clear();
}

export function detectSystemTimeZone(): string {
  if (!hasIntl()) return '';
  try {
    const resolved = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof resolved === 'string' ? resolved : '';
  } catch {
    return '';
  }
}

/**
 * Effective zone for a render pass: explicit preference wins unless
 * auto-detect is on; '' means "no usable zone" and routes formatting to the
 * UTC-offset fallback path.
 */
export function resolveClockTimeZone(preferred?: string, useSystemTimezone = true): string {
  const detected = detectSystemTimeZone();
  if (useSystemTimezone && detected) return detected;
  const explicit = typeof preferred === 'string' ? preferred.trim() : '';
  if (explicit) return explicit;
  return detected;
}

function buildZoneFormatters(timeZone: string): ZoneFormatters | null {
  try {
    const main = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZoneName: 'short',
    });
    const offset = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    });
    const pair = { main, offset };
    formatterCache.set(timeZone, pair);
    return pair;
  } catch {
    return null;
  }
}

function getZoneFormatters(timeZone: string): ZoneFormatters | null {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  return buildZoneFormatters(timeZone);
}

/** Parse "GMT", "GMT+08:00", "GMT-04:30" long-offset names into minutes east. */
function parseLongOffsetMinutes(value: string): number | null {
  const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(value);
  if (!match) return null;
  if (!match[1]) return 0;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  const magnitude = hours * 60 + minutes;
  return match[1] === '-' ? -magnitude : magnitude;
}

/**
 * Offset fallback when the long-offset name cannot be parsed: compare the
 * zone's wall clock (from formatter parts) with UTC wall time at the same
 * instant and normalize to (-12h, 12h]. Ambiguous only beyond ±12h zones.
 */
function deriveOffsetMinutesFromParts(
  now: number,
  hour: number,
  minute: number,
  second: number,
): number {
  const utc = new Date(now);
  const utcSeconds =
    utc.getUTCHours() * 3600 + utc.getUTCMinutes() * 60 + utc.getUTCSeconds();
  const zoneSeconds = hour * 3600 + minute * 60 + second;
  let deltaMs = ((zoneSeconds - utcSeconds) * 1000 + DAY_MS) % DAY_MS;
  if (deltaMs > DAY_MS / 2) deltaMs -= DAY_MS;
  return Math.round(deltaMs / 60000);
}

function formatOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const magnitude = Math.abs(offsetMinutes);
  const hours = Math.floor(magnitude / 60);
  const minutes = magnitude % 60;
  return `UTC${sign}${pad2(hours)}:${pad2(minutes)}`;
}

function snapshotFromSystemOffset(now: number, requestedZone: string): ClockSnapshot {
  // UTC-offset fallback (US-01 exception clause): without a usable Intl
  // formatter for the requested zone we cannot resolve arbitrary IANA zones,
  // so we render the system zone via Date.getTimezoneOffset() arithmetic and
  // flag the fallback so the UI can badge it.
  const instant = new Date(now);
  const utcOffsetMinutes = -instant.getTimezoneOffset();
  const shifted = new Date(now + utcOffsetMinutes * 60_000);
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const weekday = FALLBACK_WEEKDAYS[shifted.getUTCDay()];
  const month = FALLBACK_MONTHS[shifted.getUTCMonth()];
  const day = shifted.getUTCDate();
  const year = shifted.getUTCFullYear();
  return {
    now,
    timeZone: requestedZone || detectSystemTimeZone() || 'UTC',
    timeLabel: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    hour,
    minute,
    second,
    dateLabel: `${weekday}, ${month} ${pad2(day)}, ${year}`,
    zoneLabel: formatOffsetLabel(utcOffsetMinutes),
    utcOffsetMinutes,
    usedFallback: true,
  };
}

/** Format a wall-clock snapshot for `now` (epoch ms) in `timeZone` (IANA). */
export function formatWallClock(now: number, timeZone?: string): ClockSnapshot {
  const zone = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : '';
  if (!zone) return snapshotFromSystemOffset(now, zone);
  const formatters = getZoneFormatters(zone);
  if (!formatters) return snapshotFromSystemOffset(now, zone);

  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = formatters.main.formatToParts(new Date(now));
  } catch {
    return snapshotFromSystemOffset(now, zone);
  }

  const byType = new Map<string, string>();
  for (const part of parts) byType.set(part.type, part.value);

  const hourPart = byType.get('hour') ?? '0';
  const minutePart = byType.get('minute') ?? '0';
  const secondPart = byType.get('second') ?? '0';
  const hour = Number(hourPart);
  const minute = Number(minutePart);
  const second = Number(secondPart);

  const weekday = byType.get('weekday') ?? '';
  const month = byType.get('month') ?? '';
  const day = byType.get('day') ?? '';
  const year = byType.get('year') ?? '';
  const dateLabel =
    weekday && month && day && year ? `${weekday}, ${month} ${day}, ${year}` : '';

  let utcOffsetMinutes: number | null = null;
  try {
    const offsetParts = formatters.offset.formatToParts(new Date(now));
    const offsetName = offsetParts.find(
      (part) => part.type === 'timeZoneName',
    )?.value;
    if (typeof offsetName === 'string') {
      utcOffsetMinutes = parseLongOffsetMinutes(offsetName);
    }
  } catch {
    utcOffsetMinutes = null;
  }
  if (utcOffsetMinutes === null) {
    utcOffsetMinutes = deriveOffsetMinutesFromParts(now, hour, minute, second);
  }

  const shortZone = byType.get('timeZoneName');
  const zoneLabel = shortZone && shortZone.trim() ? shortZone : formatOffsetLabel(utcOffsetMinutes);

  return {
    now,
    timeZone: zone,
    timeLabel: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    hour,
    minute,
    second,
    dateLabel,
    zoneLabel,
    utcOffsetMinutes,
    usedFallback: false,
  };
}

/** Epoch ms of the next whole-second boundary at/after alignment math uses. */
export function nextSecondDeadline(now: number): number {
  return Math.floor(now / 1000) * 1000 + 1000;
}

/** requestAnimationFrame is display-only (US-01): paint alignment, never time. */
export function scheduleDisplayRefresh(callback: () => void): void {
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf === 'function') {
    raf(() => callback());
    return;
  }
  callback();
}

export interface ClockTicker {
  stop(): void;
  resync(): void;
}

/**
 * Drives display refreshes for the live clock.
 *
 * - Every wake recomputes from `Date.now()` and re-aligns to the next second
 *   boundary: wake timers are triggers, never an accumulated clock.
 * - While `document.hidden`, no wake is scheduled; the `visibilitychange`
 *   listener fires an immediate resync on return, so a hidden jump shows the
 *   correct time the moment the tab is visible again.
 * - `focus` and `online` listeners trigger the same immediate resync (system
 *   clock changes, sleep/wake, connection restores).
 */
export function createWallClockTicker(onResync: () => void): ClockTicker {
  const doc = typeof document !== 'undefined' ? document : null;
  const win = typeof window !== 'undefined' ? window : null;

  let stopped = false;
  let wakeHandle: ReturnType<typeof setTimeout> | null = null;

  const clearWake = (): void => {
    if (wakeHandle !== null) {
      clearTimeout(wakeHandle);
      wakeHandle = null;
    }
  };

  const fire = (): void => {
    wakeHandle = null;
    if (stopped) return;
    onResync();
    schedule();
  };

  const schedule = (): void => {
    clearWake();
    if (stopped) return;
    if (doc && doc.hidden) return;
    const delay = Math.max(nextSecondDeadline(Date.now()) - Date.now() + 2, 0);
    wakeHandle = setTimeout(fire, delay);
  };

  const handleResync = (): void => {
    if (stopped) return;
    onResync();
    schedule();
  };

  const handleVisibilityChange = (): void => {
    if (stopped) return;
    if (doc && doc.hidden) {
      clearWake();
      return;
    }
    handleResync();
  };

  if (doc) doc.addEventListener('visibilitychange', handleVisibilityChange);
  if (win) {
    win.addEventListener('focus', handleResync);
    win.addEventListener('online', handleResync);
  }

  schedule();

  return {
    stop(): void {
      stopped = true;
      clearWake();
      if (doc) doc.removeEventListener('visibilitychange', handleVisibilityChange);
      if (win) {
        win.removeEventListener('focus', handleResync);
        win.removeEventListener('online', handleResync);
      }
    },
    resync(): void {
      handleResync();
    },
  };
}
