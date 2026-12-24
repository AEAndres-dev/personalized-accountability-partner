# `.aidlc/` Workspace Layout

Discord is the **control plane** ("pass the spotlight" with short pointers); `.aidlc/` is the **data plane** (artifacts on disk).

- **Canonical Master Files (v2.0):** Live in `docs/master-files/` (files 1–4, 6) and root `AGENTS.md` (file 5).
- `.aidlc/planner/master-files/` — Optional planner staging/pointers only (never a duplicate source of truth).
- `.aidlc/planner/startup-agents-artifacts/` — **Gitignored.** Ephemeral 5-bot + PM opinions.
- `.aidlc/executor/dev-logs/` — **Gitignored.** Raw executor build/test/change logs.

## Naming Convention
`<YYYY-MM-DD>-<ticket-id>-<role>.md` (e.g., `2026-12-23-T001-system-architect.md`, `2026-12-23-T001-kirocrew.md`).
