---
title: Technical Requirement Document (TRD): Personalized Accountability Partner
type: master-file
tags: [master-file, trd, architecture, aidlc, personalized-accountability-partner]
version: "1.6"
date: 2026-12-24
status: Locked (v1.6 — L-01 closed (CSP adds `http://127.0.0.1:*`); §6.2 audio-clock vs wall-clock deadline disambiguated; C-01 doc half / C-03 closed; specialist sign-off recorded 2026-12-23 (conditional research scope); AGY approved 2026-12-24)
owner_planner: "@senior-system-architect"
auditor: antigravity
target_repo_path: "docs/master-files/02-trd.md"
---

# Technical Requirement Document (TRD): Personalized Accountability Partner

> **Scope Rule:** This document is the **single source of truth** for system architecture, verified tech stack, data/state schemas, and API/adapter contracts. Do not duplicate schemas into `AGENTS.md`.

---

## 1. Document Control

| Field | Value |
|---|---|
| **Project Name** | Personalized Accountability Partner |
| **Planner Owner** | @senior-system-architect |
| **Fact-Checker** | @ground-truth-mcp-research-specialist |
| **PRD Reference** | [01-prd.md](01-prd.md) |
| **Research Brief** | [research-brief.md](research-brief.md) |

---

## 2. System Architecture

```mermaid
flowchart TD
    UI["Client UI / Components
(React 19 + TypeScript)"]
    State["Local State & Persistence
(Zustand + IndexedDB via idb)"]
    Services["Domain Services
(Timers, Alarms, Formatting, Scheduler)"]
    ExtAPI["External APIs
(Open-Meteo Geocoding + Forecast)"]
    AI["AI Adapter Interface
(Local LLM -> Offline Fallback)"]
    SW["Service Worker
(Workbox via vite-plugin-pwa)"]
    
    UI --> State
    UI --> Services
    UI --> AI
    Services --> ExtAPI
    Services --> State
    Services --> AI
    SW --> ExtAPI
    SW -.-> UI
```

**Architecture Principles:**
- **Local-first**: All state lives in browser (IndexedDB + localStorage); zero backend.
- **Offline-capable**: Service Worker caches app shell + API responses; core features work offline.
- **Pluggable AI**: Strategy pattern for AI adapter; local endpoint preferred, deterministic offline fallback.
- **Timer accuracy**: schedule on wall-clock deadlines (`endsAt = Date.now() + remainingMs`) and recompute on every tick, `visibilitychange`, `focus`, and `online`; use one `AudioContext`, one oscillator per firing, kept running while an alarm may fire (resume and verify if autoplay-suspended, else banner/notification), never as the durability clock. `performance.now()` is in-frame drift only. A static PWA cannot wake a closed tab (Notification Triggers never shipped); background firing is best-effort (foreground ≈±500 ms; background up to ~60 s late under Chrome intensive throttling, no OS guarantee).
- **Zero secrets**: No API keys in client bundle; Open-Meteo requires none; local AI endpoints use localhost.

---

## 3. Verified Tech Stack Matrix

All versions verified by `@ground-truth-mcp-research-specialist` (see `research-brief.md`):

