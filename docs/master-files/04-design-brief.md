---
title: Design Brief & System Specification: Personalized Accountability Partner
type: master-file
tags: [master-file, design, tokens, a11y, aidlc, personalized-accountability-partner]
version: "1.4"
date: 2026-12-24
status: ready-for-audit v1.4 — M-02 closed (P2 / Deferred (F-10) badges for Light mode semantics and Theme toggle); spec-complete; AGY lock required
owner_planner: "@product-discovery-ideation"
auditor: antigravity
target_repo_path: "docs/master-files/04-design-brief.md"
---

# Design Brief & System Specification: Personalized Accountability Partner

> **Scope Rule:** This document defines **visual identity, semantic tokens, component behavior, and accessibility**. Do not duplicate business requirements (`01-prd.md`) or implementation tasks (`06-implementation-plan.md`).

---

## 1. Document Control

| Field | Value |
|---|---|
| **Project Name** | Personalized Accountability Partner |
| **Planner Owner** | @product-discovery-ideation |
| **Technical Reviewer** | @senior-system-architect |
| **References** | [01-prd.md](01-prd.md) | [03-app-flow.md](03-app-flow.md) |

---

## 2. Aesthetic Vision & Brand/Companion Voice

- **Visual Direction:** Calm, focused dark-first Bento dashboard — warm charcoal surfaces, crisp tabular numerals, zero visual clutter. Single-column on mobile, 2-column grid on tablet, main Bento grid + persistent right side-panel on desktop. High contrast for glanceable timers; subtle depth via elevation shadows.
- **Companion / Microcopy Voice:** Encouraging, concise, grounded — never preachy or verbose. Uses second-person ("You're on a roll"), present tense, 1-2 sentences max. Celebrates micro-wins ("Focus session complete — that's 3 today 🔥"). No exclamation overload; warmth through consistency.

---

## 3. Semantic Color Tokens

Define semantic CSS custom properties (support Dark + Light mode; avoid hardcoded hexes in components):

```css
:root {
  /* Dark mode (default) */
  --bg-canvas: #0f1115;
  --bg-surface: #171a21;
  --bg-elevated: #1f242d;
  --bg-overlay: rgba(15, 17, 21, 0.85);
  
  --text-primary: #f3f4f6;
  --text-secondary: #d1d5db;
  --text-muted: #9ca3af;
  --text-inverse: #111827;
  
  --border-subtle: #2a303c;
  --border-default: #374151;
  --border-focus: #6366f1;
  
  --accent-primary: #6366f1;      /* Indigo - primary actions */
  --accent-secondary: #8b5cf6;    /* Violet - secondary */
  --accent-tertiary: #06b6d4;     /* Cyan - info/weather */
  
  --status-success: #22c55e;      /* Green - complete, streak */
  --status-warning: #f59e0b;      /* Amber - break, pending */
  --status-danger: #ef4444;       /* Red - alarm, error */
  --status-info: #3b82f6;         /* Blue - neutral info */
  
  /* Focus ring */
  --focus-ring: 0 0 0 3px rgba(99, 102, 241, 0.4);
  
  /* Shadows */
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.3);
  --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.4), 0 2px 4px -1px rgba(0,0,0,0.2);
  --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.4), 0 4px 6px -2px rgba(0,0,0,0.2);
  --shadow-xl: 0 20px 25px -5px rgba(0,0,0,0.5), 0 10px 10px -5px rgba(0,0,0,0.2);
}

/* Light mode overrides — P2 / Deferred (F-10): content-free placeholders so the light path never yields undefined tokens; not required to pass the P0 audit gate. */
@media (prefers-color-scheme: light) {
  :root {
    --bg-canvas: #f8fafc;
    --bg-surface: #ffffff;
    --bg-elevated: #f1f5f9;
    --bg-overlay: rgba(248, 250, 252, 0.9);
    
    --text-primary: #0f172a;
    --text-secondary: #334155;
    --text-muted: #64748b;
    --text-inverse: #f8fafc;
    
    --border-subtle: #e2e8f0;
    --border-default: #cbd5e1;
    --border-focus: #6366f1;
    
    --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
    --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06);
    --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -2px rgba(0,0,0,0.05);
    --shadow-xl: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
  }
}
```

---

## 4. Typography Scale & Base-4 Spacing Grid

