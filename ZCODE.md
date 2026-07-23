# ZCode — Project Instructions for Bitoron.bd

Permanent instructions for the **ZCode** AI coding assistant working in this
repository. `CLAUDE.md` is the canonical, shared guide and remains in force;
this file adds ZCode-specific operating rules and a quick-reference summary.
When the two disagree, `CLAUDE.md` wins.

---

## 1. Project overview

**Bitoron.bd** is a zero-investment reseller marketplace for Bangladesh.
Customers browse a shared product catalog; resellers share products at a
markup and earn profit/commission while Bitoron handles sourcing, packing,
and delivery. The storefront is the public face; an Admin CMS manages the
catalog. See `docs/roadmap.md` for the phased plan and `docs/architecture.md`
for how the code implements it.

## 2. Tech stack

- **Next.js 15** — App Router, Turbopack (dev + build)
- **React 19**
- **TypeScript** — strict mode, no `any`
- **Tailwind CSS 4** — design tokens via `@theme inline` in `globals.css`
- **lucide-react** — the only icon set (do not add another)
- **ESLint 9** (`eslint-config-next`)
- **npm** (no yarn/pnpm/bun)
- *Future, not yet present:* Prisma + PostgreSQL, auth, payment, courier

## 3. Architecture principles

- **Server Components by default.** Mark `"use client"` only on the smallest
  interactive leaf that needs browser APIs or state — never on a whole page
  or section wrapper.
- **Static/mock data today, real data later.** `src/data/*` is the stand-in
  for the future API. Components import typed arrays directly; there is no
  fetch/cache/revalidation layer yet. Design new data access so it can be
  swapped for Prisma reads or route handlers without touching components.
- **Pure helpers over duplicated logic.** Business logic lives in
  `src/lib/` (e.g. `formatTaka`, cart operations, product-detail math) and is
  imported, never copy-pasted.
- **One responsibility per file.** Keep components focused; compose sections
  from `ui/` primitives and route-specific sub-components.
- **Types centralized.** Shared domain types live in `src/lib/types.ts` and
  `src/lib/productDetail.ts`; do not declare shared types inline in components.

## 4. Folder structure (storefront focus)

```
src/
  app/            App Router routes, root layout, globals.css
    products/[slug]/   Product detail (SSG)
    admin/              Admin CMS  ← DO NOT MODIFY
  components/
    ui/            Generic primitives (Button, Container, RatingStars, ...)
    layout/        Site chrome on every route (header, nav, search)
    home/          Homepage-only sections
    product-details/  Product detail sections
    products/      Product listing sections
    cart|checkout|auth/  Other route sections
    admin/         Admin CMS  ← DO NOT MODIFY
  data/            Static/mock data (the future API seam)
    catalog/       Catalog seeds  ← DO NOT MODIFY
  lib/             Helpers + types (format, cart, productDetail, types)
    admin/         Admin CMS  ← DO NOT MODIFY
public/            Static assets (generated SVG product art)
prisma/            ← DO NOT MODIFY
docs/              Project documentation (keep in sync)
```

## 5. Coding standards

- **TypeScript strict** — no `any`, no `@ts-ignore`. Extend shared types
  instead of inline declarations.
- **Follow existing patterns** — match the naming, comment density, and
  idioms of the file you are editing. PascalCase components, camelCase
  modules, lowercase route folders.
- **Design tokens only** — use `primary-*`, `accent-500`, `success-*`,
  `ink-*`, `gray-*` from `globals.css`. Do not introduce parallel colors,
  spacing, or ad-hoc button/card styles.
- **Semantic HTML** — `<main>`, `<nav>`, headings, lists; the root layout
  already provides `<main id="main-content">` and a skip-to-content link.

## 6. Design tokens & UI components

Tokens are defined as CSS variables + `@theme inline` in
`src/app/globals.css`:

- `--color-primary-{50..700}` (orange brand), `--color-accent-500`
- `--color-success-{500,600}`, `--color-ink-{400,600,800,900}`
- `--font-sans` / `--font-mono` (Geist, via `next/font`)

Reuse the existing `components/ui/` primitives before creating anything new:
`Button` (pill, variants primary/secondary/outline/outline-white/dark),
`Container` (max-w-7xl), `Breadcrumb`, `RatingStars`, `QuantitySelector`,
`SectionHeading`, `ProductImage` (next/image wrapper), `TextField`,
`EmptyState`, `Skeleton`, `IconCircle`, `PlaceholderArt`.

## 7. Component rules

- **Reuse before create.** If a `ui/` primitive or existing section already
  does the job, use it. Do not hand-roll a second button, card, or rating
  style.
- **New components** go in `components/ui/` only if reused across more than
  one section; otherwise in the matching `components/<route>/` folder.
- **Adding a `ui/` primitive** is allowed when a genuinely new, reusable
  visual pattern is needed — not a variant of something that exists.