| Layer | Choice & Version (resolved) | Rationale | Verification Source |
|---|---|---|---|
| **Framework** | Vite 6.4.6 + React 19.3.1 + TypeScript 5.9.3 | SPA/PWA purpose-built; static export native; smallest build | Vite/React/TS docs |
| **Routing** | React Router 7.18.8 (client-only) | Single-page dashboard; no SSR needed | React Router docs |
| **State Management** | Zustand 5.1.1 + IndexedDB persistence middleware | Lightweight, async, no boilerplate | Zustand docs |
| **Persistence** | IndexedDB via `idb` 8.0.4 + localStorage (settings mirror only) | Quota-safe (60% disk vs 5MB); async; portable JSON export | MDN Storage API, idb docs |
| **PWA** | `vite-plugin-pwa` 0.21.2 + Workbox 7.4.1 | Zero-config SW + manifest; proven; runtime caching | vite-plugin-pwa/Workbox docs |
| **Styling** | CSS Custom Properties (Design Tokens) + optional Tailwind v4 (not installed) | Tokens in `:root`; no runtime overhead; dark/light native | CSS Custom Props, Tailwind docs |
| **Icons** | Lucide React 0.460.0 | Tree-shakable, consistent 2px stroke | Lucide docs |
| **Date/Time** | date-fns 4.4.0 + `Intl.DateTimeFormat` | Lightweight, timezone-aware, tabular-nums friendly | date-fns docs, MDN Intl |
| **Validation** | Zod 4.6.7 (runtime; storage and AI payloads) | Schema validation with clear errors; migration hooks | Zod docs |
| **Testing** | Vitest 3.2.7 (final V3 patch; no further 3.x) + @testing-library/react 16.3.3 + @testing-library/jest-dom 6.9.1 + jsdom 25.0.1 | Fast unit/integration; timer/storage edge cases; coverage gates | Vitest/Testing Library docs |
| **A11y test** | axe-core 4.14.1 (dev/test-only, not runtime) | Automated WCAG scan in CI | axe-core docs |
| **Audit** | Lighthouse 13.9.1 (dev/CI; Chrome via setup step) + static PWA assertion script | Core categories (performance/accessibility/best-practices/SEO) for scores; static checks for manifest fields, 192/512 dimensions, and offline.html precache | Lighthouse docs; assertion script |
| **Lint/Format** | ESLint 9.39.5 + @eslint/js 9.39.5 + globals 14.0.0 + typescript-eslint 8.77.0 + Prettier 3.10.3 | Flat-config, type-aware linting; consistent formatting | ESLint/Prettier docs |
| **Hosting / CI** | Vercel or Cloudflare Pages (static) + GitHub Actions on Node 22 and 24 | $0 tier; HTTPS; SW header control; reproducible CI (not Node 26) | Vercel/CF Pages docs, actions/setup-node |

### package.json Dependencies (Locked)

```json
{
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "react-router-dom": "7.18.8",
    "zustand": "5.1.1",
    "idb": "8.0.4",
    "date-fns": "4.4.0",
    "lucide-react": "0.460.0",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "4.7.0",
    "vite": "6.4.6",
    "vite-plugin-pwa": "0.21.2",
    "workbox-precaching": "7.4.1",
    "workbox-routing": "7.4.1",
    "workbox-strategies": "7.4.1",
    "typescript": "5.9.3",
    "vitest": "3.2.7",
    "@vitest/coverage-v8": "3.2.7",
        "@testing-library/react": "16.3.3",
        "@testing-library/jest-dom": "6.9.1",
        "@types/react": "19.3.4",
        "@types/react-dom": "19.3.0",
        "jsdom": "25.0.1",
        "eslint": "9.39.5",
        "@eslint/js": "9.39.5",
        "globals": "14.0.0",
        "typescript-eslint": "8.77.0",
        "prettier": "3.10.3",
    "axe-core": "4.14.1",
    "lighthouse": "13.9.1"
  }
}
```

Exact pins are normative here; `package-lock.json` is authoritative for installs. CI runs `npm ci` plus an `npm ls` gate covering every 02 pin (zod 4.6.7, axe-core 4.14.1, lighthouse 13.9.1, @types/react 19.3.4, @types/react-dom 19.3.0, and the §3 table), failing on any drift. DOMPurify is intentionally **not** a dependency: AI notes render as React text (default escaping), and ESLint `no-restricted-syntax` bans `dangerouslySetInnerHTML` (no React plugin needed).

---

## 4. Data & State Schema (Storage-Agnostic)

**Canonical entity names and TypeScript interfaces. `03-app-flow.md` and `06-implementation-plan.md` must use these exact names.**

### 4.1 Storage Keys (IndexedDB Object Stores + localStorage)

