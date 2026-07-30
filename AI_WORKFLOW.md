# AI Development Workflow

> Defines how AI tools collaborate on the Bitoron.bd project. Last updated: 2026-07-31.

---

## AI Tools and Roles

Three AI tools collaborate in a structured pipeline. Each has a defined role
and must not cross into another's responsibilities without explicit approval.

### AG (Antigravity)

**Role:** Architecture and Audit

**Responsibilities:**
- Find issues (security, performance, architecture)
- Analyze architecture and data flow
- Security review (auth, RBAC, session management, secrets)
- Performance review (N+1 queries, bundle size, caching)
- Create detailed implementation plans
- Review completed work and verify fixes

**AG should NOT:**
- Make large uncontrolled changes
- Refactor code without explicit approval
- Modify the database schema without review
- Commit or push code directly

---

### ZCode

**Role:** Implementation Engineer

**Responsibilities:**
- Implement approved fixes and features
- Modify application code (components, services, repositories, actions)
- Run tests and verification checks (`tsc`, `lint`, `build`)
- Verify builds pass before reporting completion
- Commit changes with descriptive messages
- Push to the working branch when instructed

**ZCode should NOT:**
- Redesign architecture without approval
- Make changes outside the approved plan scope
- Skip verification steps
- Commit broken or untested code

---

### ChatGPT

**Role:** Technical Advisor

**Responsibilities:**
- Review AG findings and audit reports
- Prioritize tasks based on risk and business impact
- Generate implementation prompts for ZCode
- Make architecture decisions and trade-off recommendations
- Validate that fixes address root causes, not symptoms

**ChatGPT should NOT:**
- Write or modify code directly
- Override decisions made by the human lead without discussion
- Approve security-sensitive changes without verification

---

## Workflow Pipeline

```
┌──────────────────┐
│   AG Audit       │  Find issues, analyze architecture,
│                  │  security/performance review
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  ChatGPT Review  │  Validate findings, prioritize tasks,
│                  │  generate implementation plan
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  Approved Plan   │  Human lead approves scope and approach
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ ZCode Implements │  Write code, fix bugs, add features
│                  │  per the approved plan
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│   Testing        │  tsc --noEmit, lint, build,
│                  │  browser verification
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  AG Verification  │  Confirm fixes address root causes,
│                   │  no regressions introduced
└──────────────────┘
```

---

## Development Rules

### Change Management
- **Small controlled changes** — one issue or feature per commit when possible.
- **No unrelated refactoring** — if you see a code smell outside scope, document it as a known issue, don't fix it mid-sprint.
- **Always commit working milestones** — never leave the branch in a broken state.
- **Database changes require review** — any `prisma/schema.prisma` modification or migration must be reviewed by AG before applying.
- **Security changes require verification** — after any auth/security fix, test the attack vector that was exploited (e.g., edit localStorage, forge cookies).

### Verification Protocol
After every code change, before reporting completion:

```bash
npx tsc --noEmit    # TypeScript must pass
npm run lint        # ESLint must pass
npm run build       # Production build must succeed
```

Then verify the specific fix in the browser.

### Branch and Commit Discipline
- **Working branch:** `integration/unified-main`
- **Commit format:** `type: concise description` (e.g., `fix: login redirect after auth`, `feat: admin order detail modal`)
- **Never force-push** to `main` or `integration/unified-main`.
- **Commit only when instructed** by the human lead.

### What Each Tool Can Run

| Command | AG | ZCode | ChatGPT |
|---|---|---|---|
| Read files | ✅ | ✅ | ✅ (via prompts) |
| Edit files | ❌ | ✅ | ❌ |
| `tsc --noEmit` | ✅ | ✅ | ❌ |
| `npm run lint` | ✅ | ✅ | ❌ |
| `npm run build` | ✅ | ✅ | ❌ |
| `prisma migrate/seed` | ❌ | ✅ (with approval) | ❌ |
| `git add/commit/push` | ❌ | ✅ (when instructed) | ❌ |
| Start/stop dev server | ❌ | ❌ (user manages) | ❌ |
| Delete `.next` | ❌ | ❌ (user manages) | ❌ |

---

## Project Context

For current project status, architecture details, known issues, and the development roadmap, see **[PROJECT_STATUS.md](./PROJECT_STATUS.md)**.

For project coding standards, architecture rules, and component conventions, see **[CLAUDE.md](./CLAUDE.md)** and **[ZCODE.md](./ZCODE.md)**.
