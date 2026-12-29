// tests/components/ClockCard.test.tsx — T-03 widget acceptance (F-01 / US-01):
// tabular-nums markup with role="timer" and aria-live="off", timezone + date
// labels, immediate re-render on timezone change without reload, the
// UTC-offset fallback badge, and the tabular-nums rules in src/index.css.

import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClockCard } from '../../src/components/ClockCard';

const BASE_INSTANT = Date.UTC(2026, 11, 29, 3, 4, 5);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE_INSTANT);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ClockCard', () => {
  it('renders a tabular, non-live timer with zone and date labels', () => {
    render(<ClockCard timeZone="Asia/Manila" useSystemTimezone={false} />);
    const timer = screen.getByRole('timer');
    expect(timer.textContent).toBe('11:04:05');
    expect(timer.className).toContain('clock-time');
    expect(timer.className).toContain('tabular');
    expect(timer.getAttribute('aria-live')).toBe('off');
    expect(screen.getByText(/Tuesday, Dec 29, 2026/)).toBeTruthy();
    expect(screen.getByText(/Asia\/Manila/)).toBeTruthy();
    expect(screen.queryByText(/UTC-offset fallback/)).toBeNull();
  });

  it('re-renders the new timezone immediately without a reload', () => {
    const { rerender } = render(
      <ClockCard timeZone="Asia/Manila" useSystemTimezone={false} />,
    );
    expect(screen.getByRole('timer').textContent).toBe('11:04:05');

    rerender(<ClockCard timeZone="Asia/Tokyo" useSystemTimezone={false} />);
    expect(screen.getByRole('timer').textContent).toBe('12:04:05');
    expect(screen.getByText(/Asia\/Tokyo/)).toBeTruthy();
  });

  it('badges the UTC-offset fallback when the zone cannot be formatted', () => {
    render(<ClockCard timeZone="Not/AZone" useSystemTimezone={false} />);
    expect(screen.getByText(/UTC-offset fallback/)).toBeTruthy();
    const timer = screen.getByRole('timer');
    expect(timer.className).toContain('tabular');
    // Fallback time matches Date.getTimezoneOffset() arithmetic at this instant.
    const offsetMinutes = -new Date(BASE_INSTANT).getTimezoneOffset();
    const shifted = new Date(BASE_INSTANT + offsetMinutes * 60_000);
    const expected = `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(
      shifted.getUTCMinutes(),
    ).padStart(2, '0')}:${String(shifted.getUTCSeconds()).padStart(2, '0')}`;
    expect(timer.textContent).toBe(expected);
  });

  it('auto-detects the system timezone by default', () => {
    render(<ClockCard />);
    const timer = screen.getByRole('timer');
    expect(timer.textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(screen.getByRole('timer').getAttribute('aria-live')).toBe('off');
  });

  it('keeps tabular-nums rules in src/index.css for clocks and timers', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(/\[role='timer'\]\s*{[^}]*font-variant-numeric:\s*tabular-nums/.test(css)).toBe(true);
    expect(/\.clock-time\s*{[^}]*font-variant-numeric:\s*tabular-nums/.test(css)).toBe(true);
    expect(/\.tabular,/.test(css)).toBe(true);
  });
});