| Store / Key | Scope | Description |
|---|---|---|
| `settings` (IDB) / `pap:settings:v1` (localStorage mirror) | App-wide | Timezone, theme, preferences, AI endpoint config (no alarm fields — `alarms` is canonical) |
| `tasks` (IDB) | Daily Top-3 | Task CRUD, completion, streak linkage |
| `streaks` (IDB) | Daily | Date-keyed completion records for streak calculation |
| `weatherCache` (IDB) | Weather | City-keyed cached responses (10-min TTL) |
| `aiHistory` (IDB) | AI Companion | Timestamp-keyed note history (last 50) |
| `pomodoro` (IDB) | Timer | Single running-timer record (keyPath `'id'`, id = `'current'`); phase, remainingMs, totalMs, cycles, endsAt/lastTickAt; included in export/import |
| `alarms` (IDB) | Time-In/Time-Out | **Canonical schedule store**; one record per kind (`id` = 'time-in'/'time-out'), keyPath `'id'`; holds `enabled`, `time`, `soundEnabled`, `volume`, `nextFireTimestamp`, `snoozeUntil`, duplicate guard. See §4.3 |

`pomodoro` is the only timer state persisted across reload; `settings` remains the localStorage mirror (theme, timezone, preferences), not the alarm source of truth. Export/import must include all seven stores; no entity is localStorage-only except the settings mirror.

### 4.2 TypeScript Interfaces

```typescript
// src/types/index.ts — SINGLE SOURCE OF TRUTH

// ============================================
// SETTINGS
// ============================================
export interface AppSettings {
  // Timezone
  timezone: string;                    // IANA tz, e.g., "Asia/Manila" (default)
  useSystemTimezone: boolean;          // true = auto-detect via Intl
  
  // Theme
  theme: 'dark' | 'light' | 'system';  // default: 'dark'
  
  // Time-In / Time-Out Alarms
    // Canonical in the `alarms` store (§4.3): enabled/time/soundEnabled/volume/snoozeUntil/nextFireTimestamp.
    // v1 settings fields (timeInEnabled/timeInTime/timeOutEnabled/timeOutTime/alarmSoundEnabled/alarmVolume)
    // are migrated into `alarms` on first load and must not be read as live settings.
  
  // Pomodoro
  pomodoroFocusMinutes: number;        // default: 25
  pomodoroShortBreakMinutes: number;   // default: 5
  pomodoroLongBreakMinutes: number;    // default: 15
  pomodoroAutoStartBreaks: boolean;    // default: true
  pomodoroAutoStartFocus: boolean;     // default: false
  
  // Weather
  weatherCity: string;                 // default: "Manila"
  weatherLatitude?: number;            // set if geolocation used
  weatherLongitude?: number;
  weatherUseGeolocation: boolean;      // default: false
  weatherUnit: 'celsius' | 'fahrenheit'; // default: 'celsius'
  
  // AI Companion
  aiEndpoint: string;                  // e.g., "http://localhost:11434/v1" or ""
  aiApiKey?: string;                   // optional, for Unsloth Studio; never in automatic backups; US-09 export redacts by default, explicit opt-in only
  aiModel?: string;                    // optional, e.g., "gpt-oss:20b"
  aiEnabled: boolean;                  // default: true
  aiCheckinIntervalMinutes: number;    // default: 60 (0 = disabled)
  
  // Metadata
  version: number;                     // schema version for migration
  updatedAt: string;                   // ISO-8601
}

export function createDefaultSettings(): AppSettings {
  return {
    timezone: 'Asia/Manila',
    useSystemTimezone: true,
    theme: 'dark',
    pomodoroFocusMinutes: 25,
    pomodoroShortBreakMinutes: 5,
    pomodoroLongBreakMinutes: 15,
    pomodoroAutoStartBreaks: true,
    pomodoroAutoStartFocus: false,
    weatherCity: 'Manila',
    weatherUseGeolocation: false,
    weatherUnit: 'celsius',
    aiEndpoint: '',
    aiEnabled: true,
    aiCheckinIntervalMinutes: 60,
        version: 2,
        updatedAt: new Date().toISOString()
  }
}

// ============================================
// TASKS (Daily Top-3)
// ============================================
export interface Task {
  id: string;                          // UUID v4
  text: string;                        // max 200 chars
  completed: boolean;                  // default: false
  createdAt: string;                   // ISO-8601
  completedAt?: string;                // ISO-8601, set when completed=true
  order: number;                       // 0, 1, 2 for drag-reorder
}

export const MAX_TASKS = 3;

// ============================================
// STREAKS
// ============================================
export interface StreakRecord {
  date: string;                        // YYYY-MM-DD (local date)
  completedTaskCount: number;          // 0-3
}

export interface StreakState {
  currentStreak: number;               // consecutive days with >=1 task completed
  longestStreak: number;               // all-time max
  lastCompletionDate?: string;         // YYYY-MM-DD
  totalCompletions: number;            // lifetime
}

// ============================================
// WEATHER
// ============================================
export interface WeatherCacheEntry {
  city: string;                        // normalized key
  latitude: number;
  longitude: number;
  temperature: number;                 // current temp
  feelsLike: number;
  weatherCode: number;                 // WMO code
  weatherDescription: string;          // human-readable
  windSpeed: number;
  humidity: number;
  fetchedAt: string;                   // ISO-8601 (cache timestamp)
  expiresAt: string;                   // ISO-8601 (fetchedAt + 10 min)
}

// ============================================
// AI COMPANION
// ============================================
export interface AIHistoryEntry {
  timestamp: string;                   // ISO-8601
  source: 'local' | 'offline';         // where note came from
  note: string;                        // the encouragement note
  trigger: 'manual' | 'scheduled' | 'event'; // what prompted it
}

export interface AIAdapterRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  temperature: number;
  stream: boolean;
}

export interface AIAdapterResponse {
  content: string;
  source: 'local' | 'offline';
}

// ============================================
// ALARMS (Time-In / Time-Out)
// ============================================
export interface AlarmSchedule {
  id: string;                          // 'time-in' | 'time-out'
  enabled: boolean;
  time: string;                        // "HH:mm" 24h in user's timezone
  nextFireTimestamp?: number;          // epoch ms (calculated); null when idle/disarmed
    lastFiredAt?: number;                 // epoch ms of last fired episode; duplicate guard
    soundEnabled: boolean;
    volume: number;
  snoozeUntil?: number;                // epoch ms; set on "Snooze 5m"; cleared on dismiss/new fire
}

// ============================================
// POMODORO STATE
// ============================================
export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak' | 'idle';

export interface PomodoroState {
  id: 'current';                       // IndexedDB keyPath 'id'; single running-timer record
  phase: PomodoroPhase;
  remainingMs: number;                 // milliseconds left in current phase (derived from endsAt while running)
  totalMs: number;                     // total duration of current phase
  completedFocusCycles: number;        // 0-3 (resets after long break)
  isRunning: boolean;
  isPaused: boolean;
  endsAt?: number;                     // epoch ms while running; authoritative for reload/resume
  lastTickAt?: number;                 // epoch ms on pause/visibility; audit + fallback derivation
  // performance.now() is used only for in-frame UI drift, never for persistence or firing.
}
```

