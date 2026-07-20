# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/), and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Project documentation: `roadmap.md`, `architecture.md`, `database.md`,
  `api.md`, `ui-guidelines.md`, this changelog, and `CLAUDE.md`.

## [0.1.0] — Homepage

### Added
- Next.js 15 App Router scaffold (TypeScript strict mode, Tailwind CSS 4,
  ESLint 9, Turbopack).
- Site chrome: `AnnouncementBar`, `SiteHeader` (`Logo`, `SearchBar`,
  `HeaderActions`), `NavBar` with `CategorySidebar`.
- Homepage sections: `Hero`, `FeatureStrip`, `TopCategories`,
  `TrendingProducts` (with `ProductCard`, wishlist toggle), `StatsBanner`,
  `HowItWorks`, `Testimonials`, `CtaBanner`, `TrustBadges`.
- Shared UI primitives: `Button`, `Container`, `IconCircle`,
  `SectionHeading`, `PlaceholderArt`, `RatingStars`.
- Static content/data layer (`src/data/home.ts`, `src/data/navigation.ts`)
  and shared types (`src/lib/types.ts`), currency formatting for BDT
  (`src/lib/format.ts`).
- Design tokens (brand orange primary, accent, success, ink text scale) and
  a custom `xs: 480px` breakpoint in `globals.css`.
- Accessibility baseline: skip-to-content link, `aria-pressed`/`aria-label`
  on icon controls, visible focus rings, `prefers-reduced-motion` support.
- GitHub → Hostinger Web Apps deployment via direct repository integration.

[Unreleased]: https://github.com/neotanvir/bitoron/compare/main...HEAD
[0.1.0]: https://github.com/neotanvir/bitoron/commits/main
