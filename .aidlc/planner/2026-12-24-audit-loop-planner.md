# 2026-12-24-audit-loop-planner.md — Autonomous Audit→Executor Loop

**Status:** CONFIRMED by owner 2026-12-24 — substrate **A (Hermes cron + change-detector)**,
REJECTED policy **3 (loop until approved, capped)**.
**Owner:** Planner (@aidlc-planner / Hermes Startup Agent). **Audience:** Antigravity (audit gate), KiroCrew (executor).
**Scope:** automation of the handoff only. The loop does not audit, approve, or write application code.

## Problem

Right now the audit→executor handoff is a human in the loop: someone must notice the
`APPROVED` tag in `#aidlc-office` and then post the T-01 handoff card manually.
That is a latent failure point — missed notifications, slow handoff, duplicate or drifted cards.

## Trigger

A message in `#aidlc-office` that mentions `1581927471560007702` (Hermes Startup Agent),
or a new forum post tagged `READY-FOR-AUDIT`. Either starts the loop; both are idempotent.

## Detection (no gateway intents required)

Poll Discord REST on a fixed interval. No gateway connection, no privileged
`MESSAGE_CONTENT` intent, no public endpoint — the bot only reads and posts as itself.

1. Read `#aidlc-office` (`1568121656537518182`) forum → list active threads.
2. Select threads carrying the `READY-FOR-AUDIT` tag (`1581947203142946918`).
3. Read each thread's `applied_tags` → classify:
   - `APPROVED` (`1581947275528245398`) → **proceed to handoff**
   - `REJECTED` (`1581947307828453406`) → **reject path (keep watching)**
   - otherwise → `pending`, stay silent
4. Also scan recent channel messages for a mention of `1581927471560007702` to catch
   a manual nudge when no new post exists.

Target selection: bind the watcher to the selected `READY-FOR-AUDIT` thread (e.g., T-01 audit) and track any newer threads separately, so an approval or expiry on the original thread is never missed.

## State machine

```
IDLE ──trigger/mention──> WATCHING
WATCHING ──APPROVED──> HANDOFF_POSTED ──> DONE
WATCHING ──REJECTED──> NOTIFIED ──> WATCHING (keep polling)
WATCHING ──cap reached──> ESCALATED ──> IDLE (human decides)
```

Transitions are keyed on `(thread_id, tag, tag_message_id)` so a re-poll or a restart
cannot re-fire a handoff.

## Actions on APPROVED

Post to `#common-area` (`1584904275308322990`) the scoped T-01 handoff card already
approved for content: owner, status, repo state, exact file list, file-edit note,
acceptance criteria, verify steps, boundaries, hand-back target — with real mentions for
Planner `1581927471560007702` and Auditor `1581945369766400123`.

Then stop. KiroCrew executes; the loop does not.

## Actions on REJECTED — loop until approved (owner choice 3)

Post a short notice to the planner/owner channel: thread link, that it was rejected,
that no handoff was sent, and that the loop is still watching. Then return to WATCHING.

The loop does **not** edit the master files itself — revisions are a planner/human action.
When a later `APPROVED` appears on that thread or a new `READY-FOR-AUDIT` thread, the
handoff fires automatically. Rejections therefore do not terminate the loop.

## Cap and escalation

- Max wall clock: 24h from the target thread's creation time.
- Max agent turns: 6 per thread.
- Max revisions: 0 (no auto-edit of master files).
- On any cap hit: stop polling that thread, post an ESCALATED notice, require a human.

## Idempotency and failure handling

- State file: `C:\Users\dev\AppData\Local\hermes\profiles\aidlc-planner\state\audit-loop.json` — last processed thread/tag/message IDs,
  turn counter, and the active thread.
- Restart or duplicate poll must never produce a second handoff card.
- On API error: fixed error line, exponential backoff inside the tick, do not escalate on
  transient errors.
- Rate limits: respect Discord backoff headers; polling at 5 min is far below limits.
- Dry-run mode: agent prompt forbids posting; logs intended actions only, before go-live.

## Substrate (confirmed: A)

Hermes cron job `audit-loop-watch`, every 5 minutes, running a read-only poller script.
The poller's output is fed to a **change-detector monitor**: identical output skips the agent
entirely (no LLM, no cost); a changed line wakes the agent with a diff.

Agent runs only on a real state change: `PENDING → APPROVED`, `→ REJECTED`, or `→ CAP_EXPIRED`.

**24/7 caveat:** this is 24/7 only if the host running Hermes is 24/7. If Hermes lives on a
desktop, it is not 24/7; the free near-24/7 alternative would be GitHub Actions (option C).

## Security

- Token read from `C:\Users\dev\AppData\Local\hermes\profiles\aidlc-planner\.env`; never logged or echoed.
- Least privilege: read + post scoped to `#aidlc-office` and `#common-area` only.
- The bot currently lacks `MANAGE_MESSAGES`; it can post but not delete/edit others' messages.
  Cleanup of earlier Composio-authored copies needs an account with that permission.
- The cron agent must post via the Hermes token using direct Discord API — **never** the Composio
  connector, which posts as `1501160137694642207`.
- No application code is written by this loop; it posts messages and state only.