### 4.3 Alarms: Single Source of Truth, Schedule Model, and Guaranteed Behavior

**Canonical store.** The `alarms` object store (keyPath `'id'`, one record per kind) is the only source of truth for Time-In/Time-Out: `enabled`, `time`, `soundEnabled`, `volume`, `nextFireTimestamp`, `snoozeUntil`, and a duplicate-suppression guard (`lastFiredAt`/episode id). `AppSettings` contains **no** alarm fields in v2. The v1 fields `timeInEnabled/timeInTime/timeOutEnabled/timeOutTime/alarmSoundEnabled/alarmVolume` are migrated on first load: read them, upsert the two `alarms` records, then drop them. Settings edits write to `alarms` only — no dual-write and no sync job. `nextFireTimestamp` is derived from the local time + IANA timezone and may be recomputed on any settings/timezone change or on `visibilitychange`/`focus`; it is display/derived state, not an input to firing.

**Schedule model.** One schedule per kind (`time-in`, `time-out`) in v1; recurrence is a schema extension, not a migration. Snooze is persisted in `alarms` (`snoozeUntil`), not runtime-only. "Snooze 5m" sets `snoozeUntil = now + 5 min`, sets `nextFireTimestamp = snoozeUntil`, and re-arms; the cue does not repeat until `now >= snoozeUntil`. Dismiss clears `snoozeUntil` and the episode guard and schedules the next daily occurrence. Snooze survives reload. F-02 → US-02 → T-04.

