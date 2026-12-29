---
title: App Flow & User Story Specification: Personalized Accountability Partner
type: master-file
tags: [master-file, app-flow, ears, aidlc, personalized-accountability-partner]
version: "1.5"
date: 2026-12-24
status: Locked (v1.5 — M-04 closed (focus→long-break state transition; AI timeout >3s); spec-complete; AGY approved 2026-12-24)
owner_planner: "@product-discovery-ideation"
auditor: antigravity
target_repo_path: "docs/master-files/03-app-flow.md"
---

# App Flow & User Story Specification: Personalized Accountability Partner

> **Scope Rule:** This document defines **user journeys, state transitions, EARS acceptance criteria, and edge states**. Entity names must match `02-trd.md`.

---

## 1. Document Control

| Field | Value |
|---|---|
| **Project Name** | Personalized Accountability Partner |
| **Planner Owner** | @product-discovery-ideation |
| **QA Reviewer** | @qa-code-safety-engineer |
| **References** | [01-prd.md](01-prd.md) | [02-trd.md](02-trd.md) |

---

## 2. High-Level User Journey Map

```mermaid
flowchart LR
    Entry["App Launch / Dashboard"] --> Clock["Live Clock (PHT / Local TZ)"]
    Entry --> TimeInOut["Time-In / Time-Out Alarms"]
    Entry --> Pomodoro["Pomodoro Timer"]
    Entry --> Weather["Weather Widget"]
    Entry --> AICompanion["AI Companion Side-Panel"]
    Entry --> Top3["Daily Top-3 Focus Tasks"]
    Entry --> Streak["Consistency Streak Counter"]
    Clock --> Session["Active Work Session"]
    TimeInOut --> Session
    Pomodoro --> Session
    Session --> Complete["Session / Task Completed"]
    Complete --> Feedback["AI Companion / Streak Update"]
    Feedback --> Entry
```

---

## 3. Core State Machine

```mermaid
stateDiagram-v2
    [*] --> Idle: App Load
    Idle --> ClockRunning: Time-In Triggered
    ClockRunning --> TimeOutArmed: Time-Out Scheduled
    Idle --> PomodoroFocus: User Starts Focus
    PomodoroFocus --> PomodoroShortBreak: Focus Complete (cycles < 4)
    PomodoroShortBreak --> PomodoroFocus: Short Break Done (cycles < 4)
    PomodoroFocus --> PomodoroLongBreak: 4th Focus Cycle Complete (cycles = 4)
    PomodoroLongBreak --> PomodoroFocus: Long Break Done
    PomodoroFocus --> Paused: User Pauses
    Paused --> PomodoroFocus: User Resumes
    PomodoroFocus --> Idle: User Stops / Reset
    ClockRunning --> Idle: Time-Out Triggered / Manual Time-Out
    TimeOutArmed --> Idle: Time-Out Fired
```

---

## 4. EARS-Formatted User Stories & Acceptance Criteria

### `US-01`: Live Clock (`P0`)

- **Ubiquitous:** The system SHALL display the current time in the user's configured timezone (PHT default, auto-detect browser TZ) with `font-variant-numeric: tabular-nums` so digits never jitter.
- **Event-Driven:** **WHEN** the user changes the timezone setting, **THE SYSTEM SHALL** immediately re-render the clock in the new timezone without page reload.
- **State-Driven:** **WHILE** the app is visible, **THE SYSTEM SHALL** update the clock on a 1-second tick and recompute from the wall clock on every `visibilitychange`, `focus`, and `online` event; `requestAnimationFrame` is display-only and pauses when hidden.
- **Exception-Driven:** **IF** the browser's `Intl.DateTimeFormat` is unsupported, **THEN THE SYSTEM SHALL** fall back to a UTC offset calculation using `Date.getTimezoneOffset()`.
- **State-Driven:** **WHILE** the tab is hidden, **THE SYSTEM SHALL** keep the displayed clock stale-but-correct-on-return and re-sync via `visibilitychange`/focus using `Date.now()`; alarm firing uses a wall-clock deadline (`endsAt - Date.now()`), and `performance.now()`/rAF are display-only.

### `US-02`: Time-In / Time-Out Alarm Clock (`P0`)

