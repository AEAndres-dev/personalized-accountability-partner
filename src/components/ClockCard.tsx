// src/components/ClockCard.tsx — T-03 live-clock widget (F-01 / US-01).
//
// Display-only card: tabular numerals (04 §8), role="timer" with
// aria-live="off" (04 §7 — no per-second announcements), timezone + date
// labels, and a badge when the UTC-offset fallback path is active.

import { useClock } from '../hooks/useClock';

export interface ClockCardProps {
  /** Explicit IANA zone; honored when useSystemTimezone is false. */
  timeZone?: string;
  /** Default true: auto-detect the browser timezone. */
  useSystemTimezone?: boolean;
}

export function ClockCard({ timeZone, useSystemTimezone = true }: ClockCardProps) {
  const snapshot = useClock({ timeZone, useSystemTimezone });
  const isoTimestamp = new Date(snapshot.now).toISOString();

  return (
    <section className="clock-card" aria-label="Live clock">
      <time
        className="clock-time tabular"
        role="timer"
        aria-live="off"
        dateTime={isoTimestamp}
      >
        {snapshot.timeLabel}
      </time>
      <p className="clock-date">{snapshot.dateLabel}</p>
      <p className="clock-zone">
        {snapshot.zoneLabel} · {snapshot.timeZone}
      </p>
      {snapshot.usedFallback ? (
        <p className="clock-fallback-badge">UTC-offset fallback (Intl unavailable)</p>
      ) : null}
    </section>
  );
}