**Guarantee (what "real-time" means here).**
| Context | Expected latency | Guarantee |
|---|---|---|
| Foreground (tab visible, audio running) | ≈ ±500 ms at scheduled time | Best-effort target; tested with a mocked clock |
| Background tab, app open | Up to ~60 s late under Chrome intensive throttling (~1/min after 5 min hidden + 30 s silent); ~1/s otherwise | No OS-level guarantee; fires on the next timer tick, `visibilitychange`, or `focus` |
| App/browser closed | Never (static PWA) | No guarantee. Notification Triggers never shipped (Chrome development ended; `showTrigger` unsupported in every browser as of 2026) |

Therefore F-02 is a **best-effort reminder while the app is running**, not a safety-critical alarm. The service worker handles the offline app shell and notification clicks; it does not schedule closed-tab alarms.

**Scheduling algorithm.** Compute the next epoch deadline from local time + the user's IANA timezone. A 1 s (or 5 s) timer plus `visibilitychange`/`focus`/`online` listeners recompute `remaining = endsAt - Date.now()` and fire when `remaining <= 0`. Foreground playback uses one `AudioContext` and an oscillator scheduled at `audioContext.currentTime` for the audible cue; the wall-clock deadline decides *whether* to fire, not the audio clock. On hide, do **not** suspend the context if an alarm may fire (suspending would silence it). If autoplay policy suspended it, resume it; WebKit may need ~200 ms before `resume()` resolves, so verify `state === 'running'` and fall back to the in-app banner/notification if not. `performance.now()` is used only for in-frame drift, never for persistence or firing decisions. A one-shot wake-up timer is permitted for snooze/resume/visibility handling; the deadline remains the source of elapsed time.

### 4.4 Migration / Corruption Rule

- **On load**: Validate every store (including `pomodoro`) with Zod 4.6.7; on parse failure → non-blocking toast, reset that store to `createDefaultSettings()`/empty, and back up the raw JSON to `localStorage['pap:corrupt-backup:<store>:<timestamp>']` — **except** `aiApiKey` is never written to corrupt-reset backups (see **AI key egress** below; if malformed `settings` JSON cannot be safely parsed/redacted, skip writing the backup for `settings`).
- **Schema version**: `settings.version` increments on breaking changes; v1→v2 migrates alarm fields into `alarms` (§4.3). Migration functions live in `src/storage/migrations.ts`.
- **Quota handling**: Wrap all `idb` writes in `try/catch` for `QuotaExceededError` → fallback to localStorage for critical settings only; surface a non-blocking banner for data-loss risk.
- **AI key egress**: `aiApiKey` is never written to automatic backups or corrupt-reset backups; JSON export redacts it by default and includes it only with an explicit opt-in (US-09). Import re-prompts for a redacted key rather than silently restoring it.

---

## 5. External API & AI Adapter Contracts

| Integration | Endpoint / Interface | Auth / Key Policy | Rate Limit & Caching | Offline / Error Fallback |
|---|---|---|---|---|
| **Weather (Geocoding)** | `GET https://geocoding-api.open-meteo.com/v1/search?name={query}&count=10&language=en&format=json` | None (no API key) | Cache 1 hour in `weatherCache` (city key); Workbox `StaleWhileRevalidate` | Show last cached city list; manual entry fallback |
| **Weather (Forecast)** | `GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto&forecast_days=1` (`current_weather=true` is legacy — do not use) | None (no API key) | Cache 10 min in `weatherCache`; Workbox `StaleWhileRevalidate` (max 50 entries) | Stale cached data + "Stale" badge + "Refresh" button. **CC BY 4.0**: render a "Weather data by Open-Meteo.com" attribution link next to the widget |
| **AI Companion** | `IAIAdapter.generateNote(request: AIAdapterRequest): Promise<AIAdapterResponse>` | Local endpoint: `Bearer <key>` (optional, localhost only); **Zero client-exposed keys**. Empty `aiEndpoint` → offline adapter with **zero fetch**; the key is never sent to a non-localhost endpoint and never logged | Debounced (min 60 min between scheduled); cache last 50 notes in `aiHistory` | **Curated offline array** (20 deterministic positive notes, rotated daily by date hash); render as React text (no `dangerouslySetInnerHTML`) |

### AI Adapter Interface (Strategy Pattern)