- **Event-Driven:** **WHEN** the user sets a Time-In schedule (e.g., 09:00 PHT) and enables it, **THE SYSTEM SHALL** attempt an audible (Web Audio API) + visual (full-screen banner + Notification API) alert when the wall-clock deadline passes while the app is running.
- **Event-Driven:** **WHEN** the user sets a Time-Out schedule (e.g., 18:00 PHT) and enables it, **THE SYSTEM SHALL** attempt the same pattern at the scheduled time while the app is running.
- **State-Driven:** **WHILE** an alarm is armed, **THE SYSTEM SHALL** display a "Next alarm: HH:MM" indicator in the UI.
- **Exception-Driven:** **IF** the tab is backgrounded or `Notification.permission === "denied"`, **THEN THE SYSTEM SHALL** use Web Audio API oscillator + in-app visual banner as primary alert; Notification API is enhancement only.
- **Exception-Driven:** **IF** the system clock drifts or the user changes system time, **THEN THE SYSTEM SHALL** re-calculate next alarm from `Date.now()` timestamp delta on each visibility change / focus event.
- **Exception-Driven:** **IF** the app or browser is closed at the scheduled time, **THEN THE SYSTEM SHALL NOT** fire an alert (a static PWA cannot wake a closed tab; Notification Triggers never shipped). F-02 is a best-effort reminder while the app is running, not safety-critical.
- **Event-Driven:** **WHEN** the user clicks "Snooze 5m" on the alarm banner, **THE SYSTEM SHALL** suppress the alarm for 5 minutes (`snoozeUntil = now + 5min`), persist `snoozeUntil` in the `alarms` IDB store so snooze survives reload, update the next-fire indicator, and re-arm the audio schedule; clearing `snoozeUntil` on dismiss or next fire.
- **Exception-Driven:** **IF** the app was backgrounded across the alarm time, **THEN THE SYSTEM SHALL** fire on the next wall-clock tick, `visibilitychange`, or `focus` — best-effort, up to ~60 s late under Chrome intensive throttling — and **SHALL NOT** fire a duplicate if already fired/acked (guard with `lastFiredAt`/episode id in the alarm record).
- **State-Driven:** **WHILE** an alarm is disarmed or snoozed, **THE SYSTEM SHALL** show "Next alarm: HH:MM" or "Snoozed until HH:MM" accordingly (never a stale time).

### `US-03`: Pomodoro Timer (`P0`)

- **Event-Driven:** **WHEN** the user clicks "Start Focus" (default 25 min), **THE SYSTEM SHALL** begin a countdown with millisecond precision, persist `endsAt = Date.now() + remainingMs` to the `pomodoro` IDB store, and use `performance.now()` only for in-frame drift.
- **Event-Driven:** **WHEN** focus timer reaches 0:00, **THE SYSTEM SHALL** auto-start a Short Break (default 5 min) and increment the completed focus cycle counter.
- **Event-Driven:** **WHEN** 4 focus cycles complete, **THE SYSTEM SHALL** auto-start a Long Break (default 15 min) and reset the cycle counter.
- **State-Driven:** **WHILE** timer is running, **THE SYSTEM SHALL** display `MM:SS` with tabular numerals and update the document title with remaining time (e.g., `12:34 | Focus`).
- **Event-Driven:** **WHEN** the user clicks "Pause", **THE SYSTEM SHALL** freeze the countdown, persist `remainingMs` + `lastTickAt` to the `pomodoro` IDB store (not localStorage), and resume by recomputing from the saved deadline.
- **Event-Driven:** **WHEN** the user clicks "Reset", **THE SYSTEM SHALL** return to Idle state with default durations and clear the `pomodoro` record.
- **Event-Driven:** **WHEN** the app reloads while a timer is running, **THE SYSTEM SHALL** restore the `pomodoro` record and continue from `endsAt - Date.now()`; if the deadline has passed, complete the current phase and advance the cycle.
- **Exception-Driven:** **IF** the tab is backgrounded or the app reloads during a timer, **THEN THE SYSTEM SHALL** compute elapsed time from `endsAt - Date.now()` on focus/reload and adjust remaining time (no drift). Never use `performance.now()` for persistence or firing.

### `US-04`: Live Weather Widget (`P0`)

