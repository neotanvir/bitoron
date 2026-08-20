# Bitoron AI Agent Protocol

> The operating manual for all AI agents (AG, CC, ZCode, or any future
> agent) working on this repository. Established 2026-08-21 from the
> proven BTR-008 → BTR-010 cycle. Changes to this file require OWNER
> approval.

## 1. Purpose

Work must never depend on one AI session. Any agent must be able to resume
from the repository alone after token exhaustion, context loss, or a
session handover. The documents in `docs/ai/` are the single source of
truth — chat history is not.

## 2. Agent Roles

| Role | Responsibility | Hard boundaries |
|---|---|---|
| **OWNER** | Approves all gates, issues commit/push/deploy commands, decides scope | — |
| **AG** (Audit Agent) | Read-only investigation, architecture review, implementation-plan drafting | Never edits code or docs outside audit reports |
| **CC / ZCode** (Implementation Agent) | Coding, testing, verification, commit preparation | Only approved files; forbidden zones §7; no commit/push/deploy without OWNER command |
| **ZCode QA mode** | Production verification, evidence collection | No production data mutation except the approved QA test — always restored and re-verified; admin sessions logged out after testing |

## 3. Mandatory Onboarding (every session, before any work)

Read, in order:

1. `docs/ai/CURRENT_WORK.md` — what is happening now
2. `docs/ai/TASK_BOARD.md` — what exists and what comes next
3. `docs/ai/PROTOCOL.md` — this file
4. `docs/AI_HANDOVER.md` — architecture, forbidden zones, key decisions

Then report:

```
I have loaded:
- Current task: <task>
- Previous checkpoint: <status>
- Allowed scope: <scope>
- Forbidden areas: <list>

Ready to continue.
```

If `CURRENT_WORK.md` and reality disagree, trust the repository (git log,
`docs/ai/CHANGELOG_AI.md`) and reconcile the docs before starting.

## 4. Mandatory Workflow (every BTR task)

```
QUEUE → AUDIT (read-only) → PLAN (files + risks + migration impact)
  → OWNER APPROVAL ─────────────────────────────┐ [GATE 1]
  → IMPLEMENT → VERIFY (tsc + lint + build;      |
    bundle compare when chrome-touching;         |
    git diff --stat / --name-only review)        |
  → DIFF REVIEW → OWNER APPROVAL                 | [GATE 2 — "commit only"]
  → COMMIT → (OWNER deploy command) → PUSH       |
  → DEPLOY → PRODUCTION QA → CLOSE TASK          |
  → UPDATE BOARD ←───────────────────────────────┘
```

Rules:

- **Audit is always read-only.** No agent edits code before GATE 1.
- **Verification before review:** `npx tsc --noEmit`, `npm run lint`,
  `npm run build` must all pass. When touching storefront chrome, compare
  bundle sizes against a stashed baseline build.
- **Stop at every gate.** Never commit without the OWNER's explicit
  command; never push without a separate deploy command (push auto-deploys
  via Hostinger).
- **Amend only before push.** After a commit is pushed, corrections are
  follow-up commits.

## 5. Production QA Standard

Every task that deploys gets a per-task checklist covering, in order:

1. **Fallback/no-change check** — with no new data configured, production
   must look byte-identical to before.
2. **Mutation test** — make the approved test change via the admin UI.
3. **Persistence check** — full reload; data must survive (DB, not
   localStorage).
4. **Failure-safety check** — break the value (invalid URL etc.) and prove
   graceful fallback.
5. **Mobile check** — 390px viewport: no horizontal overflow, actions
   usable.
6. **Restore + verify** — restore original values, re-verify, log out of
   any admin session.

Evidence: curl HTML greps + browser DOM snapshots/screenshots. Production
data touched during QA must end in its original state.

### Deploy detection

`/api/version` hardcodes its strings and is unreliable until BTR-012
lands. Standard detection: compare `_next/static/chunks/<hash>` references
in the homepage HTML before/after push (they change every build). Beware
grep aliases parsing patterns that start with `/`.

## 6. Commit Rules

- **Maximum two commits per task:**
  1. `BTR-XXX [AGENT] <what it does>` — implementation + its docs
  2. `BTR-XXX [AGENT] <close-out>` — verification status on the board
- Message format: `BTR-XXX [AGENT] Summary` (AGENT = ZCODE, CC, …).
- Doc-status edits ride in those two commits — no intermediate doc-only
  commits (the BTR-009 `ae8c46f` sync commit is the anti-example).

## 7. Safety Rules (forbidden zones)

Never modify without explicit OWNER approval:

- Payment / wallet / ledger / order / courier code
- Authentication & RBAC
- Prisma schema (no migration unless absolutely required; prefer
  `SystemSetting` JSON storage — lazy-upserted keys, zero migration)
- Homepage CMS data structures
- StorefrontFrame hydration logic (server-fetch → props → client frame)

Always:

- Preserve all product, order, reseller, wallet, payment, and media data.
- Keep the QA browser logged out of admin when idle.
- New settings keys follow the `cmsSettings.ts` pattern (safe getter with
  defaults, trim + upsert setter, role-guarded audited action,
  `revalidatePath`).

## 8. Token-Exhaustion / Handover Checkpoints

**Before stopping for any reason, the active agent MUST update
`docs/ai/CURRENT_WORK.md`** (whole-file rewrite — see §9) with the
checkpoint format:

```
Task:            BTR-011
Status:          Implementation 60%
Last checkpoint: <timestamp>
Owner:           ZCode
Completed:       - Added schema helper
                 - Created admin form
Remaining:       - Connect frontend
                 - Run build
Files modified:  - file1.ts
                 - file2.ts
Next agent:      Continue from frontend wiring.
```

The next agent resumes from this checkpoint without chat history.

## 9. Document Responsibility Matrix

| Document | Answers | Update rule |
|---|---|---|
| `docs/ai/CURRENT_WORK.md` | "What is happening now?" | **Whole-file rewrite at every transition.** One active task. No history, no architecture. |
| `docs/ai/TASK_BOARD.md` | "What exists and what comes next?" | Status column + notes only. Allowed statuses: `Queued, Audit, Approved, In Progress, Committed, Deployed, Verified, Blocked`. |
| `docs/ai/CHANGELOG_AI.md` | "What happened historically?" | Append exactly one entry per commit. Already working — do not restructure. |
| `docs/AI_HANDOVER.md` | "How is the project built?" | Architecture, security rules, project map, forbidden zones, key decisions only. **No task status.** Updated only when architecture/rules change. |
| `docs/ai/PROTOCOL.md` | "How do agents work?" | This file. OWNER-approved changes only. |
| `docs/ai/reports/` | "Where are audits/plans?" | All audit, plan, and QA reports live here (never repo root). |

## 10. Reference Implementations

The BTR-008/009/010 entries in `docs/ai/CHANGELOG_AI.md` are the canonical
worked examples of this protocol (including the GATE-2 casing fix on
BTR-009 and the bundle-impact verification on BTR-010).
