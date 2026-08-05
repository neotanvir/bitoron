# Bitoron.bd - AI Development Guide

## Project Overview

Bitoron.bd is a zero-investment reselling ecommerce platform for Bangladesh.
Customers browse a shared product catalog; resellers share products with
their own audience at a markup and earn profit/commission while Bitoron
handles sourcing, packing, and delivery. See `docs/roadmap.md` for the full
phased plan and `docs/architecture.md` for how the codebase implements it.

Current state: homepage-only storefront UI on static data — no auth,
database, cart, or checkout yet.

## Technology Stack

- Next.js 15 (App Router, Turbopack)
- TypeScript (strict mode)
- React 19
- Tailwind CSS 4
- lucide-react (icons)
- ESLint 9 (`eslint-config-next`)
- npm

Future (not yet added — see `docs/database.md` / `docs/api.md`): Prisma + PostgreSQL, auth, payment gateway, courier integration.

## Coding Standards

- Follow Next.js App Router conventions; Server Components by default,
  `"use client"` only on components that need interactivity or browser APIs.
- Strict TypeScript — no `any`; extend `src/lib/types.ts` for shared domain
  types instead of declaring them inline in components.
- Reuse existing models/components and `src/lib/` helpers; avoid duplicate
  logic (e.g. currency formatting always goes through `formatTaka`).
- Keep components focused — one responsibility per file.
- Use the design tokens and `ui/` primitives documented in
  `docs/ui-guidelines.md`; don't introduce parallel colors, spacing, or
  button/card styles.

## Component Rules

- `components/ui/` — generic, page-agnostic primitives. Anything reused
  across more than one section belongs here.
- `components/layout/` — site chrome rendered on every route (header, nav,
  search, etc).
- `components/<route>/` (e.g. `home/`) — sections specific to one route.
  New routes get their own folder here, not a grab-bag shared folder.
- Don't reintroduce a visual pattern that already exists as a `ui/`
  component (e.g. don't hand-roll another button style).

## Git Workflow

- Work in feature branches; keep commits small and descriptive.
- Never force-push to `main`.
- `main` is the deploy branch — treat every push to it as a production
  deploy (see Deployment Workflow below).

## Deployment Workflow

- Source of truth: GitHub repo `neotanvir/bitoron`, `main` branch.
- Production target: Hostinger Web Apps, connected via GitHub integration —
  pushing to `main` triggers a Hostinger build (`npm install && npm run
  build`) and deploy. No manual upload step exists.
- Never edit the server/build filesystem directly and expect it to persist
  or reflect in production — all changes go through GitHub.
- Do not modify deployment configuration without explicit approval.
- Standing authorization: once a change passes `npm run lint`,
  `npx tsc --noEmit`, and `npm run build`, push it to `main` and let it
  deploy without asking for confirmation first — the user has pre-approved
  this for every session (confirmed 2026-08-05). This does not cover
  destructive git operations (force-push, hard reset, branch deletion),
  which still require explicit approval each time.

## Performance Rules

- Keep Server Components as the default; push `"use client"` boundaries
  down to the smallest interactive leaf.
- Use `next/font` (already set up for Geist) rather than manually loading
  web fonts.
- Avoid unnecessary client-side state/effects for data that can be rendered
  server-side.
- Avoid unnecessary dependencies — check `package.json` before adding a
  library that overlaps with something already present (e.g. don't add a
  second icon set alongside lucide-react).

## SEO Rules

- Every route should export appropriate `Metadata` (title, description) via
  the App Router `metadata` export, following the pattern in
  `app/layout.tsx`.
- Use semantic HTML (headings, `<nav>`, `<main>`) — the root layout already
  wraps content in `<main id="main-content">`.
- Product/category pages (Phase 1) should use dynamic metadata per slug once
  they exist.

## Accessibility Rules

- Maintain the skip-to-content link in the root layout.
- Icon-only controls require `aria-label`; toggles require `aria-pressed`.
- Preserve visible `focus-visible` outlines — never remove focus styling
  without a replacement.
- Respect `prefers-reduced-motion` (already enforced globally in
  `globals.css`) for any new animation.
- See `docs/ui-guidelines.md` for full detail.

## Folder Structure

See `docs/architecture.md` for the authoritative, up-to-date breakdown of
`src/app/`, `src/components/`, `src/data/`, `src/lib/`.

## Naming Conventions

- Components: PascalCase file and export name (`ProductCard.tsx`).
- Non-component modules: camelCase (`format.ts`, `types.ts`).
- Route folders under `src/app/`: lowercase, matching the URL segment.
- Shared types: PascalCase interfaces in `src/lib/types.ts`.

## Documentation Rules

- Keep `docs/` in sync with reality: when architecture, schema plans, or API
  plans change, update the corresponding doc in the same PR.
- `docs/changelog.md` must be updated (Keep a Changelog + SemVer format) for
  any user-facing change.
- Do not include secrets, credentials, or environment-specific values in any
  file under `docs/` or this file.

## Testing Rules

- No test setup exists yet. When introduced, prefer colocated tests next to
  the component/module under test, and cover new API routes/Server Actions
  with at least one happy-path and one auth-failure case.
- Until a test framework is chosen, verify changes with `npm run lint`,
  `npx tsc --noEmit`, and `npm run build` before committing.

## Before Finishing Any Task

- Check for TypeScript/lint errors (`npm run lint`, `npx tsc --noEmit`).
- Ensure `npm run build` succeeds.
- Ensure the homepage still renders correctly.
- Explain what changed.
