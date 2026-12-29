---
title: Master Files Alignment Audit — Personalized Accountability Partner
type: audit-report
tags: [audit, aidlc, master-files, personalized-accountability-partner]
date: 2026-12-24
timezone: PHT (UTC+08)
auditor: antigravity
scope: docs/master-files/ (6 files) + AGENTS.md + scaffold/CI cross-check
verdict: CONDITIONAL PASS
---

# Master Files Alignment Audit — Personalized Accountability Partner

> **Auditor:** Antigravity  
> **Date:** 2026-12-24 (PHT, UTC+08)  
> **Scope:** [docs/master-files/](../master-files/) (`01-prd.md`, `02-trd.md`, `03-app-flow.md`, `04-design-brief.md`, `06-implementation-plan.md`, `research-brief.md`), root [AGENTS.md](../../AGENTS.md), and the current repository scaffold, scripts, and CI configuration.  
> **Verdict:** **CONDITIONAL PASS** — Strong architectural hardening across v1.1–v1.5, but **3 Critical/Blocker gaps** and **4 High/Medium cross-document drift items** must be resolved before T-01/T-10 sign-off or `READY-FOR-AUDIT`.

---

## 1. Executive Summary & Live Verification Snapshot

The Hermes Agent startup team produced a well-structured set of master files. Iterative revisions (especially `02-trd.md` v1.5 and `06-implementation-plan.md` v1.5) caught and corrected major browser/PWA traps:
- Honest wall-clock deadline math (`endsAt - Date.now()`) and explicit closed-tab alarm limitations.
- Epoch-based Pomodoro durability in IndexedDB (`pomodoro` store).
- Replacing the deprecated Lighthouse PWA ≥90 claim with Lighthouse 13 core categories + static `pwa:assert` checks.
- Secret-free CI with ESLint `no-restricted-syntax` banning `dangerouslySetInnerHTML`.

However, cross-checking the specs against each other and against the actual repository scaffold revealed concrete drift and incomplete T-01/T-09 prerequisites.

### Live Verification Commands (Run 2026-12-24)
| Check | Command | Exit | Result |
|---|---|---|---|
| Typecheck | `npm run typecheck` | `0` | Passed |
| Lint | `npm run lint` | `0` | Passed |
| Pin Gate | `npm run pins:check` | `0` | Passed (24 packages checked, **but 5 pinned packages are omitted**) |
| Secret Scan | `npm run secrets:check` | `0` | Passed |
| PWA Assert | `npm run pwa:assert` | `1` | **Failed** (1×1 placeholder icons; missing `public/offline.html`) |

---

## 2. Document-by-Document Scorecard

| Document | Version / Status | Assessment | Key Issues |
|---|---|---|---|
| [01-prd.md](../master-files/01-prd.md) | v1.3 / Locked | **Good** | §6 cites stale `Lighthouse PWA audit`; F-10 (P2) boundary should be reinforced in `04-design-brief.md`. |
| [02-trd.md](../master-files/02-trd.md) | v1.5 / Locked | **Good (with schema gaps)** | `AlarmSchedule` missing `lastFiredAt`; `PomodoroState` missing `id`; `aiHistory` cap 20 vs 50; `IAIAdapter.generateNote` signature mismatch; `@eslint/js` & `globals` missing from §3 locked deps; `aiApiKey` export policy undefined; CSP missing `127.0.0.1:*`. |
| [03-app-flow.md](../master-files/03-app-flow.md) | v1.4 / Locked | **Good (with 2 logic bugs)** | §3 Pomodoro state diagram transitions `ShortBreak --> LongBreak` instead of `Focus --> LongBreak`; §6 AI timeout (`>5s`) contradicts US-05 (`>3s`). |
| [04-design-brief.md](../master-files/04-design-brief.md) | v1.3 / Locked | **Good** | §3 Light mode and §6 Theme toggle lack an explicit `P2 / Deferred (F-10)` badge. |
| [06-implementation-plan.md](../master-files/06-implementation-plan.md) | v1.5 / Locked | **Needs Sync** | Stale repo-state claims (`.github/workflows/` absent is false; `AGENTS.md` write blocked is stale); §4 Readiness Gate cites old v1.3/v1.4 versions; coverage split across 3 `vitest.config*.ts` files not reflected. |
| [research-brief.md](../master-files/research-brief.md) | v1.1 / Verified | **Drift** | `status: Verified` contradicts `sign-off PENDING`; supersession banner only covers §3 and §5, leaving outdated §1, §2, §9, and §10 unmarked. |
| [AGENTS.md](../../AGENTS.md) & Scaffold | v1.5 / Locked | **Partial** | `typecheck`/`lint` pass; `pins-check.mjs` misses 5 packages; PWA icons are 1×1 placeholders; `public/offline.html` & `public/apple-touch-icon.png` missing; 0 git commits on `main`. |