- **Keep public APIs stable** when updating a component. Add optional props
  rather than changing existing ones; existing call sites must keep working
  without edits.

## 8. "use client" rules

- Default to Server Components. A component becomes `"use client"` only when
  it uses `useState`/`useEffect`/refs/context, browser APIs, or event
  handlers.
- Push the client boundary to the **smallest leaf**. A page or section that
  composes interactive leaves stays a Server Component and passes data/props
  down.
- Never put `"use client"` on a layout or page file that only composes other
  components.

## 9. Never modify (unless explicitly instructed)

- `src/app/admin/**`
- `src/components/admin/**`
- `src/lib/admin/**`
- `prisma/**`
- `src/data/catalog/**` (catalog seeds)
- `package.json` (no new dependencies without explicit approval)
- Deployment configuration

If a task seems to require touching these, **stop and propose the minimal
alternative** before proceeding.

## 10. Dependencies

- **No unnecessary dependencies.** Check `package.json` before adding a
  library; do not duplicate an existing capability (e.g. a second icon set,
  a second styling approach, a date formatter when `Intl` suffices).
- Adding a dependency requires explicit user approval and a note in the
  changelog.

## 11. Accessibility (non-negotiable)

- Preserve the skip-to-content link and `<main id="main-content">`.
- Icon-only controls need `aria-label`; toggles need `aria-pressed`; toggle
  groups use `role="radiogroup"`/`role="tablist"` with arrow-key navigation.
- Preserve visible `focus-visible` outlines — never remove focus styling.
- Respect `prefers-reduced-motion` (enforced globally in `globals.css`) for
  any new animation/transition.
- Images use descriptive `alt`; decorative icons are `aria-hidden`.
- See `docs/ui-guidelines.md` for full detail.

## 12. Responsive design

- Mobile-first; test at mobile (<640px), tablet (640–1024px), desktop
  (>1024px).
- Use the existing `xs` (480px) breakpoint and Tailwind responsive prefixes.
- Touch targets ≥ 40px; avoid hover-only interactions on mobile (provide
  tap equivalents).

## 13. Performance

- Server Components by default; minimal client JS.
- `next/image` for all imagery (via `ProductImage`); set correct `sizes` and
  `priority` on above-the-fold images.
- `next/font` (Geist) — never manually load web fonts.
- Avoid unnecessary client-side state/effects for server-renderable data.

## 14. SEO

- Every route exports `Metadata` (title, description) following
  `app/layout.tsx`. Product/category pages use dynamic per-slug metadata.
- Set `metadataBase`, `openGraph`, `twitter`, and `alternates.canonical` for
  content pages; emit JSON-LD (`Product`/`Offer`/`AggregateRating`) where
  relevant (see the product detail page for the pattern).
- Use semantic HTML; keep a single `<h1>` per page.

## 15. Backward compatibility

- Public component APIs are stable contracts. Extend with optional props;
  do not rename or remove existing props without updating all call sites and
  noting the change.
- Data shapes that cross the server/client boundary or that other modules
  import are append-only: add fields, don't change existing ones.
- When refactoring, preserve behaviour exactly; if behaviour must change,
  call it out explicitly before doing it.

## 16. Refactoring rules

- Prefer small, behaviour-preserving refactors over big-bang rewrites.
- Refactor within a single responsibility — don't collapse unrelated logic.
- Keep pure helpers pure (no side effects, no I/O) so they stay testable and
  reusable.
- After any refactor, re-run the full verification (Section 18).

## 17. Git workflow

- Work in feature branches; keep commits small and descriptive.
- `main` is the deploy branch — every push to `main` triggers a Hostinger
  production build and deploy. Treat pushes to `main` as production releases.
- Never force-push to `main`.
- Commit/push only when the user asks. If on `main`, branch first.

## 18. Required verification (before finishing any task)

Run all three and ensure they pass:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Then confirm the affected routes still render (homepage `/`, `/products`, and
any page you touched). Report failures honestly with the actual output.

## 19. Documentation policy

- Keep `docs/` in sync with reality. When architecture, schema, or API plans
  change, update the matching doc in the same change.
- `docs/changelog.md` (Keep a Changelog + SemVer) must be updated for any
  user-facing change.
- Never commit secrets, credentials, or environment-specific values into
  `docs/` or any tracked file.

## 20. ZCode-specific operating rules

- **Verify, don't assume.** Read the actual file before editing; never guess
  at an API or token.
- **Stop on conflict.** If the task conflicts with these rules or existing
  architecture, stop, explain, and propose the minimal solution before
  changing structure.
- **Report faithfully.** State plainly what was done, what was verified, and
  what was skipped — no hedging, no claiming success without evidence.
- **Checkpoint when asked.** If work is phased, run verification at each
  checkpoint and report before continuing.