- **Font Families:**
  - `UI Sans: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
  - `Tabular / Clock / Timers / Streak: "JetBrains Mono", "SF Mono", "Fira Code", monospace`
  - `AI Companion: "Inter", system-ui (same as UI but slightly larger line-height)`
- **Scale (1.25 ratio):** `xs: 0.75rem (12px)`, `sm: 0.875rem (14px)`, `base: 1rem (16px)`, `lg: 1.25rem (20px)`, `xl: 1.5rem (24px)`, `2xl: 2rem (32px)`, `display: 3rem (48px)`
- **Clock/Timer Display:** `display` (3rem) for main clock; `2xl` (2rem) for Pomodoro; `xl` (1.5rem) for alarm next-time
- **Spacing Grid (Base-4):** `4px, 8px, 12px, 16px, 24px, 32px, 48px, 64px`
- **Radii:** `sm: 6px`, `md: 10px`, `lg: 14px`, `xl: 18px`, `full: 9999px`
- **Container Max-Width:** `1200px` (Desktop Bento grid)

---

## 5. Layout & Responsive Breakpoints

| Breakpoint | Width | Layout Behavior |
|---|---|---|
| **Mobile** | `< 640px` | Single-column stack; collapsible AI side-panel as bottom drawer (swipe up / button toggle); all widgets full-width cards |
| **Tablet** | `640px – 1024px` | 2-column grid (Clock+Alarms | Pomodoro+Weather+Tasks); AI side-panel as right drawer (slide-in) |
| **Desktop** | `> 1024px` | Main Bento grid (3-4 columns) + persistent right AI side-panel (320px fixed); sticky header with clock |

**Bento Grid Areas (Desktop):**
```
┌─────────────────────────────────────┬──────────────┐
│ Live Clock (span 2)                 │              │
├─────────────┬─────────────┬─────────┤  AI Companion│
│ Time-In/Out │ Pomodoro    │ Weather │  (sticky,    │
├─────────────┼─────────────┼─────────┤   320px)     │
│ Top-3 Tasks │ Streak      │  (span 2)              │
└─────────────┴─────────────┴─────────┴──────────────┘
```

---

## 6. Core Component Behavior & States

| Component | Variants | Required States |
|---|---|---|
| **Button** | `Primary, Secondary, Ghost, Danger, Icon` | `Default, Hover, Focus-Visible, Disabled, Loading` |
| **Input / Select** | `Text, Time, Search, Timezone` | `Default, Focus, Error (inline message), Disabled` |
| **Widget Card** | `Standard, Highlighted (active alarm/timer)` | `Default, Loading (skeleton), Empty, Error/Stale` |
| **Alert / Modal** | `Toast, Alarm Banner (full-width), Dialog, Drawer` | `Dismissible, Keyboard-trapped (Esc to close), Focus-restore` |
| **Timer Display** | `Clock, Pomodoro, Countdown` | `Running, Paused, Complete (celebration flash), Error` |
| **Toggle / Switch** | `Alarm On/Off, Geolocation` (P0) · `Theme` (**P2 / Deferred (F-10)** — follow the OS `prefers-color-scheme` by default; add a manual toggle only after the P0 tier ships) | `Default, Focus, Disabled, Loading (async)` |
| **Streak Badge** | `Current, Longest` | `Default, New Record (pulse animation)` |

---

## 7. Accessibility Baseline (WCAG 2.1 AA)

- **Contrast:** `>= 4.5:1` for normal text; `>= 3:1` for large text (>=18pt/24px) and UI controls. All token pairs verified in both Dark/Light modes.
- **Keyboard Navigation:** Full `Tab` / `Shift+Tab` order; visible `:focus-visible` ring using `--focus-ring`; `Esc` closes modals/drawers; `Enter`/`Space` activates buttons; arrow keys for timer adjustments.
- **Timers & Live Regions:** Use `aria-live="polite"` for status changes (session complete, streak update, alarm fired) — NOT for every second tick. Respect `prefers-reduced-motion` (disable celebration pulses, timer animations).
- **Screen Readers:** Semantic HTML (`<header>`, `<main>`, `<aside>`, `<section>`); `aria-label` on icon-only buttons; `role="timer"` + `aria-live="off"` on counting displays (polite announcements only on milestones).
- **Color Independence:** Never rely on color alone — pair status with icon (✅ complete, ⚠️ break, 🔔 alarm) or text label.

---

## 8. Visual Quality Guardrails

- Use `font-variant-numeric: tabular-nums` on **all** clocks, countdowns, streak counters, and temperature displays so digits never jitter.
- Never rely on color alone to convey status (pair with icon or text label).
- Timer completion: subtle "pulse" scale(1.02) + color flash to success green (200ms) — respect `prefers-reduced-motion`.
- AI Companion typing indicator: 3-dot bounce animation (600ms loop) — CSS only, no JS interval.
- Alarm banner: full-viewport overlay with high-contrast background, large timer display, prominent "Dismiss" + "Snooze 5m" buttons.
- Skeleton loaders: match exact widget dimensions; shimmer animation (1.5s) using CSS gradient.

---

## 9. Icon System

- **Source:** Lucide React (tree-shakable, consistent stroke width 2px)
- **Key Icons:** `Clock`, `AlarmClock`, `Timer`, `Sun`, `Cloud`, `CloudRain`, `MessageSquare`, `Flame`, `Target`, `CheckCircle`, `Plus`, `Trash2`, `GripVertical`, `Settings`, `Download`, `Upload`, `Bell`, `BellOff`, `MapPin`, `RotateCcw`, `Moon`, `Monitor`
- **App/PWA icons (separate from UI icons):** 192×192 and 512×512 PNG with `purpose: "any maskable"`; keep artwork inside the central 80% safe zone so the maskable crop never clips it. Also export 180×180 `apple-touch-icon.png` and a `favicon.ico`. The manifest must declare only sizes the exported files actually have — no 1×1 placeholder files.

---

## 10. Animation & Motion Tokens

```css
:root {
  --duration-instant: 0ms;
  --duration-fast: 150ms;
  --duration-base: 250ms;
  --duration-slow: 350ms;
  --duration-slower: 500ms;
  
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* Reduced motion */
@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0ms;
    --duration-base: 0ms;
    --duration-slow: 0ms;
    --duration-slower: 0ms;
  }
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

> [!NOTE] Optional Module A (multi-theme whitelabel) is not applicable; motion/micro-interaction specs are consolidated in Section 10.
