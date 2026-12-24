---
title: Product Requirements Document (PRD): Personalized Accountability Partner
type: master-file
tags: [master-file, prd, aidlc, personalized-accountability-partner]
version: "1.4"
date: 2026-12-24
status: ready-for-audit v1.4 — docs-only state reconciled (no code/CI/PWA on disk; T-01 Executor-Owned); spec-complete; AGY lock required
owner_planner: "@product-discovery-ideation"
auditor: antigravity
target_repo_path: "docs/master-files/01-prd.md"
---

# Product Requirements Document (PRD): Personalized Accountability Partner

> **Scope Rule:** This document defines **What** and **Why** only. Tech stack, data schemas, UI tokens, and task breakdowns belong in `02-trd.md`, `04-design-brief.md`, and `06-implementation-plan.md`.

---

## 1. Document Control

| Field | Value |
|---|---|
| **Project Name** | Personalized Accountability Partner |
| **Repository** | https://github.com/AEAndres-dev/personalized-accountability-partner.git |
| **Version / Status** | v1.4 / ready-for-audit (AGY lock required); v1.3 in review superseded |
| **Planner Owner** | @product-discovery-ideation |
| **Scope Guardrail** | @project-manager-scope-guardrail |
| **Auditor** | Antigravity |

---

## 2. Executive Summary & Problem Statement

- **One-Line Pitch:** A local-first, portfolio-ready daily accountability PWA that combines live clock, time-in/out alarms, Pomodoro timer, weather, and an encouraging AI side-panel companion — all running at $0 hosting cost with full local data ownership.
- **Problem Statement:** Existing productivity tools either require cloud accounts, lack local-first guarantees, or miss the specific combination of real-time alarms + Pomodoro + weather + AI encouragement that Angelo needs for daily AIDLC check-ins and habit consistency.
- **Product Positioning:** Personal-first, portfolio-ready local-first Web App / PWA deployable to Vercel or Cloudflare Pages ($0 tier).

---

## 3. Target User & Positioning

| Persona | Context & Proficiency | Primary Goal | Key Pain Point |
|---|---|---|---|
| **Primary User (Angelo)** | AI/Cloud Engineer; runs Hermes AIDLC daily | Unified dashboard for daily time-in/out, Pomodoro focus blocks, top-3 tasks, streak tracking, and AI companion check-ins — all local, zero-setup | Fragmented tools; no single local-first dashboard with real-time alarms + AI companion that works offline |
| **Portfolio Visitor** *(if public)* | Recruiter / Peer Engineer | Evaluate craft & live demo in <60s | Needs zero-setup demo with no auth/API keys |

---

## 4. Phase 1 MVP Scope (MoSCoW)

| ID | Feature / Capability | Priority | User Value | Link to App Flow |
|---|---|---|---|---|
| F-01 | Live Clock (PHT default / auto-detect local timezone) | P0 (Must) | Always-visible current time for time-in/out awareness | 03-app-flow.md#US-01 |
| F-02 | Real-Time Time-In / Time-Out Alarm Clock (configurable schedules + audible/visual alert) | P0 (Must) | Enforces daily work boundaries with audible/visual cues while the app is running; background firing is best-effort, closed tab is not covered | 03-app-flow.md#US-02 |
| F-03 | Pomodoro Timer (focus / short break / long break cycles) | P0 (Must) | Structured deep-work intervals with automatic cycle progression | 03-app-flow.md#US-03 |
| F-04 | Live Weather Widget (Open-Meteo, city search / geolocation, cached) | P0 (Must) | Contextual weather for daily planning without API keys | 03-app-flow.md#US-04 |
| F-05 | Side-Panel AI Companion (positive daily notes, gentle check-ins, encouragement) | P0 (Must) | Human-like accountability partner; works via local LLM endpoint with offline fallback | 03-app-flow.md#US-05 |
| F-06 | Daily Top-3 Focus Tasks (CRUD, persistence, streak-linked) | P0 (Must) | Clarifies daily priorities; feeds streak counter | 03-app-flow.md#US-06 |
| F-07 | Consistency / Streak Counter (daily check-in streak) | P0 (Must) | Visual proof of consistency; motivates daily return | 03-app-flow.md#US-07 |
| F-08 | PWA Install + Offline Support (Service Worker, cache-first) | P1 (Should) | Installable app experience; works fully offline after first load | 03-app-flow.md#US-08 |
| F-09 | JSON Import/Export (full data portability) | P1 (Should) | User owns data; backup/restore/migrate freely | 03-app-flow.md#US-09 |
| F-10 | Light/Dark/System Theme Toggle | P2 (Defer) | Visual comfort; deferred to Phase 2 | — |