```typescript
// src/adapters/ai/IAIAdapter.ts
export interface IAIAdapter {
  readonly name: string;                    // 'ollama' | 'lmstudio' | 'unsloth' | 'custom' | 'offline'
  readonly isAvailable: boolean;            // true if endpoint configured + reachable
  generateNote(request: AIAdapterRequest): Promise<AIAdapterResponse>;
  checkHealth(): Promise<boolean>;          // lightweight ping
}

export interface AIContext {
  currentTime: Date;
  timezone: string;
  streak: StreakState;
  activeTaskCount: number;
  pomodoroPhase?: PomodoroPhase;
  recentNotes: string[];                    // last 5 for variety
}

// Offline Adapter (ALWAYS available)
export class OfflineAIAdapter implements IAIAdapter {
  readonly name = 'offline';
  readonly isAvailable = true;
  
  private readonly notes = [
    "You're building something meaningful — one focus session at a time. 🌱",
    "Progress isn't always loud. Sometimes it's just showing up. You did that today.",
    "Three focused tasks. Three wins. That's a great day. 🎯",
    "Your streak is proof: consistency compounds. Keep the chain going. 🔥",
    "Even a 5-minute focus block moves the needle. Small steps, big distance.",
    // ... 15 more curated notes
  ];
  
  async generateNote(_: AIAdapterRequest): Promise<AIAdapterResponse> {
    const today = new Date().toDateString();
    const index = this.hashString(today) % this.notes.length;
    return { content: this.notes[index], source: 'offline' };
  }
  
  async checkHealth(): Promise<boolean> { return true; }
  private hashString(str: string): number { /* simple hash */ }
}
```

---

## 6. Key System Sequence Flows

### 6.1 App Initialization

```mermaid
sequenceDiagram
    participant U as User
    participant UI as React App
    participant ST as IndexedDB/localStorage
    participant SW as Service Worker
    participant AUDIO as AudioContext
    
    U->>UI: Opens app
    UI->>ST: Load settings (theme, timezone, alarms)
    UI->>ST: Load tasks, streaks, weather cache
    UI->>AUDIO: Create/resume AudioContext (prime on first gesture)
    UI->>SW: Register SW (vite-plugin-pwa)
    SW->>UI: Precached assets ready
    UI-->>U: Render dashboard (clock, tasks, weather, streak)
```

### 6.2 Time-In Alarm Fires

```mermaid
sequenceDiagram
    participant SCHED as Alarm Scheduler
    participant AUDIO as AudioContext
    participant UI as React UI
    participant NOTIF as Notification API
    participant ST as IndexedDB
    
    SCHED->>AUDIO: Schedule oscillator.start(when) on audio clock — audio clock only prevents drift; the wall-clock deadline decides firing
    Note right of AUDIO: Deadline fires on wall clock; oscillator plays foreground cue
    AUDIO-->>UI: Alarm triggers (audio + visual banner)
    alt Notification permission granted
        UI->>NOTIF: ServiceWorkerRegistration.showNotification()
    else Denied / not supported
        UI->>UI: In-app audio + full-screen banner only
    end
    UI->>ST: Log alarm event (timestamp, type)
    UI-->>U: User dismisses / snoozes
```

### 6.3 Pomodoro Cycle Complete

```mermaid
sequenceDiagram
    participant TIMER as Pomodoro Service
    participant AUDIO as AudioContext
    participant UI as React UI
    participant ST as IndexedDB
    participant AI as AI Adapter
    
    TIMER->>AUDIO: Schedule completion sound (audio clock)
    AUDIO-->>UI: Phase complete (sound + visual)
    TIMER->>UI: Update phase (focus → shortBreak → longBreak)
    TIMER->>ST: Persist completedFocusCycles
    alt 4 cycles complete
        TIMER->>UI: Start long break (15 min)
    else < 4 cycles
        TIMER->>UI: Start short break (5 min)
    end
    opt AI check-in enabled
        UI->>AI: generateNote({ trigger: 'event', ... })
        AI-->>UI: Encouragement note
        UI->>ST: Save to aiHistory
    end
```