---

## 3. Critical / Blocker Findings (Must Fix Before T-01/T-10 Sign-Off)

### C-01: Pin-Gate Script & TRD §3 Dependency Drift
- **Evidence:**
  - `scripts/pins-check.mjs` (lines 4–29) checks 24 packages and **omits** `@types/react` (`19.3.4`), `@types/react-dom` (`19.3.0`), `lucide-react` (`0.460.0`), `@eslint/js` (`9.39.5`), and `globals` (`14.0.0`). This violates `02-trd.md` §3 (line 106) and `06-implementation-plan.md` T-10 (line 138), which require checking *every* 02 pin including `@types`.
  - `02-trd.md` §3 locked `package.json` block (lines 70–103) omits `@eslint/js` (`9.39.5`) and `globals` (`14.0.0`), even though both are in `package.json`, imported by `eslint.config.js`, and referenced in `02-trd.md` §8 (line 532).

### C-02: Incomplete T-01 / T-09 PWA Assets (Placeholder Icons & Missing Offline Shell)
- **Evidence:**
  - `public/icons/pwa-192.png`, `public/icons/pwa-512.png`, and `public/favicon.ico` are 68-byte `1×1` placeholders (`npm run pwa:assert` fails).
  - `public/apple-touch-icon.png` (referenced in `vite.config.ts` line 10) and `public/offline.html` (referenced in `vite.config.ts` line 26 as `navigateFallback: 'offline.html'`) do not exist.
  - `index.html` lacks `<link rel="icon">` and `<link rel="apple-touch-icon">` tags required by `06-implementation-plan.md` T-01.

### C-03: Unresolved Data Contract & Schema Mismatches (`02-trd.md` §4.2/§5 & `src/types/index.ts`)
- **Evidence:**
  1. `AlarmSchedule` (`02-trd.md` lines 250–258; `src/types/index.ts` lines 136–144) omits `lastFiredAt?: number` (or episode guard), which is required by `02-trd.md` §4.1/§4.3, `03-app-flow.md` US-02, and `06-implementation-plan.md` T-04.
  2. `PomodoroState` (`02-trd.md` lines 265–274; `src/types/index.ts` lines 151–160) omits `id: 'current'` even though the `pomodoro` IndexedDB store uses `keyPath: 'id'`.
  3. `aiHistory` retention cap is `50` in `02-trd.md` §4.1 and `06-implementation-plan.md` T-07, but `20` in `02-trd.md` §5 table (line 314).
  4. `IAIAdapter.generateNote` takes `context: AIContext` in `02-trd.md` §5 table (line 314) vs `request: AIAdapterRequest` in the §5 interface (line 322).
  5. `AppSettings.aiApiKey` export handling is unspecified for US-09 JSON export — exporting it raw risks leaking a local secret in backup files.

---

## 4. High / Medium Cross-Document Drift Findings

