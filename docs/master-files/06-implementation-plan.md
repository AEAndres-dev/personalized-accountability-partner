---
title: Implementation Plan: Personalized Accountability Partner
type: master-file
tags: [master-file, implementation-plan, aidlc, personalized-accountability-partner]
version: "1.6"
date: 2026-12-23
status: Locked v1.6 — spec-complete; T-07 requirement trace aligned to enforced ESLint no-restricted-syntax; QA/CI sign-off tracked in §4 readiness gate (not implied)
owner_planner: "@project-manager-scope-guardrail"
auditor: antigravity
target_repo_path: "docs/master-files/06-implementation-plan.md"
---

# Implementation Plan: Personalized Accountability Partner

> **Scope Rule:** This plan breaks the TRD into atomic, scope-bounded tasks. Each task carries: ID → scope (F/US) → files touched → acceptance criteria (verifiable assertions) → exact command that proves it. **Never expand scope** beyond F-01…F-10 / US-01…US-09. Non-goals in `01-prd.md` §5 are hard blocks. F-10 (theme toggle) is P2/deferred and is **not** Phase-1 build work.

**v1.2 revision basis:** `02-trd.md` **v1.5 Locked** (Lighthouse category fix, all-pin `npm ls`, one-AudioContext-per-firing, no-restricted-syntax trace). v1.1 folded the 02 v1.3 corrections. v1.2 adds: T-01 **migrated `src/types/index.ts` to 02 §4.2 v1.5** (done: verbatim §4.2 extraction, alarm fields only in the migration comment, `createDefaultSettings()` + `endsAt`/`lastTickAt`, no frozen `DEFAULT_SETTINGS`); T-09/T-10 replace "Lighthouse PWA ≥90" with **core Lighthouse categories + `npm run pwa:assert`**; T-10 coverage path corrected to **`vitest.config.ts`**; staged two-job coverage documented with verbatim commands. Companion statuses: `01` v1.3 / `03` v1.4 / `04` v1.3 Locked; `02` v1.5 Locked; `AGENTS.md` v1.5 Locked; `research-brief` v1.1 Verified (banner applied).

**Stack (exact pins, per 02 v1.5 + package.json):** Vite 6.4.6 + React 19.3.1 + TypeScript 5.9.3; react-router-dom 7.18.8; Zustand 5.1.1 + idb 8.0.4; date-fns 4.4.0; vite-plugin-pwa 0.21.2 + Workbox 7.4.1; Vitest 3.2.7 + @vitest/coverage-v8 3.2.7 + jsdom 25.0.1 + @testing-library/react 16.3.3 + @testing-library/jest-dom 6.9.1; axe-core 4.14.1 (test-only); zod 4.6.7 (runtime — no typebox, no DOMPurify); ESLint 9.39.5 + typescript-eslint 8.77.0 + Prettier 3.10.3; @types/react 19.3.4 / @types/react-dom 19.3.0; @vitejs/plugin-react 4.7.0; lucide-react 0.460.0. CI pins Node 22/24 (not local 26). **No backend, no keys, $0 static hosting.**

**Storage: seven IndexedDB stores** — `settings`, `tasks`, `streaks`, `weatherCache`, `aiHistory`, `alarms`, `pomodoro`. `alarms` is canonical for Time-In/Out; `AppSettings` carries **zero** alarm fields. Pomodoro persists `endsAt`/`lastTickAt` (epoch) + `completedFocusCycles`.

**Required `package.json` scripts (CI lane wires; 06 documents so workflow cannot drift):**
- `test:coverage:logic` — Job A (blocking, ≥80 all four metrics)
- `test:coverage:components` — Job B (report-only at 0, ratchet floor 50% branch before READY-FOR-AUDIT)
- `pwa:assert` — static PWA assertion (manifest fields, 192/512 dimensions, `offline.html` precache)