### 6.4 Weather Refresh

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Weather Widget
    participant SW as Service Worker
    participant API as Open-Meteo
    participant ST as IndexedDB
    
    U->>UI: Clicks "Refresh" or auto-refresh (10 min)
    UI->>SW: Fetch (Workbox StaleWhileRevalidate)
    alt Network OK + cache fresh
        SW-->>UI: Cached response (instant)
    else Network OK + cache stale
        SW->>API: Fresh request
        API-->>SW: Fresh data
        SW->>ST: Update weatherCache
        SW-->>UI: Fresh response
    else Network fail / timeout
        SW-->>UI: Stale cached response + "Stale" badge
    end
    UI-->>U: Render temperature, condition, feels-like
```

---

## 7. Non-Functional Requirements & Security Baseline

| Requirement | Target | Verification |
|---|---|---|
| **Initial Load (LCP)** | < 1.5s on 3G / < 800ms on broadband | Lighthouse CI |
| **Timer Drift** | < 100ms over 25 min (Pomodoro) | Deadline math (`endsAt - Date.now()`) + visibility-resync test; `performance.now()` only for in-frame drift |
| **Alarm Accuracy** | Foreground ≈ ±500 ms; background best-effort up to ~60 s late; closed tab never | Mocked-clock test for foreground; explicit no-guarantee assertions for background/closed-tab |
| **Offline Shell** | `public/offline.html` exists and is in the Workbox precache; offline deep links served | CI asserts the file exists and the precache contains it; build success alone is not sufficient |
| **Offline Functionality** | 100% P0 features work offline after first load | Core Lighthouse categories + static PWA assertion + manual test |
| **Bundle Size (gzipped)** | < 100KB JS + CSS | `vite build --report` |
| **Zero Client Secrets** | No API keys, tokens, or secrets in bundle | Literal-assignment-only grep (type fields such as `aiApiKey?: string` and YAML names such as `VERCEL_TOKEN` are not values); plus an assertion that the AI key is never sent to a non-localhost endpoint and never logged |
| **CSP Compliance** | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com http://localhost:* http://127.0.0.1:*` | CSP header + CSP evaluator (allows both loopback aliases so Vite/Hero dev and production preview cannot break offline checks) |
| **Accessibility** | WCAG 2.1 AA (contrast, keyboard, live regions) | axe-core CI + manual audit |
| **JSON Export/Import** | Round-trip fidelity 100% | Integration test |
| **Free-Tier / Compliance** | Open-Meteo free tier is non-commercial + per-IP rate-limited (600/min, 5k/hr, 10k/day); demo at $0 OK, commercial/paid tier needs paid plan or proxy; CC BY 4.0 attribution link required next to the widget | TRD §5 contract + PRD §7 risk table |

### Security & Privacy
- **Zero secrets in client**: Open-Meteo requires no key; AI endpoint URL + optional key stored in localStorage (user-controlled, localhost only).
- **Render LLM output safely**: render AI notes as React text (default escaping); add an ESLint `no-restricted-syntax` rule banning `dangerouslySetInnerHTML`. No DOMPurify dependency.
- **CSP**: Strict policy above; no `eval`, no inline scripts except necessary for SW registration.
- **Data ownership**: All data exportable as JSON; no telemetry; no external tracking.

### Deployment & Rollback
- **Static build**: `npm run build` → `dist/` → deploy to Vercel/CF Pages.
- **Rollback**: Previous deployment SHA (instant on both platforms).
- **SW update**: `skipWaiting: true` + `clients.claim: true` + update toast → user refreshes.

---

## 8. Correction Log (v1.2 → v1.5)

