---
title: AGENTS.md — Personalized Accountability Partner
type: agents-md
tags: [agents-md, guardrails, aidlc, personalized-accountability-partner]
version: "1.6"
date: 2026-12-24
status: ready-for-audit v1.6 — L-02 closed (05-slot vacancy documented); docs-only state recorded; C-03 closed in 02; specialist sign-off conditional; AGY lock required
owner_planner: "@senior-system-architect"
auditor: antigravity
target_repo_path: "AGENTS.md"
---

# AGENTS.md — Personalized Accountability Partner

> **Scope Rule:** Lightweight root harness file for AI agents. **Do NOT duplicate** data schemas (`docs/master-files/02-trd.md`), user stories (`03-app-flow.md`), or task lists (`06-implementation-plan.md`) here.

---

## 1. Project Snapshot & Canonical Specs

- **Project:** Personalized Accountability Partner — Local-first daily accountability PWA with live clock, time-in/out alarms, Pomodoro, weather, AI companion, top-3 tasks, and streak counter.
- **Repository:** https://github.com/AEAndres-dev/personalized-accountability-partner.git
- **Local Path:** C:\dev\projects\AEAndres-dev\personalized-accountability-partner
- **Canonical Master Files:**
  - PRD (Scope & Non-Goals): [docs/master-files/01-prd.md](docs/master-files/01-prd.md)
  - TRD (Architecture, Schemas & APIs): [docs/master-files/02-trd.md](docs/master-files/02-trd.md)
  - App Flow & EARS Stories: [docs/master-files/03-app-flow.md](docs/master-files/03-app-flow.md)
  - Design Brief & Tokens: [docs/master-files/04-design-brief.md](docs/master-files/04-design-brief.md)
  - Implementation Plan: [docs/master-files/06-implementation-plan.md](docs/master-files/06-implementation-plan.md)
  - **Research Brief:** [docs/master-files/research-brief.md](docs/master-files/research-brief.md)
  - **05 slot: intentionally vacant.** No `05-*.md` exists by design — numbering stops at `06`. `AGENTS.md` is a lightweight root harness, **not** a seventh master file, and `docs/audit-reports/` holds dated audit records (not numbered specs). Any tooling that assumes six numbered master files must treat `06-implementation-plan.md` as the sixth and `research-brief.md` as supporting evidence.

---

## 2. Repository Directory Map

> **Current on-disk state (2026-12-24): docs-only.** Commit `7a84af5` deleted all scaffold/code/CI/PWA/script files (`public/`, `src/`, `tests/`, `scripts/`, `.github/`, `vite.config.ts`, `tsconfig.json`, `package.json`, `index.html` are all absent; backup tag `archive/hermes-premature-scaffold`). The tree below is the **target** layout for T-01, not the current state — T-01 is Not Started / Executor-Owned and creates it from scratch.

```text
.
├── AGENTS.md
├── docs/master-files/     # 6 Master Files (read before editing code)
├── public/                # Static assets (icons, manifest, offline.html)
├── src/                   # Application source
│   ├── adapters/          # AI adapter implementations (strategy pattern)
│   ├── components/        # React components (widgets, UI)
│   ├── hooks/             # Custom React hooks (timers, storage, audio)
│   ├── services/          # Domain services (alarm scheduler, pomodoro, weather)
│   ├── stores/            # Zustand stores + persistence
│   ├── types/             # TypeScript interfaces (SINGLE SOURCE OF TRUTH)
│   ├── utils/             # Pure functions (formatting, validation, date)
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css          # Design tokens (CSS custom properties)
├── tests/                 # Unit & integration tests (mirrors src/)
├── .github/workflows/     # Strict CI workflows
├── vite.config.ts
├── tsconfig.json
├── package.json
└── index.html
```

---

## 3. Exact Verification Commands

| Action | Command |
|---|---|
| **Install** | `npm ci` |
| **Dev Server** | `npm run dev` |
| **Typecheck** | `npm run typecheck` |
| **Lint** | `npm run lint` |
| **Test** | `npm run test` |
| **Test (UI)** | `npm run test:ui` |
| **Test (Coverage)** | `npm run test:coverage` |
| **Build** | `npm run build` |
| **Preview Build** | `npm run preview` |
| **PWA Audit** | `npm run pwa:audit` |