**Staged coverage mechanism (two jobs, both required before build):** Vitest 3.2.7 supports `--coverage.include`/`--coverage.exclude` and `--coverage.thresholds.*` as real CLI options. Full suite runs twice (include scopes the report, not the test run). Job A includes `src/services/**`, `src/stores/**`, `src/adapters/**`, `src/utils/**` (and `src/types/index.ts` only if exercised — do **not** let the all-src 80 gate leak in); Job B includes `src/components/**` + `src/App.tsx` with thresholds explicitly 0/report-only now. `src/types` is excluded from Job A or exercised via `createDefaultSettings`/`MAX_TASKS`. The old global all-src 80 in `vitest.config.ts` must be replaced by these explicit per-job sets (Job B thresholds 0).

**Secret-free six-step CI order (must match AGENTS.md §6):** `npm ci` → `typecheck` → `lint` → **staged coverage (two jobs)** → `build` → `pwa:audit` (single entrypoint: runs `pwa:assert` + core Lighthouse floors internally). Deploy is split out (T-10).

---

## 1. Scaffold First (harden — do not re-create)

The scaffold exists (`package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/types/index.ts`, `src/App.tsx`, `src/index.css`, `public/icons/`). T-01 re-scopes to **harden the existing baseline and migrate the types**; it no longer creates them.

### T-01 — Harden scaffold + migrate `src/types/index.ts` to 02 §4.2 v1.5
- **Scope:** foundation for all F-01…F-09 / US-01…US-09; **types migration is a T-01 file edit, not a verification-only item.**
- **Files touched:** `public/icons/` **real** exports — 192/512 `any maskable` inside the 80% safe zone, 180 apple-touch, favicon — **no 1×1 placeholders**; `index.html` icon links (`icon` + `apple-touch-icon`); replace or explicitly mark scaffold-only the `setInterval` clock placeholder (AGENTS §4.5 forbids it as a durable clock — must not ship deployable). **`src/types/index.ts`:** remove the six alarm fields (`timeInEnabled/timeInTime/timeOutEnabled/timeOutTime/alarmSoundEnabled/alarmVolume`), add `createDefaultSettings()` (version 2, fresh `updatedAt` — not a module-load constant), add `PomodoroState.endsAt`/`lastTickAt`, and align the `pomodoro` record shape with 02 §4.2/§4.4. Drop `public/manifest.webmanifest` (vite-plugin-pwa generates `dist/manifest.webmanifest`) and `src/styles.css` (`main.tsx` imports `src/index.css`).
- **Acceptance criteria:**
  1. `npm run typecheck` exits 0.
  2. `npm run build` emits `dist/` with `manifest.webmanifest` + `sw.js` + 11 precache entries.
  3. Manifest shows name/short_name/icons/display=standalone; icons are real dimensions (192/512, 180 apple-touch, favicon) — **not 1×1**.
  4. `src/types/index.ts` matches 02 §4.2 v1.5: no alarm fields, `createDefaultSettings()` factory, `endsAt`/`lastTickAt`, pomodoro record aligned.
  5. No dependency outside 02 §3; zod 4.6.7 runtime, axe-core/lighthouse dev-only; direct deps exact in package.json + lock.
  6. Placeholder timer replaced or explicitly scaffold-only/blocked from deploy.
- **Verify:** `npm ci && npm run typecheck && npm run build` + manifest/dimension check (CI assertion in T-10).
- **Status (2026-12-23):** `src/types/index.ts` **migration landed and verified** — it is a verbatim extraction of 02 §4.2 v1.5; the six v1 alarm fields appear **only in the §4.2 migration comment**, not as live interface fields; `createDefaultSettings()` (version 2, fresh `updatedAt`) and `PomodoroState.endsAt`/`lastTickAt` are present; no frozen `DEFAULT_SETTINGS` const; `tsc --noEmit` exits 0. T-02 can proceed against these types.

---

## 2. Atomic Tasks