---

## 5. Explicit Non-Goals (Scope Guardrails)

@project-manager-scope-guardrail **MUST BLOCK** any task or PR introducing these in Phase 1:

- No user authentication, accounts, or multi-tenant backend
- No cloud database or cross-device sync
- No native mobile app (PWA only)
- No Voice TTS/STT
- No paid APIs or client-exposed API keys
- No analytics/telemetry beyond local debug console
- No server-side rendering or backend APIs (static export only)
- No multi-user workspaces or sharing features

---

## 6. Success Criteria & Measurable Signals

| Metric / Signal | Target (Phase 1) | How Verified |
|---|---|---|
| **Core Loop Completion** | User completes primary workflow (time-in → Pomodoro × 3 → time-out → streak++) in <60s | Manual / E2E test |
| **Zero-Cost Hosting & Local Ownership** | $0/mo hosting; 100% local state exportable via JSON | 02-trd.md + CI |
| **Test & Audit Gate** | 100% P0 stories covered; 0 CodeRabbit blockers | 06-implementation-plan.md |
| **Offline-First Functionality** | All P0 features work offline after first load (Service Worker cached) | Core Lighthouse categories only (performance/accessibility/best-practices/SEO; Lighthouse 13.9.1 has no PWA category) + `npm run pwa:assert` static checks (manifest fields, 192/512 dimensions, offline.html precache) — **no Lighthouse PWA ≥90**; manual offline toggle |
| **Alarm Honesty** | Foreground ≈ ±500 ms; background best-effort up to ~60 s late; closed tab never | Manual QA + mocked-clock test; documented in 02-trd.md §4.3 |
| **AI Companion Fallback** | Deterministic positive notes served when local LLM endpoint unavailable | Integration test |

---

## 7. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Browser tab throttles background timers; static PWA cannot wake a closed tab | High | Medium | Wall-clock deadline math (`endsAt - Date.now()`) + `visibilitychange`/focus resync; Notification API as enhancement only; Service Worker handles offline shell/notification clicks, not closed-tab scheduling. Position F-02 as a best-effort reminder while the app is running, not safety-critical |
| Users expect time-in/out to fire with the app closed | High | High | No OS-level guarantee; state the limitation in settings/UI; notifications only while the app is running |
| Local AI endpoint unavailable on public demo | High | Low | Pluggable adapter with curated offline fallback (deterministic positive notes array) |
| Notification permission denied by user | Medium | Medium | In-app visual + audio alert via Web Audio API as primary; Notification API as enhancement |
| Open-Meteo API rate limits or downtime | Low | Low | Local cache with TTL (10 min); stale-while-revalidate; graceful offline badge |
| localStorage quota exceeded (5-10MB) | Low | Medium | IndexedDB fallback for larger datasets; JSON export before clearing |
| PWA Service Worker caching stale assets | Low | Medium | Versioned cache names; skipWaiting + clients.claim; update prompt |

---

## 8. Cross-References

- **Architecture, Stack & Data Contracts:** [02-trd.md](02-trd.md)
- **User Journeys & EARS Stories:** [03-app-flow.md](03-app-flow.md)
- **Visual System & Accessibility:** [04-design-brief.md](04-design-brief.md)
- **Repo Guardrails:** [AGENTS.md](../../AGENTS.md)
- **Execution Roadmap:** [06-implementation-plan.md](06-implementation-plan.md)
