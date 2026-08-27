# Bitoron.bd Project Status

> Living document — update after every sprint. Last updated: 2026-07-31.

---

## Overview

- **Purpose:** Zero-investment reseller marketplace platform for Bangladesh.
- **Inspiration:** [badhonsworld.com](https://badhonsworld.com) — used as UX/layout reference only; no code or assets copied.
- **Current goal:** Production-ready reseller ecommerce platform where customers browse a shared catalog, resellers share products at a markup, and Bitoron handles sourcing, packing, and delivery.

---

## Technology Stack

### Frontend
- **Next.js 15** — App Router, Turbopack, `output: "standalone"`
- **React 19**
- **TypeScript** (strict mode)
- **Tailwind CSS 4** — design tokens via `@theme inline` in `globals.css`
- **lucide-react** — sole icon library

### Backend
- **Next.js Server Actions** — write operations (`src/lib/actions/`)
- **Prisma ORM** (`@prisma/client` v6.19.3) — 37 models, 19 enums
- **PostgreSQL** — hosted on **Supabase** (`aws-1-ap-northeast-2.pooler.supabase.com`)
- **Service layer** — pure business logic (`src/lib/services/`, `src/lib/finance/`)

### Authentication
- **Better Auth** (`better-auth` v1.2.0) — Prisma adapter, email/password, cookie-cache sessions
- **Role-based access control** — schema exists (`Role`, `Permission`, `UserRole`, `RolePermission`); runtime activation in progress

### State Management
- React Context + `useReducer` — `AuthProvider`, `CartProvider`, `OrderStoreProvider`, `WishlistProvider`
- Admin store — `AdminStoreProvider` with localStorage persistence

---

## Current Completed Milestones

| Milestone | Status | Notes |
|---|---|---|
| Git workflow stabilized | ✅ | `integration/unified-main` branch established, merge conflicts resolved |
| Supabase connected | ✅ | PostgreSQL pooler (6543) + direct (5432); `.env` configured |
| Prisma schema deployed | ✅ | 37 models applied via `prisma db push`; `prisma generate` working |
| Database seeded | ✅ | Admin, reseller, customer accounts + products, orders, wallet, coupons |
| Better Auth integrated | ✅ | Prisma adapter, session cookies, route handler at `/api/auth/[...all]` |
| Product system working | ✅ | Homepage rails, product listing, product detail, JSON-LD, reseller kit |
| Order flow tested | ✅ | Guest checkout → order creation → admin orders list → order detail modal |
| Wishlist functional | ✅ | localStorage-persisted, shared across cards/PDP/header/page |
| Admin foundation created | ✅ | Products, Categories, Brands, Orders, Resellers — full CRUD via admin store |
| Finance domain modeled | ✅ | `WalletService` (hold/release/settlement/withdrawal) with ledger entries |
| Sprint 1 stabilization | ✅ | Login redirect, loading/error boundaries, category 404 fix, seed expansion |

---

## Current Architecture

```
Browser (Client)
  │
  ▼
Next.js App Router (Server Components + Client Components)
  │
  ├── Server Actions (src/lib/actions/)     ← write operations
  │     │
  │     ▼
  │   Services (src/lib/services/)           ← business logic
  │   (WalletService, OrderService, AuthService, etc.)
  │     │
  │     ▼
  │   Repositories (src/lib/repositories/)   ← Prisma-backed data access
  │     │
  │     ▼
  │   Prisma Client (@prisma/client v6.19.3)
  │     │
  │     ▼
  │   Supabase PostgreSQL
  │
  ├── Client Providers (React Context)       ← client-side state
  │   (AuthProvider, CartProvider, OrderStoreProvider, WishlistProvider)
  │
  └── Static Data (src/data/)                ← mock/demo catalog (will migrate to DB)
```

**Key architectural patterns:**
- **Repository pattern** — interfaces in `src/lib/repositories/`, Prisma implementations in `src/lib/repositories/prisma/`
- **Provider pattern** — each domain owns a context + localStorage adapter (swappable for API)
- **Pure services** — business logic is framework-agnostic and testable
- **Single source of truth** — components never touch storage directly; repositories own persistence

---

## Current Development Phase

### Phase: Authentication Security Hardening
**Status:** Plan approved, implementation pending.

A thorough security audit identified **5 critical + 5 high** vulnerabilities in the auth system. The detailed 7-work-item implementation plan covers:

| Work Item | Description | Effort | Status |
|---|---|---|---|
| WI 1 | Better Auth: add `secret`, roles plugin, rate limiting | 1.5d | Pending |
| WI 2 | Server-side admin gate in `admin/layout.tsx` | 0.5d | Pending |
| WI 3 | Fix `mapUser` to read real roles from DB | 1d | Pending |
| WI 4 | Remove mock auth fallback path | 1.5d | Pending |
| WI 5 | Harden middleware (real session validation) | 1d | Pending |
| WI 6 | Remove email-heuristic role derivation | 0.5d | Pending |
| WI 7 | Wire password reset + email verification | 1d | Pending |

**Total estimated effort:** 8–10 dev-days

---

## Known Issues

| # | Issue | Severity | Status |
|---|---|---|---|
| 1 | Mock authentication fallback accepts any password | 🔴 Critical | Fix planned (WI 4) |
| 2 | Middleware is cookie-presence, not real auth | 🔴 Critical | Fix planned (WI 5) |
| 3 | Admin authorization is client-side only (localStorage) | 🔴 Critical | Fix planned (WI 2) |
| 4 | Better Auth has no `secret` or roles plugin configured | 🔴 Critical | Fix planned (WI 1) |
| 5 | Session tokens are raw user IDs (forgeable) | 🔴 Critical | Fix planned (WI 4) |
| 6 | `mapUser` hardcodes `role: "CUSTOMER"` — admins can't auth via DB | 🟠 High | Fix planned (WI 3) |
| 7 | RBAC tables exist but are never populated or queried | 🟠 High | Fix planned (WI 3) |
| 8 | No rate limiting on login | 🟠 High | Fix planned (WI 1) |
| 9 | Password reset / email verification are no-ops | 🟠 High | Fix planned (WI 7) |
| 10 | Admin store vs repository data split-brain | 🟡 Medium | Future sprint |
| 11 | Category SVG route conflict (`/categories/*.svg` intercepted by `[slug]`) | 🟡 Medium | Future sprint |
| 12 | `WalletService` not transactional (balance + ledger are separate calls) | 🟡 Medium | Future sprint |
| 13 | No tests configured in CI (test files exist but no runner) | 🟡 Medium | Future sprint |
| 14 | No sitemap.ts / robots.ts | 🟡 Medium | Future sprint |
| 15 | Homepage metadata missing | 🟢 Low | Future sprint |

---

## Development Roadmap

### Phase 1 — Security Hardening (Current)
- Better Auth roles plugin + secret + rate limiting
- Server-side admin/reseller route gates
- Remove mock auth + email heuristics
- Session validation in middleware
- Password reset + email verification

### Phase 2 — Business Core Stabilization
- Order persistence via Prisma (replace in-memory `OrderService`)
- Wallet transaction safety (`$transaction` for balance + ledger writes)
- Admin data unification (collapse store vs repositories)
- Server Actions for all admin CRUD
- Coupon engine completion
- Real image pipeline (replace SVGs; CDN + `next/image`)

### Phase 3 — Reseller Platform
- Reseller dashboard (`/reseller/dashboard`) — earnings, withdrawals, sharing
- Commission accrual on delivered orders
- Product sharing with referral codes
- Customer dashboard (`/account`) — order history, addresses, profile
- Deposit request flow
- Withdrawal processing

### Phase 4 — AI and Growth Features
- AI-powered product descriptions
- Smart pricing suggestions
- Automated marketing captions
- Search ranking optimization
- Analytics dashboard
- Email/SMS notifications
- Flash sale engine
- Loyalty program

---

## Quick Reference

| Item | Value |
|---|---|
| **Branch** | `integration/unified-main` |
| **Latest commit** | Sprint 1 stabilization (`a3f6526`) |
| **Prisma version** | 6.19.3 |
| **Database** | Supabase PostgreSQL (ap-northeast-2) |
| **Admin login** | `admin@bitoron.bd` / *(set via password manager — not committed)* |
| **Reseller login** | `reseller@bitoron.bd` / *(set via password manager — not committed)* |
| **Customer login** | `customer@bitoron.bd` / *(set via password manager — not committed)* |
| **Verify** | `npx tsc --noEmit` → `npm run lint` → `npm run build` |