### package.json Scripts (Canonical)

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:ui": "vitest --ui",
    "test:coverage": "npm run test:coverage:logic && npm run test:coverage:components",
    "test:coverage:logic": "vitest run --config vitest.config.logic.ts",
    "test:coverage:components": "vitest run --config vitest.config.components.ts --passWithNoTests",
    "pins:check": "node scripts/pins-check.mjs",
    "secrets:check": "node scripts/secret-grep.mjs",
    "pwa:assert": "node scripts/pwa-assert.mjs",
    "pwa:audit": "node scripts/pwa-audit.mjs"
  }
}
```

---

## 4. Non-Negotiable Engineering & Scope Guardrails

1. **Enforce Non-Goals:** Never implement features listed in `01-prd.md` Section 5 (Explicit Non-Goals) without explicit user approval. This includes: no auth, no cloud sync, no native mobile, no TTS/STT, no paid APIs, no client-exposed keys.
2. **Zero-Secret Client Rule:** Never commit `.env` files, API keys, or tokens, and never bundle server secrets into client code. AI endpoint URL + optional key are user settings stored in localStorage (localhost only).
3. **Free-Tier & Local-First:** External integrations must have graceful offline/fallback behavior and `$0` hosting compatibility. Open-Meteo (no key), local AI endpoint (optional), curated offline fallback (always works).
4. **Surgical Diffs:** Touch only files required by the active task in `06-implementation-plan.md`; run typecheck + lint + tests before reporting done.
5. **Timer Accuracy:** Schedule on wall-clock deadlines (`endsAt = Date.now() + remainingMs`) and recompute on every tick, `visibilitychange`, `focus`, and `online`. Use one `AudioContext` and one oscillator per firing for foreground playback; keep the context running while an alarm may fire. Never use `setInterval`/`setTimeout` or `performance.now()` as a durable clock. A single one-shot timer is permitted only to wake the scheduler for snooze/resume/visibility, never as the source of elapsed time. A static PWA cannot wake a closed tab (Notification Triggers never shipped); F-02 is a best-effort reminder while the app is running, not safety-critical.
6. **Tab Throttling & Audio Resume:** Page timers are throttled when hidden (~1/s, then ~1/min after 5 min hidden + 30 s silent); audio *playing* exempts the tab, not the audio clock. Do **not** suspend the AudioContext on hide if an alarm may fire — that silences it. If autoplay policy suspended it, call `resume()`; WebKit may need ~200 ms before it resolves, so verify `state === 'running'` and fall back to the in-app banner/notification if not. `performance.now()` is in-frame drift only.
7. **Storage Hygiene:** Validate every store (including `pomodoro`) with Zod 4.6.7 only (no typebox); on corruption → non-blocking toast, reset that store to defaults/empty, back up raw JSON to `localStorage['pap:corrupt-backup:<store>:<timestamp>']`. Handle `QuotaExceededError` with a localStorage fallback for critical settings only and a non-blocking data-loss banner.
8. **Accessibility Baseline:** `font-variant-numeric: tabular-nums` on all timers/clocks/streaks; `:focus-visible` rings; `aria-live="polite"` for milestones only; respect `prefers-reduced-motion`.
9. **CSP Compliance:** No `eval`, no inline scripts except SW registration. Connect-src limited to Open-Meteo + localhost.
10. **JSON Round-Trip:** Export/import must preserve all entity data with 100% fidelity.

---

## 5. AIDLC Memory & Handoff Protocol

- **Graphify-Before-Grep:** If `graphify-out/graph.json` exists, query it (`graphify query` / `def` / `callers`) before raw file greps. Run `graphify update .` after code changes.
- **Mnemosyne (`default` bank):** Hermes agents read/write working state; Antigravity audits and promotes verified outcomes to `C:\Hermes-Obsidian-Vault`.
- **PR & Audit Gate:** Hermes/Dev does not open GitHub PRs directly. Post readiness in Discord `#aidlc-office` (`READY-FOR-AUDIT`) mentioning `@antigravity` for PR creation, Strict CI, and CodeRabbit audit.
- **Pre-Audit Gate:** Before posting `READY-FOR-AUDIT`, run `local_pre_audit` on changed files to catch obvious bugs/hygiene issues locally first.

---

## 6. CI Pipeline Order (GitHub Actions)

**Strict sequence — each step must pass before next runs:**

1. `npm ci` (clean install; lock in sync)
2. `npm run typecheck` (TypeScript strict mode)
3. `npm run lint` (ESLint flat config + TypeScript ESLint; `no-restricted-syntax` bans `dangerouslySetInnerHTML`)
4. Staged coverage — two jobs, both required before build:
   - `npm run test:coverage:logic` — Job A: include `src/services/**`, `src/stores/**`, `src/adapters/**`, `src/utils/**` (plus `src/types/index.ts` only if exercised); all four metrics ≥80; blocking; per-job report.
   - `npm run test:coverage:components` — Job B: include `src/components/**` + `src/App.tsx`; thresholds explicitly 0/report-only now, ratchet floor 50% branch before READY-FOR-AUDIT; per-job report; before/after numbers in the ratchet PR.
   The full suite runs twice (include scopes the report, not the test run). `src/types` must be excluded or exercised via `createDefaultSettings`/`MAX_TASKS`; the old all-src 80 gate must not leak into Job A.
5. `npm run build` (Vite production build → `dist/`)
6. One step — `npm run pwa:audit` (single entrypoint: runs `pwa:assert` internally — manifest fields, 192/512 dimensions, offline.html precache, maskable purpose — plus core Lighthouse categories performance/accessibility/best-practices/SEO, Lighthouse 13.9.1 has no PWA category, with score floors; no separate assert step, no Lighthouse PWA ≥90).

### Required GitHub Actions Secrets
- None for the six-step gate (all local).
- `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` and `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` only in a separate conditional deploy workflow or platform Git integration; never in the required gate.
- Add the `npm ls` all-pin gate and the literal-assignment-only secret grep to the workflow; type fields and YAML variable names are not secrets.

---

> [!NOTE] Optional Modules A & B deleted — not applicable (no monorepo, no local Docker services).