- **Ubiquitous:** The system SHALL display current temperature, condition icon, and "feels like" for the configured city (default: Manila, PHT).
- **Event-Driven:** **WHEN** the user searches for a city, **THE SYSTEM SHALL** call Open-Meteo Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`) then Weather API (`https://api.open-meteo.com/v1/forecast`) and cache results in IndexedDB with 10-minute TTL.
- **Event-Driven:** **WHEN** the user enables "Use My Location", **THE SYSTEM SHALL** request `navigator.geolocation.getCurrentPosition()` and fetch weather for those coordinates.
- **State-Driven:** **WHILE** cached weather is fresh (<10 min), **THE SYSTEM SHALL** serve from IndexedDB without network request.
- **Exception-Driven:** **IF** Open-Meteo returns error / timeout (>5s AbortController), **THEN THE SYSTEM SHALL** show stale cached data with "Stale" badge + manual "Refresh" button.
- **Exception-Driven:** **IF** geolocation permission denied, **THEN THE SYSTEM SHALL** fall back to default city (Manila) with inline hint to search manually.

### `US-05`: Side-Panel AI Companion (`P0`)

- **Ubiquitous:** The system SHALL display a persistent right side-panel (Desktop) / bottom drawer (Mobile) with the AI companion's latest message.
- **Event-Driven:** **WHEN** the user clicks "New Note" or a scheduled check-in fires (e.g., hourly), **THE SYSTEM SHALL** request a positive encouragement note from the AI adapter.
- **Event-Driven:** **WHEN** a local OpenAI-compatible endpoint is configured (e.g., `http://localhost:11434/v1` or Unsloth Studio), **THE SYSTEM SHALL** call `/chat/completions` with a system prompt for "encouraging, concise, grounded accountability partner" and render the returned text as React content (no `dangerouslySetInnerHTML`).
- **Event-Driven:** **WHEN** no local endpoint is configured or the request fails (>3s timeout), **THE SYSTEM SHALL** serve a deterministic positive note from a curated offline array (zero network, works on public demo).
- **State-Driven:** **WHILE** the AI is generating, **THE SYSTEM SHALL** show a subtle typing indicator (ellipsis) without blocking the UI.
- **Exception-Driven:** **IF** the local endpoint returns non-2xx or invalid JSON, **THEN THE SYSTEM SHALL** silently fall back to offline array and log to console (no user-facing error).

### `US-06`: Daily Top-3 Focus Tasks (`P0`)

- **Event-Driven:** **WHEN** the user adds a task (max 3), **THE SYSTEM SHALL** persist it to the `tasks` IDB store with `id`, `text`, `completed`, `createdAt`, `completedAt`, and `order`, validated with Zod 4.6.7.
- **Event-Driven:** **WHEN** the user toggles a task complete, **THE SYSTEM SHALL** update `completed=true`, set `completedAt`, and recalculate streak eligibility.
- **Event-Driven:** **WHEN** the user deletes a task, **THE SYSTEM SHALL** remove it and allow a new task (maintaining max 3).
- **State-Driven:** **WHILE** viewing the dashboard, **THE SYSTEM SHALL** show all 3 tasks with checkboxes, strikethrough on complete, and drag-to-reorder.
- **Exception-Driven:** **IF** `tasks` read/parse fails (corrupt JSON or schema mismatch), **THEN THE SYSTEM SHALL** show a non-blocking toast, reset that store to an empty array, and back up the raw JSON before reset.

### `US-07`: Consistency / Streak Counter (`P0`)

- **Ubiquitous:** The system SHALL display the current streak (consecutive days with ≥1 Top-3 task completed) and longest streak.
- **Event-Driven:** **WHEN** the user completes their first task of the day (local date), **THE SYSTEM SHALL** increment `currentStreak` if yesterday had a completion; otherwise set `currentStreak=1`.
- **Event-Driven:** **WHEN** `currentStreak > longestStreak`, **THE SYSTEM SHALL** update `longestStreak`.
- **State-Driven:** **WHILE** viewing the dashboard, **THE SYSTEM SHALL** show streak with flame icon 🔥 and tabular numerals.
- **Exception-Driven:** **IF** the user misses a day, **THE SYSTEM SHALL** reset `currentStreak=0` on next app load (no negative messaging).

### `US-08`: PWA Install + Offline Support (`P1`)