- **Versions:** v1.1 read as minimums (Vitest 2, TS 5.7, Vite 6, React 19). Resolved from `package-lock.json`: Vitest 3.2.7 (final V3 patch), @vitest/coverage-v8 3.2.7, TS 5.9.3, Vite 6.4.6, React 19.3.1, React Router 7.18.8, Zustand 5.1.1, idb 8.0.4, date-fns 4.4.0, vite-plugin-pwa 0.21.2, Workbox 7.4.1, jsdom 25.0.1, RTL 16.3.3, jest-dom 6.9.1, ESLint 9.39.5, typescript-eslint 8.77.0, Prettier 3.10.3, axe-core 4.14.1, Lighthouse 13.9.1. CI pins Node 22/24, not local Node 26.
- **Timer guarantee:** v1.1's "AudioContext clock survives tab throttling" was false. Throttling affects page timers; audio *playing* is the exemption. Firing uses wall-clock deadlines; the audio clock schedules foreground playback only. Background is best-effort (≈1 s, then ~1/min under intensive throttling; up to ~60 s late, no OS guarantee); a static PWA cannot wake a closed tab; Notification Triggers never shipped. F-02 is a reminder, not safety-critical.
- **Pomodoro durability:** v1.1 persisted `performance.now()` timestamps, which are not durable across reload. Added a `pomodoro` IDB store (keyPath `'id'`, id `'current'`), `endsAt`/`lastTickAt` epoch fields, and `createDefaultSettings()` so `updatedAt` is not frozen at module load. `remainingMs` is derived from `endsAt - Date.now()` while running.
- **Alarm single source of truth:** `alarms` is canonical; `AppSettings` no longer carries alarm fields. v1 fields migrate once into `alarms` and are dropped. Snooze is persisted. `nextFireTimestamp` is derived/display-only.
- **Coverage staging:** 06/AGENTS say ≥80% branch, but `vitest.config.ts` enforces branches/lines/functions/statements all at 80. Target is 80% branch on `src/**`; stage logic/services first and ratchet components. CI and `vitest.config.ts` must state the same scope/metrics.
- **Offline shell gap:** `vite.config.ts` sets `navigateFallback: 'offline.html'`, but `public/offline.html` was absent; build still succeeded with 11 precache entries that did not include it. CI must assert the file exists and is precached; T-09/T-10 own this.
- **Dependencies:** Zod 4.6.7 (runtime), axe-core 4.14.1 and Lighthouse 13.9.1 (dev/test/CI) are now in `package.json` + `package-lock.json` with exact pins; the full direct-dependency set is pinned. DOMPurify is deliberately not used — React text rendering plus an ESLint `no-restricted-syntax` ban on `dangerouslySetInnerHTML` removes the dependency and XSS surface.
- **Post-lock v1.3:** §4.1 row 136 no longer claims settings holds alarm schedules; §4.3 records the one-shot wake-up exception with the deadline as source of elapsed time; `package.json`/`package-lock.json` carry zod/axe-core/lighthouse (axe/lighthouse dev-only) and all direct deps exact, including `@types/react` 19.3.4 and `@types/react-dom` 19.3.0.
- **v1.4:** Replaced every Lighthouse “PWA ≥90” reference with core categories (performance/accessibility/best-practices/SEO) plus a static PWA assertion (manifest fields, 192/512 dimensions, offline.html precache); widened the pin gate to every 02 pin, not just vitest/coverage; reconciled §2 to one AudioContext, one oscillator per firing, kept running while an alarm may fire.
- **v1.5:** Replaced the stale `react/no-danger` requirement trace with the enforced mechanism — ESLint `no-restricted-syntax` banning `dangerouslySetInnerHTML` (no React plugin). Behavior unchanged; CI added `@eslint/js`/`globals` and the `.aidlc`/`test-results`/`playwright-report` ignores.
- **Post-audit v1.5 patch:** closed C-01 doc half (`@eslint/js` 9.39.5 and `globals` 14.0.0 added to §3 and the locked package block) and C-03 (`AlarmSchedule.lastFiredAt`, `PomodoroState.id`, `aiHistory` cap 50, `generateNote(request: AIAdapterRequest)`, `aiApiKey` redaction/egress policy). Status moved to `ready-for-audit`; AGY lock still required.
- **CI/deploy secrets:** the six-step gate must be secret-free; preview deploy moves to a separate conditional workflow or platform Git integration. CI runs `npm ci` plus an `npm ls` gate covering every 02 pin (zod 4.6.7, axe-core 4.14.1, lighthouse 13.9.1, and the §3 table), failing on drift.
- **Research brief:** `research-brief.md` §3 (audio-clock/throttling rows) and §5 (localStorage settings-only) are superseded by this TRD where they conflict; 02 is authoritative. The research specialist's version confirmation (Vitest 3.2.7 final V3 patch) stands.

> [!NOTE] Optional Modules A, B, C deleted — not applicable (no database, no auth, no cloud infra).