### T-02 — Storage layer (7 stores + Zod 4.6.7-only + export/import)
- **Scope:** F-06 (Top-3), F-07 (streaks), F-09 (JSON import/export); US-06, US-07, US-09; plus settings/tasks/streaks/weatherCache/aiHistory/alarms/**pomodoro**.
- **Files touched:** `src/storage/db.ts` (`openDB` with **seven** stores; alarms keyPath `'id'`, single record per kind), `src/storage/validate.ts` (**Zod 4.6.7 only** — no typebox), `src/storage/exportImport.ts` (exports all seven entities incl. pomodoro), `src/hooks/useLocalStorage.ts` (settings mirror, alarm-free).
- **Acceptance criteria:**
  1. Validate **every** store incl. `pomodoro` with Zod 4.6.7; corrupt → non-blocking toast + reset that store + backup raw JSON to `localStorage['pap:corrupt-backup:<store>:<ts>']`.
  2. `QuotaExceededError` caught → localStorage fallback for critical settings only + non-blocking data-loss banner.
  3. Export/import round-trips all seven entities with 100% fidelity (US-09); import validates then merge/replace.
  4. `alarms` single record per kind; alarm canonical, settings alarm-free; v1→v2 migration upserts the two records and drops old settings alarm fields.
- **Verify:** `npm run test -- storage` (round-trip, corrupt+backup, quota, import merge/replace, alarm keyPath/single-record, pomodoro persistence target).

### T-03 — Clock service (wall-clock tick + resync, rAF display-only)
- **Scope:** F-01 (Live Clock); US-01.
- **Files touched:** `src/services/clock.ts`, `src/hooks/useClock.ts`, `src/components/ClockCard.tsx`, tabular-nums class.
- **Acceptance criteria:**
  1. 1-second wall-clock tick recomputed on every tick, `visibilitychange`, `focus`, `online` — not `setInterval` accumulation; rAF is **display-only** (stops in hidden tabs), not the source of truth (US-01).
  2. Re-syncs after a simulated hidden jump; timezone/DST via explicit `Intl` timeZone or child process (fake timers alone can't change TZ).
  3. Timezone change re-renders without reload; unsupported formatter → UTC-offset fallback via `Date.getTimezoneOffset()`.
  4. Digits use tabular-nums (no jitter).
- **Verify:** clock test across DST/offset change; manual tab-switch resync.

### T-04 — Alarm scheduler (deadline math, no suspend-on-hide, one-shot wake exception, banner primary/notification enhancement)
- **Scope:** F-02 (Time-In/Out); US-02.
- **Files touched:** `src/services/audio.ts` (single `AudioContext`, one oscillator per firing, **kept running** while an alarm may fire — **not** suspended on hide), `src/services/alarmScheduler.ts` (`endsAt = Date.now() + remainingMs`, recomputed each tick/visibilitychange/focus/online; duplicate guard `lastFiredAt`; **one-shot wake timer permitted only for snooze/resume/visibility**, never the source of elapsed time), `src/components/AlarmBanner.tsx` (Dismiss / Snooze 5m, persists `snoozeUntil`), `src/stores/alarmStore.ts`.
- **Acceptance criteria:**
  1. Deadline math (`endsAt - Date.now()`) is the source of elapsed time; recompute on every tick/`visibilitychange`/`focus`/`online`. **No "survives tab throttling" claim** — page timers throttle when hidden (~1/s, then ~1/min after 5 min hidden + 30 s silent); audio *playing* exempts the tab, not the clock. `performance.now()` is in-frame drift only.
  2. **Do not suspend the AudioContext on hide** if an alarm may fire (silences it). If autoplay-suspended, call `resume()`; WebKit may need ~200 ms before it resolves — verify `state === 'running'`, else fall back to in-app banner/notification.
  3. Guarantee table: foreground ≈±500 ms; background best-effort up to ~60 s late under intensive throttling; **closed tab never** (Notification Triggers never shipped) → **F-02 is a best-effort reminder while the app is running, not safety-critical.** One AudioContext, one oscillator per firing, kept running while an alarm may fire.
  4. Notification API is enhancement only; denied/absent → in-app banner + Web Audio primary. Snooze persists `snoozeUntil` in `alarms`, clears on dismiss/next fire; no duplicate after ack.
- **Verify:** mocked `AudioContext`; scheduled fire; background catch-up; no duplicate after ack; snooze persists; denied notification → banner/audio only.

### T-05 — Pomodoro (pomodoro store + epoch deadlines + in-frame `performance.now()`)
- **Scope:** F-03 (Pomodoro); US-03.
- **Files touched:** `src/services/pomodoro.ts` (phase machine; `endsAt`/`lastTickAt` epoch; resume via `endsAt - Date.now()`; `performance.now()` in-frame drift only; persist + doc title), `src/hooks/usePomodoro.ts`, `src/components/PomodoroCard.tsx`.
- **Acceptance criteria:**
  1. 25→5→long break at cycle 4 (15 min long break), counter resets after long break (US-03).
  2. Pause/resume + reload-resume use the epoch deadline, not `performance.now()` (not durable across reload); no double-count/lost time.
  3. Doc title updates `MM:SS | Phase`; tabular-nums.
  4. State persists in the **`pomodoro` store** (seven stores) and is included in export/import.
- **Verify:** 25→5→long@4 + reset; pause/resume; drift correction; reload-resume via epoch deadline.

### T-06 — Weather (Open-Meteo `current=` params, CC BY attribution, non-commercial limits)
- **Scope:** F-04 (Weather); US-04.
- **Files touched:** `src/services/weather.ts` (geocoding `geocoding-api.open-meteo.com/v1/search`, forecast `api.open-meteo.com/v1/forecast` with `current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` — `current_weather` legacy; `weatherCache` TTL 10 min; AbortController >5s; SWR), `src/components/WeatherCard.tsx` (+ attribution link), Workbox runtime caching.
- **Acceptance criteria:**
  1. Cached fresh (<10 min) → zero network, instant render (US-04).
  2. >5s timeout / 429 / error → stale data + "Stale" badge + Refresh.
  3. Geolocation denied → Manila (14.5995, 120.9842) + "Search city manually".
  4. **CC BY 4.0 attribution link** next to the widget; free tier non-commercial (10k/day, 5k/h, 600/min per IP) — covers public demo, not ads/subscription.
- **Verify:** mocked success/failure/timeout; cache-hit zero-network; attribution present.

### T-07 — AI adapter (zero fetch when empty; text-only rendering + ESLint `no-restricted-syntax` ban on `dangerouslySetInnerHTML`; key never non-localhost/logged)
- **Scope:** F-05 (AI Companion); US-05.
- **Files touched:** `src/adapters/ai/IAIAdapter.ts`, `OfflineAIAdapter.ts` (20-note array, date-hash), `RemoteAIAdapter.ts` (OpenAI-compatible `/v1/chat/completions`, >3s), `src/adapters/ai/index.ts` (local→offline), `src/components/AICompanionPanel.tsx` (**text-only rendering**, no `dangerouslySetInnerHTML`; rely on ESLint `no-restricted-syntax` banning it — no DOMPurify dependency).
- **Acceptance criteria:**
  1. `aiEndpoint` empty → offline adapter, **zero fetch** (US-05).
  2. 500/invalid JSON/>3s → silent offline fallback + console log, no user-facing error.
  3. Output renders as **text only** (escaped); AI key never sent to a non-localhost endpoint and never logged; history cap 50; check-in interval 0 = disabled.
- **Verify:** adapter contract tests (empty → no request; 500/timeout → offline; non-localhost key rejection; no-secret-in-log).

### T-08 — UI assembly (Bento, a11y, staged coverage, axe)
- **Scope:** F-01…F-07 UX; US-01…US-07 presentation; 04 §5/§6.
- **Files touched:** components, `SidePanel.tsx`, `App.tsx`, `index.css`.
- **Acceptance criteria:**
  1. Bento grid per 04 §5 (mobile <640 single + drawer; tablet 640–1024 2-col + drawer; desktop >1024 grid + persistent 320px panel).
  2. `aria-live="polite"` on milestones only; `prefers-reduced-motion` disables pulses.
  3. Full keyboard nav, `:focus-visible` ring, `Esc` closes; never color-only (icon/text paired).
  4. Alarm banner full-viewport, high-contrast, Dismiss/Snooze (04 icon brief: 192/512 maskable 80% safe zone, 180 apple-touch, favicon, no 1×1).
- **Verify:** `axe-core` (test-only) 0 violations; keyboard smoke; responsive 360/768/1280.

### T-09 — PWA/offline (incl. `public/offline.html` + `pwa:assert`; **no T-11**)
- **Scope:** F-08 (PWA + Offline); US-08.
- **Files touched:** `vite.config.ts` (Workbox `skipWaiting`/`clients.claim`, update prompt, `navigateFallback: 'offline.html'`), `public/offline.html` (**must exist**), update handler, `UpdatePrompt.tsx`, install prompt logic, `pwa:assert` script.
- **Acceptance criteria:**
  1. `public/offline.html` exists and is precached; offline navigation serves it; core timers/clock/tasks work offline after first load (US-08).
  2. New SW → update toast → refresh prompt.
  3. Install prompt after ~30s (manifest icons 192/512 maskable, SW, HTTPS/localhost); real icon dimensions (no 1×1).
  4. Weather/AI show "Offline" badge; core unaffected.
- **Verify:** `npm run pwa:assert` as a focused local check (manifest fields, 192/512 dimensions, offline.html precache) and/or `npm run pwa:audit` for the full run (assert + floors + core categories); manual offline toggle. **No "Lighthouse PWA ≥90."**

### T-10 — CI + deploy split + staged coverage + assertions (six secret-free steps)
- **Scope:** F-08/F-09 delivery + coverage + delivery safety; US-09; all.
- **Files touched:** `.github/workflows/ci.yml` (6 secret-free steps: `npm ci` → `typecheck` → `lint` → staged coverage (two jobs) → `build` → `pwa:audit`; **exists and wired**, awaiting first push), staged coverage across **`vitest.config.logic.ts` + `vitest.config.components.ts`** (the legacy all-src `vitest.config.ts` must not retain the global 80% gate), `scripts/pwa-assert.mjs` + `scripts/pwa-audit.mjs` (CI lane), `.gitignore` (full list incl. `node_modules/`, `dist/`, `coverage/`, `.lighthouse/`, `.env*`, `*.local`, `*.tsbuildinfo`, `.vite/`, `test-results/`, `playwright-report/`), literal-only secret-grep step, `npm ls` pin gate (ALL 02 pins incl `@types`), offline.html precache assertion, icon-dimension check, maskable-purpose assertion, `vercel.json`/`public/_headers` (`sw.js` no-cache, manifest MIME), **deploy split** (preview deploy in a separate conditional workflow or platform Git integration — never in the required six-step job so PRs without tokens stay green).
- **Acceptance criteria:**
  1. Six steps run in order, secret-free; deploy separate (PRs without tokens green). **`pwa:audit` owns preview serve + cleanup** (build → assert → serve `dist` on :4173 → Lighthouse 13 core categories → stop server).
  2. **Staged coverage, two jobs, verbatim:** Job A — `npm run test:coverage:logic` — include `src/services/**`, `src/stores/**`, `src/adapters/**`, `src/utils/**` (+`src/types/index.ts` only if exercised), all four metrics ≥80, **blocking**, per-job report. Job B — `npm run test:coverage:components` — include `src/components/**` + `src/App.tsx`, thresholds explicitly 0/report-only now, **ratchet floor 50% branch before READY-FOR-AUDIT**, per-job report, before/after numbers in the ratchet PR. Full suite runs twice; `src/types` excluded or exercised; the old global all-src 80 must not leak into Job A.
  3. Zero-secret grep = **literal assignments only** (the `aiApiKey?: string` type field is not a secret; YAML secret names not flagged); AI key never non-localhost/logged.
  4. `npm ls` pin gate covers **every** 02 pin incl `@types` (not just vitest/coverage).
  5. CI asserts `test -f public/offline.html` + precache in `dist/sw.js`; icon dimension check (not 1×1); **maskable `purpose: any maskable`** in the manifest/icons.
  6. `pwa:audit` — **single entrypoint**: it runs `pwa:assert` (manifest fields, 192/512 dimensions, `offline.html` precache, `purpose: any maskable`) plus **core Lighthouse categories only** (performance/accessibility/best-practices/SEO; Lighthouse 13.9.1 has no PWA category) with **required-category presence + score floors** (perf ≥90, a11y ≥95, best-practices ≥95, SEO ≥90, or a documented exception) and **fails if `lhr.categories` is missing/empty**; **no Lighthouse PWA ≥90 and no separate assert step** (redundant). Needs Chrome + preview on an ephemeral port.
  7. Preview deploy on PR (separate); PR + CodeRabbit; post `READY-FOR-AUDIT` to `#aidlc-office` mentioning `@antigravity`.
- **Verify:** push branch → green six steps (two coverage jobs) + separate deploy job; assert CI checks (assert fails loudly on 1×1 icons/missing `offline.html`); clean `.gitignore` (no `node_modules`/`dist`/`coverage`/`.lighthouse` staged); then flag readiness for Antigravity. **T-10 status:** `ci.yml` is wired locally but **not yet pushed** — the first commit/push (with a clean baseline) is the remaining gate for a real Actions run + PR/CodeRabbit.

---

## 3. Parity Checklist (run before "done")

- [ ] Every entity/enum in 02 §4.2 (`Task`, `StreakState`, `AIAdapterRequest/Response`, `AlarmSchedule` incl. `snoozeUntil`, `PomodoroState` incl. `endsAt`/`lastTickAt`, `AppSettings`) used identically in 01/03 (grep).
- [ ] `src/types/index.ts` migrated to 02 §4.2 v1.5 in T-01 (no alarm fields, `createDefaultSettings`, pomodoro shape).
- [ ] **Seven stores incl. `pomodoro`**; alarms canonical / settings alarm-free (02 §4.1 row 136 closed); snooze persists `snoozeUntil` in 03 v1.3.
- [ ] Alarm guarantee table present: foreground ≈±500 ms, background ≤~60 s, closed tab never; F-02 reminder not safety-critical; one AudioContext/one oscillator per firing, kept running while an alarm may fire.
- [ ] No suspend-on-hide; one-shot wake exception only for snooze/resume/visibility; `performance.now()` in-frame only.
- [ ] **Staged two-job coverage** with explicit include/exclude/thresholds; Job B thresholds 0 now, ratchet floor 50% branch before audit; `src/types` excluded or exercised; no global all-src 80 leak.
- [ ] **No Lighthouse PWA ≥90 anywhere** (T-09/T-10, AGENTS §6); core categories + `pwa:assert`.
- [ ] F-08/F-09 covered by T-09/T-02/T-10 (no orphan features).
- [ ] AGENTS.md §3/§4/§6 commands match this plan — **AGENTS.md v1.5 Locked/synced** (write unblocked; no longer blocked).
- [ ] Zero non-goal leakage (no auth/cloud-sync/native/TTS/paid-keys).
- [ ] F-10 explicitly out of Phase-1 scope (deferred, not silent omission).

---

## 4. Readiness Gate (post-Lock)

All six master files are **Locked** (01 v1.3, 02 v1.5, 03 v1.4, 04 v1.3, AGENTS v1.5, 06 v1.6, per Hub). This gate records the *code-side* sign-off that is **not** implied by a Locked spec:

1. `06-implementation-plan.md` Locked v1.6 — spec-complete; QA/CI sign-off on the *code* gate is tracked here, not claimed by the file status.
2. `02-trd.md` v1.5 Locked; `01` v1.3 / `03` v1.4 / `04` v1.3 Locked (PD lane); `AGENTS.md` v1.5 Locked/synced.
3. Code-side prerequisites still open (Executor/CI lane, not spec): flat ESLint config (landed), `src/types` v1.5 migration (landed), T-02…T-07 modules, smoke suite, workflow push. These do not change master-file status.
4. Specialist sign-off on `research-brief.md` (banner + §5 pointer applied).
5. QA/CI re-run the six commands + clean `.gitignore` before `READY-FOR-AUDIT`; CI reports per-job coverage, not aggregate.
6. Post `READY-FOR-AUDIT` to Discord `#aidlc-office` → Antigravity Alignment Audit (8-item checklist).