- **Event-Driven:** **WHEN** the app meets PWA criteria (manifest, HTTPS/localhost, Service Worker), **THE SYSTEM SHALL** show a non-intrusive "Install App" prompt after 30s engagement.
- **State-Driven:** **WHILE** offline, **THE SYSTEM SHALL** serve all static assets (HTML, JS, CSS, icons, offline fallback notes) from Service Worker cache-first strategy.
- **Exception-Driven:** **IF** a network request fails while offline, **THE SYSTEM SHALL** show "Offline" indicator on Weather and AI Companion widgets; core timers/clock/tasks continue working.

### `US-09`: JSON Import/Export (`P1`)

- **Event-Driven:** **WHEN** the user clicks "Export Data", **THE SYSTEM SHALL** download a `accountability-partner-backup-YYYY-MM-DD.json` containing all seven entities (`settings`, `tasks`, `streaks`, `weatherCache`, `aiHistory`, `pomodoro`, `alarms`).
- **Event-Driven:** **WHEN** the user selects a JSON file to import, **THE SYSTEM SHALL** validate every store with Zod 4.6.7, merge or replace per user choice, and persist; invalid files leave current data unchanged.
- **Exception-Driven:** **IF** import JSON fails schema validation, **THEN THE SYSTEM SHALL** show inline error with details; original data unchanged.

---

## 5. Screen & Widget Edge-State Matrix

| Widget / Screen | Default | Loading | Empty | Error | Offline / Fallback |
|---|---|---|---|---|---|
| **Live Clock** | Current time (tabular) | — | — | Fallback to UTC offset calc | Works fully offline |
| **Time-In/Out Alarms** | Next alarm time / "No alarms set" | — | "No alarms configured" | "Alarm failed — check audio permission" | In-app audio + banner works while the app is running; closed tab = no alert |
| **Pomodoro Timer** | 25:00 Focus / Start button | — | — | "Timer drift corrected" (auto) | Works fully offline |
| **Weather Widget** | Current temp + icon (cached) | Skeleton cards | "Search a city" | Stale badge + Retry button | Stale cached data + badge |
| **AI Companion** | Latest note / "Click for encouragement" | Typing ellipsis | "No notes yet" | Silent fallback to offline array | Offline array (deterministic) |
| **Top-3 Tasks** | 3 empty slots + "Add task" | — | "No tasks — add your top 3" | "Corrupt data — reset" (toast) | Works fully offline |
| **Streak Counter** | 🔥 0 / Longest: 0 | — | — | — | Works fully offline |

---

## 6. Global Exception & Recovery Matrix

| Condition | Detection | User-Facing Behavior | Recovery Action |
|---|---|---|---|
| **Corrupt Local Storage / IndexedDB** | `JSON.parse` failure / `IDBObjectStore` error | Non-blocking toast; reset affected store to safe defaults | Backup raw JSON before reset; log to console |
| **Network / API Timeout** | `AbortController` > 5s (Weather); > 3s (AI) | Show stale/fallback badge; inline "Retry" | Manual retry button; exponential backoff |
| **Permission Denied (Notifications)** | `Notification.permission === "denied"` | In-app visual + audio alert via Web Audio API | Settings hint: "Enable notifications for system alerts" |
| **Permission Denied (Geolocation)** | `GeolocationPositionError.PERMISSION_DENIED` | Fallback to default city (Manila) | Inline "Search city manually" link |
| **Audio Context Suspended** | `AudioContext.state === "suspended"` | Auto-resume on first user interaction | `audioContext.resume()` on click/keydown; verify `state === "running"`, fall back to banner/notification |
| **App closed / alarm time missed** | App not running or static PWA cannot wake | No alert; next open shows "Missed alarm — set a new reminder" or the next daily occurrence | Clarify reminder scope in settings; no closed-tab guarantee |
| **v1 settings alarm fields** | Legacy keys `timeInEnabled`/`timeInTime`/`timeOutEnabled`/`timeOutTime` present | Migrate to `alarms` records on first load; drop legacy keys | Idempotent v1→v2 migration; re-runnable |
| **Service Worker Update Found** | `registration.updatefound` | Toast: "New version available — refresh" | `skipWaiting()` + `clients.claim()` + reload prompt |

---