- **M-01 — Stale Repo & Version Claims in `06-implementation-plan.md`:**
  - Claims `.github/workflows/` is absent (T-10, line 142), but `.github/workflows/ci.yml` already exists.
  - Claims `AGENTS.md` write is blocked (line 157), but `AGENTS.md` is already at v1.5.
  - §4 Readiness Gate (lines 166–173) still cites old `v1.3`/`v1.4` versions instead of `v1.5`.
  - References `vitest.config.ts` as the single coverage config, whereas the repo splits staged coverage across `vitest.config.logic.ts` and `vitest.config.components.ts` (leaving `vitest.config.ts` with the old global 80% threshold).

- **M-02 — `01-prd.md` §6 & `04-design-brief.md` F-10 Boundary:**
  - `01-prd.md` §6 (line 75) still cites `Lighthouse PWA audit` instead of core Lighthouse categories + `npm run pwa:assert`.
  - `04-design-brief.md` §3 (Light mode) and §6 (Theme toggle) do not explicitly mark those items as `P2 / Deferred (F-10)`, risking accidental Phase-1 implementation.

- **M-03 — `research-brief.md` Sign-Off & Supersession Scope:**
  - Header states `status: Verified` while `researcher` notes `@ground-truth-mcp-research-specialist sign-off PENDING` (and footer says sign-off is required before locking `02-trd.md`).
  - Top supersession banner only calls out §3 and §5, leaving outdated directives in §1 (`^` version ranges), §2 (`current_weather=true`), §9 (`--only-categories=pwa`, legacy eslint flags), and §10 (audio-clock throttling claim) unmarked.

- **M-04 — `03-app-flow.md` State Machine & Timeout Contradictions:**
  - §3 Pomodoro state diagram (line 51) transitions `PomodoroShortBreak --> PomodoroLongBreak: Short Break Done (cycles = 4)` instead of `PomodoroFocus --> PomodoroLongBreak`.
  - §6 Global Exception Matrix lists AI timeout as `> 5s`, contradicting `US-05` and `06` T-07 (`>3s`).
  - `02-trd.md` §6.2 sequence diagram wording (`Schedule oscillator.start(when) using audio clock`) is slightly ambiguous compared to §4.3 (wall-clock deadline decides firing; audio clock schedules foreground playback).

---

## 5. Low / Hygiene & DX Notes

- **L-01 — CSP `127.0.0.1:*`:** `02-trd.md` §7 CSP `connect-src` allows `http://localhost:*` only. Consider adding `http://127.0.0.1:*` for Windows local LLM servers (Ollama, LM Studio, Unsloth Studio).
- **L-02 — Missing `05-*.md` Slot:** `05-*.md` is absent from `docs/master-files/` by design (root `AGENTS.md` fills the `05` slot). Add a brief note in `docs/master-files/` or `AGENTS.md` to prevent future confusion.
- **L-03 — Zero Git Commits:** `git log` shows `main` has no commits yet. Create a clean baseline commit before starting T-02 implementation.

---

## 6. Verified Strengths (Keep As-Is)

- **Scope & Non-Goals:** `01-prd.md` §5 and `AGENTS.md` §4 cleanly block auth, cloud sync, native mobile, TTS/STT, and paid APIs.
- **Timer & Browser Honesty:** `02-trd.md` §4.3 and `03-app-flow.md` US-02 accurately document Chrome throttling and closed-tab PWA limits.
- **Zero-Secret Posture:** `eslint.config.js` (`no-restricted-syntax` banning `dangerouslySetInnerHTML`) and `scripts/secret-grep.mjs` are already wired and passing.
- **EARS Traceability:** `03-app-flow.md` covers all P0/P1 features (`US-01`–`US-09`) with clear edge-state and recovery matrices.

---

## 7. Remediation Checklist by Owner

- **@senior-system-architect (`02-trd.md`, `src/types/index.ts`, `AGENTS.md`):**
  - [ ] Add `lastFiredAt?: number` to `AlarmSchedule` and `id: 'current'` to `PomodoroState` in `02-trd.md` §4.2 and `src/types/index.ts`.
  - [ ] Reconcile `aiHistory` cap (`50` everywhere) and `IAIAdapter.generateNote` signature (`AIAdapterRequest` vs `AIContext`) in `02-trd.md` §5.
  - [ ] Define `aiApiKey` stripping/redaction policy for US-09 JSON export.
  - [ ] Add `@eslint/js` (`9.39.5`) and `globals` (`14.0.0`) to `02-trd.md` §3 locked dependencies; consider adding `http://127.0.0.1:*` to §7 CSP.