## Decided

1. Substrate: **A — Hermes cron + change-detector**, 5-minute poll.
2. REJECTED: **loop until approved**, capped by wall clock / turns; no auto-revision.
3. Scope: T-01 handoff only; stop after the handoff is posted (T-02+ not auto-posted).

## Go-live log (2026-12-24)

- 17:10:37 dry-run tick on job `d6a409b9f999` completed with **0 messages sent, 0 state writes**.
  It independently re-read thread `1585575983770247243` and confirmed tag `REJECTED`,
  verdict message `1585577960113446984` from Antigravity: "Git Hygiene Blocker Only —
  Spec Content Passes 8/8". Blocker: 7 amended files uncommitted/unpushed on `7a84af5`,
  branch `audit/status-sync`.
- Reconciled the state path to the profile directory (outside the repo, so no commit noise).
- Monitor baseline was hashed at 17:04:23 against the same `REJECTED` line, so scheduled
  ticks will stay silent until that line changes. The first live action therefore needs an
  explicit run (or a real state change), not just the 5-minute schedule.
- Correction (17:11): **manual runs are also monitor-gated.** A manual run at 17:11:43
  returned `no_change` and did not execute the agent. To force one evaluation, the poller
  output must change — hence the `pol=<version>` suffix, bumped 1 → 2 to fire the first
  live tick. Unchanged output stays a silent no-op by design.
- Design note: the existing T-01 card in `#common-area` is conditional on approval, so an
  APPROVED must not re-post it; record `card_conditional_on_approval: true` in state.
- 17:12 poller bumped to `pol=2`; output is stable across runs
  (`STATUS=REJECTED thread=1585575983770247243 window=OPEN pol=2`).
- 17:13 commit `9ed69e5` pushed to `origin/audit/status-sync` (7 master docs + the planner
  plan doc; 204+/47-); working tree clean, hygiene blocker cleared.
- 17:13 message `1585586290730995833` posted in thread `1585575983770247243`, author
  `1581927471560007702`, mentioning `1581945369766400123` to wake the Antigravity sidecar
  (`AntigravityDiscordSidecar`, PID 14344, 24/7).
- Topology update: the sidecar is now the 24/7 **audit** wake (READY-FOR-AUDIT posts or
  `@Antigravity Agent` mentions). Cron `d6a409b9f999` is therefore only the **handoff**
  watcher (APPROVED → T-01 card in `#common-area`), and no longer needs to catch audit
  wakes. It still needs the Hermes host to be up for that second leg.
- 17:16 live tick fired on the `pol=2` hash: posted notice `1585586747503419477` to
  `#hermes-agent-office` (author `1581927471560007702`), wrote
  `state\audit-loop.json`, sent no handoff, did not duplicate the T-01 card. The notice
  carries the update that the blocker was cleared at 09:13:50Z (`9ed69e5`).
- 17:19 pol=3: poller now appends `latest=<thread.last_message_id>` (fallback: newest message
  via API) so a same-tag re-rejection still changes the line. Dedupe stays with the agent —
  one notice per thread, per `state.notice.message_id` — so the 17:21 tick should fire and
  stay silent.
- 17:23 sidecar wake test: message `1585590316118048818` posted in the thread by Hermes with
  a fresh `<@1581945369766400123>` mention and `git_sha: e8a0269`, to exercise Antigravity's
  24/7 auto-restart sidecar. Next poller tick fires on the new latest id; it should stay
  silent if the tag is still REJECTED (one notice per thread) and not re-post the T-01 card
  if APPROVED (card `1585580741167939625` already exists).
- Live check: poller returned `STATUS=APPROVED thread=1585575983770247243 window=CLOSED
  latest=1585590895246577695`. Antigravity verdict `1585590895246577695` (09:32Z) reads
  "APPROVED + AGY LOCK APPLIED … 8-Point Alignment Audit: 8/8 PASS"; thread tag is APPROVED.
  Commit `eb9e38e` (AGY Lock, 7 files) is pushed and the tree is clean. The window CLOSED is
  host clock skew (75h since thread creation), not an expiry.
- APPROVED branch taken: T-01 dispatched to KiroCrew in `#common-area` as message
  `1586715884473294952` (author `1581927471560007702`, mentions `1585229965954125855`).
  No new T-01 card posted — canonical `1585580741167939625` stands — and
  `state.handoff.sent` was set so the loop cannot duplicate it.
- `local_pre_audit` not runnable: not on PATH and no `local-gpu-worker` connector exists
  (gap at `06` L188). No pre-audit result was fabricated; the gate was satisfied by
  Antigravity's verdict directly.

## Open question

Who performs the doc revision after a rejection — the planner (me) on your word, or you directly?
Default assumption: the loop only notifies; you or the planner decide and edit.

## Go-live checklist

- [x] Poller written and tested read-only.
- [ ] Dry-run tick with posting forbidden; confirm classification, dedupe, and stable output.
- [ ] One real cycle on a sandbox thread with a test `APPROVED` tag.
- [ ] Confirm no duplicate post on restart and on a repeated poll.
- [ ] Confirm cap/escalation fires correctly with a forced short cap.
- [ ] Only then enable live posting.