- **@product-discovery-ideation (`01-prd.md`, `03-app-flow.md`, `04-design-brief.md`):**
  - [ ] Update `01-prd.md` §6 `Lighthouse PWA audit` to core Lighthouse categories + `npm run pwa:assert`.
  - [ ] Fix `03-app-flow.md` §3 Pomodoro state diagram (`PomodoroFocus --> PomodoroLongBreak`) and align §6 AI timeout to `>3s`.
  - [ ] Add explicit `P2 / Deferred (F-10)` badges to Light mode / Theme toggle in `04-design-brief.md` §3 and §6.

- **@project-manager-scope-guardrail (`06-implementation-plan.md`, `research-brief.md`):**
  - [ ] Update `06-implementation-plan.md` §2/§4 to reflect existing `.github/workflows/ci.yml`, `AGENTS.md` v1.5, v1.5 master-file versions, and the 3 `vitest.config*.ts` files.
  - [ ] Resolve `research-brief.md` sign-off status and expand its top supersession banner to cover §1, §2, §9, and §10.

- **@qa-code-safety-engineer / Executor (`scripts/`, `public/`, `index.html`, git):**
  - [ ] Add the 5 missing pinned packages (`@types/react`, `@types/react-dom`, `lucide-react`, `@eslint/js`, `globals`) to `scripts/pins-check.mjs`.
  - [ ] Replace 1×1 placeholder icons with real 192×192, 512×512 (`any maskable`), 180×180 `apple-touch-icon.png`, and `favicon.ico`; add `public/offline.html` and `index.html` icon links so `npm run pwa:assert` passes.
  - [ ] Create a clean baseline commit on `main`.

---

## Post-Audit Revision Note — 2026-12-24 (QA/CI)

> **Historical evidence (2026-12-24):** This note supersedes the stale “Live Verification” table and scorecard rows above (which reflect dated pre-reset checks) for the 2026-12-24 audit. The verdict at that time was **CONDITIONAL PASS**; `scripts/` and `.github/workflows/ci.yml` were subsequently restored for PR #1.

- `06` v1.6 status/§4 corrected with an explicit version list (01 v1.3, 02 v1.5, 03 v1.4, 04 v1.3, AGENTS v1.5, 06 v1.6), `src/types` v1.5, and “workflow push only.” The PM’s `ready-for-audit` ripple (L7, L17, L153, L159, §4 heading/items, Hub status column) is still pending.
- `research-brief` v1.2 is signed: specialist conditional sign-off recorded 2026-12-23 (research verified, C-03 closed; AGY lock pending). No waiver.
- C-01 closed on both halves: `pins-check.mjs` covers 29 packages and passes; `02` §3 includes `@eslint/js` 9.39.5 and `globals` 14.0.0.
- C-02 closed on QA side: real 192/512/180 icons, multi-size `favicon.ico`, `public/offline.html`, `public/apple-touch-icon.png`, and `index.html` icon links; `npm run build` 0, `npm run pwa:assert` 0, `npm run pwa:audit` 100/100/100/91 exit 0; baseline commit `dc3b239` is on `main`.
- C-03 closed in `02` v1.5 and `src/types`: `AlarmSchedule.lastFiredAt`, `PomodoroState.id: 'current'`, aiHistory cap 50, `generateNote(request: AIAdapterRequest)`, and the `aiApiKey` redaction/egress/import re-prompt policy. Verified by grep; `npm run typecheck` exits 0.
- 01/02/03/04/AGENTS are `ready-for-audit`; 06 and the Hub still carry `Locked` labels pending the PM’s `ready-for-audit` ripple.
- `audit/status-sync` commit `c603e1c` carries the status/C-03 sync; `main` is at `dc3b239`. PR to AGY pending.
