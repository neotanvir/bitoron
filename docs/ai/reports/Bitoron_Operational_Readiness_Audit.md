# Bitoron.bd — Operational Readiness Audit

**Scope:** Full-repository audit for production readiness with real customers, real resellers, admin staff, and future managers.
**Method:** Direct source-code review (schema, server actions, middleware, services) plus three parallel deep-dive passes (mock/demo data, admin dashboard sections, customer UX). Read-only — no code was modified, no migrations created, nothing committed.
**Not covered:** Load/performance testing, penetration testing, legal/compliance review (e.g. Bangladesh e-commerce regulations, data protection). These need separate specialist review before launch.

---

## Executive Summary

Bitoron.bd's **core commerce engine is genuinely solid**: checkout pricing is server-resolved and tamper-proof, the wallet system is ledger-based (append-only `WalletTransaction`, never a trusted stored balance), reseller status/ownership checks are enforced server-side, and the admin CRUD surfaces for Products/Orders/Resellers/Wallets/Withdrawals/Coupons/Reports are real, Prisma-backed, and working.

However, three things stand between this and "ready for 100 real resellers":

1. **Resellers currently cannot get paid.** This is the single most important finding in this audit. `Order.resellerProfit` is computed and displayed everywhere (dashboards, reports) but **no code path anywhere in the repository ever converts it into a real wallet credit.** The settlement function that theoretically would do this (`OrderService.settleOrder`) is not called from any live admin action — only from tests and dead legacy code — and even if it were wired up, it only resolves the security *deposit*, never the *profit*. A reseller could sell 1,000 orders, see "Total Profit: ৳500,000" on every screen, and be unable to withdraw a single taka of it. This must be fixed before onboarding any real reseller.
2. **Nobody can be promoted to admin/manager through the app.** There is no UI or server action to create an admin, assign a role, or promote a user — the only way an admin account exists today is a manually-run seed script. This blocks the "admin staff / future managers" part of the goal entirely, and means the founder cannot delegate access without direct database surgery.
3. **Two admin sections silently disconnect from real data**, and one core feature (order-placed/delivered notifications) currently fires twice per order due to a duplicate notification wiring bug found during this audit.

None of this requires an architecture rewrite — the ledger/pricing/RBAC foundations are the right ones. The gaps are specific, identifiable, and mostly additive fixes.

## Current Readiness Score

| Area | Score (0–5) | Note |
|---|---|---|
| Checkout & pricing integrity | 5/5 | Server-resolved, idempotent, correctly hardened earlier this project |
| Authentication (login/register/reset/verify) | 4/5 | Real, working, real SMTP now connected — missing only role-mutation UI |
| RBAC / authorization | 3/5 | Enforcement pattern is correct where it exists; SUPER_ADMIN/ADMIN/MANAGER have no real distinction and no self-service creation |
| Reseller order/pricing/attribution | 4/5 | Solid; excellent status gating; profit *display* accurate |
| **Reseller payout (wallet crediting)** | **1/5** | **Profit is never actually deposited — see Part 8** |
| Admin dashboard coverage | 3.5/5 | 12 of 15 sections fully real; Homepage/Reviews/Media-library mock; Settings half-mock |
| Content authenticity (reviews/testimonials/stats) | 1.5/5 | Fabricated named testimonials and revenue numbers currently live on the homepage |
| Customer experience/trust | 2.5/5 | "Demo checkout" notice shown to real customers; no order history; no returns policy |
| Email infrastructure | 3/5 | Real SMTP verified working (Phase 1); zero order/reseller lifecycle emails exist yet |
| **Overall for "100 real resellers" launch** | **2.5/5** | Foundation is right; the payout gap alone is disqualifying until fixed |

---

## PART 1 — Authentication & RBAC Security

### 1. Role storage
Real, relational RBAC schema: `User` → `UserRole` (join) → `Role` → `RolePermission` → `Permission`. `Role.name` is a free-text unique string (not a Prisma enum), so it already supports `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `RESELLER`, `CUSTOMER` without a schema change. `prisma/seed.ts` seeds `SUPER_ADMIN`, `ADMIN`, `RESELLER`, `CUSTOMER` roles — **`MANAGER` is referenced throughout the admin-side code (`src/lib/admin/rbac.ts`, `access.ts`, `AdminLayout`'s `requireRole`) but is never seeded and has no assignment path**, so no user can currently hold it even though the code is ready for it.

A separate, unused `UserRoleType` Prisma enum (`CUSTOMER | RESELLER | ADMIN | STAFF`) exists in the schema, attached to no column — a stale leftover, harmless (TypeScript's `AllowedRoleInput` type falls back to `| string`) but worth deleting for clarity.

### 2. Permission system
`Permission`/`RolePermission` tables exist and `requirePermission()` (`src/lib/auth/serverAuth.ts`) is fully implemented — it correctly joins `UserRole → Role → RolePermission → Permission` and would work. **But nothing seeds any `Permission` or `RolePermission` row, and `requirePermission()` is never called anywhere in the app.** Every authorization check in the codebase uses the coarser `requireRole()` instead. This is a built-but-inert capability — real infrastructure, zero current usage.

Separately, `src/lib/auth/permissions.ts` (a hand-rolled `isAdmin`/`canManageProducts`/... boolean-check module) is **dead code, imported nowhere**, and is stale — its `UserRole` type doesn't even include `SUPER_ADMIN` or `MANAGER`. Safe to delete.

### 3. Middleware protection
`src/middleware.ts` protects `/admin`, `/reseller`, `/profile`, `/api/admin` — but **only checks "is there a session cookie at all,"** not role. A logged-in CUSTOMER passes the middleware for `/admin` without being blocked at the edge.

### 4. Server action protection
The real enforcement is server-side, per-action, via `requireRole([...])` — verified as the consistent pattern across `financeActions.ts`, `resellerAdminActions.ts`, `userActions.ts`, `settingsActions.ts`, `catalogActions.ts`, `orderActions.ts`, `reportActions.ts`. This is the correct architecture: middleware is a UX-speed optimization (fast redirect before the page even renders), not the security boundary.

### 5. Admin route protection
`src/app/admin/layout.tsx` calls `requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"])` server-side and `redirect()`s on failure — this runs before any admin page content renders, so the client-side `AdminGuard` component (which the file itself comments is "UX only... a real deployment would also enforce this server-side") is a secondary polish layer, not the real gate. **This part is correctly designed.**

### Direct answers to the audit's questions

**Can an ADMIN create another admin, promote himself, or modify roles?**
**No — and this is not a security hole, it's a missing feature.** There is no server action anywhere in the live codebase that creates a `UserRole` row for `ADMIN`/`SUPER_ADMIN`/`MANAGER`, or lets any authenticated user (including an existing admin) grant a role to themselves or anyone else. `userActions.ts` (the real, live admin/customers action file) only supports: list users, edit name/email/phone, suspend/reactivate. The only way an admin account is ever created is `prisma/seed.ts`, run manually against the database. **Practical effect: today, exactly the accounts seeded once by a developer can administer the site — nothing else, and there's no self-service way to add a second admin or a manager.**

**Can an ADMIN access sensitive settings?**
**Yes, and so can ADMIN and SUPER_ADMIN identically** — every settings/finance/reseller action gates on `requireRole(["ADMIN", "SUPER_ADMIN"])` with no distinction between the two. There is currently no privilege that SUPER_ADMIN has and ADMIN doesn't. (MANAGER is included in the *route* gate but excluded from most *action* gates — a MANAGER can currently view `/admin/settings` in the page shell but every save action would 403.)

**Can a RESELLER bypass approval, access other reseller data, manipulate prices, or manipulate orders?**
**No, on all four**, verified directly:
- Approval bypass: `Reseller.status !== "ACTIVE"` is checked server-side in `createResellerOrderAction`, `updateResellerProfileAction`, and `requestResellerWithdrawalAction` (fixed earlier this project) — a PENDING/SUSPENDED reseller cannot sell or withdraw regardless of UI state.
- Other reseller's data: dashboard/profile reads always scope by the authenticated session's own `userId` — no client-supplied reseller ID is ever trusted for a lookup.
- Price manipulation: checkout and reseller order creation both re-resolve price/cost/margin server-side from the DB; the client-submitted price is never trusted directly (this was hardened at the very start of this project's work).
- Order manipulation: reseller-submitted orders validate `sellingPrice >= minSellingPrice` server-side; a reseller cannot set an arbitrary price via a tampered request.

**Can a CUSTOMER access protected data?**
**No** — `getLatestCustomerOrderAction` only ever returns the *authenticated session's own* most recent order; no order-ID parameter is accepted from the client that could be used to fetch someone else's order (fixed earlier this project). However, see Part 6: there is **no order-history page at all** for customers, so this is currently more "nothing to access" than "properly gated" — worth building the real feature with the same ownership check already proven correct here.

### Recommended production RBAC architecture
1. **Ship role management before onboarding any staff beyond the seeded accounts.** A `SUPER_ADMIN`-only admin action: `createStaffAccountAction` (creates `User` + assigns one of `ADMIN`/`MANAGER`) and `changeUserRoleAction`. Gate role *elevation* specifically on `SUPER_ADMIN` (`requireRole(["SUPER_ADMIN"])`), not the current blanket `["ADMIN","SUPER_ADMIN"]` — this is the one place ADMIN and SUPER_ADMIN should actually differ.
2. **Prevent self-promotion structurally**: the role-change action should reject a target `userId` equal to the acting admin's own `id` for elevation (an admin can demote/suspend others, never grant themselves a higher role) — cheap, high-value guardrail.
3. **Decide MANAGER's actual scope now**, not later — e.g. "Manager can manage Orders/Resellers/Customers, cannot touch Settings/Withdrawals/Users." Once decided, this is exactly what the dormant `Permission`/`RolePermission` tables are for — a good moment to actually wire up `requirePermission()` instead of leaving it inert.
4. **Add audit-log coverage for every role change** (the `AuditLogService` pattern already used everywhere else — trivial to extend).
5. Delete the dead `src/lib/auth/permissions.ts` and the stale `UserRoleType` enum to remove landmines for future contributors.

---

## PART 2 — Super Admin Design

### What's needed vs. what exists

| Capability | Exists today? | Gap |
|---|---|---|
| Create admin | ❌ | No action, no UI |
| Disable admin | ⚠️ Partial | `setUserStatusAction` suspends any user incl. admins, but has no role-aware confirmation ("you're about to disable an admin") |
| Assign roles | ❌ | No action, no UI |
| Reset a user's password | ❌ | No admin-triggered reset exists — only the user's own self-service `/forgot-password` flow (Better Auth) |
| View activity | ⚠️ Partial | `AuditLog` model + `AuditLogService` are real and already populated by most admin actions, but there's no `/admin/audit-log` page to view them |
| Approve/suspend reseller | ✅ | Real, working (`resellerAdminActions.ts`) |
| Verify payment (deposit) | ⚠️ See Part 8 | `addWalletBalanceAction` exists for manual crediting; no formal "deposit request" review queue (the `DepositRequest` model + `DepositService` exist but are dead/unwired) |
| Modify reseller tier | ⚠️ Partial | `Reseller.tier` field exists in schema; verify the admin reseller edit form actually exposes it (not confirmed in this pass — check before assuming) |
| Settings | ✅ (mostly) | Delivery charges + reseller deposit default are real; "Store identity" card is mock-only (Part 4) |
| Email configuration | ✅ | SMTP test-email tool now live and verified (`/admin/settings`) |
| Audit logs | ⚠️ Partial | Data exists, no viewing UI |
| Reports | ✅ | Real, Prisma-backed |

### Database changes required
1. **None required for role storage** — `Role`/`UserRole`/`Permission`/`RolePermission` already model this correctly; just needs seeding + a real UI on top.
2. Seed a `MANAGER` `Role` row (trivial, additive — no migration needed, just a seed/admin-tool insert).
3. If per-permission granularity is wanted for MANAGER (recommended — see Part 1 #3), seed `Permission` rows for at least: `orders:manage`, `resellers:manage`, `customers:manage`, `settings:manage`, `withdrawals:approve`, `users:manage` and map them via `RolePermission`.
4. No changes needed to support "reset passwords" — Better Auth's existing `sendResetPassword` flow (Phase 1, now verified working with real SMTP) can be reused: an admin action can trigger the same flow on a target user's behalf rather than reinventing password handling.
5. Consider a `AuditLog.severity` or `category` column if the audit-log UI needs filtering by "security-sensitive" vs. routine actions — optional, not blocking.

### UI pages needed
1. `/admin/users/new` or a "Create Admin" modal off `/admin/customers` — restricted to SUPER_ADMIN.
2. Role column + "Change Role" action in the existing Users table (SUPER_ADMIN only).
3. `/admin/audit-log` — a simple filterable table over the existing `AuditLog` data (no new backend logic needed, just a read page + `getAuditLogAction`).
4. A "Reset password" button per user row that triggers the existing Better Auth reset flow server-side.
5. (Optional, P1) A `DepositRequest` review queue at `/admin/deposits` if a formal deposit-approval workflow is wanted instead of (or alongside) direct wallet crediting — see Part 8 for why this matters.

---

## PART 3 — Mock Data / Demo Data Audit

**Architectural headline:** the storefront (`/`, `/products`, `/products/[slug]`) is fully Prisma-backed via `StorefrontProductService`. `src/data/catalog/*` is a large, parallel, mostly-unused demo dataset that only feeds two things: the admin mock-repository layer (Reviews page, sidebar unread badge) and a content *fallback* (`productDetailContent.ts` supplies FAQs/variants/marketing captions when a real product lacks them — this one is live, not dead).

| Location | What it is | Class | Why |
|---|---|---|---|
| `src/data/catalog/*` (products, brands, categories) | Full demo product seed | A | Confirmed unreachable from the live storefront; only feeds admin mock repos |
| `src/data/productDetailContent.ts` | FAQ/variant/caption fallback content | C | Live fallback used by real products missing that data — should become admin-editable, not deleted |
| `public/products/*.svg` (410 files) | Placeholder product photography | A→B | Fine as a graceful-degradation fallback mechanism; **B for any real product currently relying on it** — must be replaced with real photos before launch |
| `src/data/catalog/reviews.ts`, `reviewers.ts` | Fabricated reviews/reviewers | A | Feeds only admin mock repos, not shown to real customers on PDP |
| `/admin/reviews` page | Review moderation UI | **B** | Runs entirely on mock data; Approve/Reject buttons are hardcoded `disabled: true` — **admin cannot moderate a single real customer review today** |
| `src/data/home.ts` `testimonials` (3 named "resellers" with invented earnings claims) | Fake testimonials | **B — legal/trust risk** | Rendered live on the homepage AND the reseller landing page, the latter literally labeled "Real Reseller Proof" / "Verified." Fabricated income claims attributed to named people is a real legal exposure in most jurisdictions, not just a cosmetic issue |
| `src/data/home.ts` `platformStats` ("10,000+ Active Resellers," "500,000+ Orders Delivered," etc.) | Fabricated platform stats | **B** | Rendered on every homepage load, not tied to any real count |
| `src/data/home.ts` trust badges / feature copy | Generic marketing copy | A | Not fake-specific-claims, fine as static content |
| Admin Homepage CMS (`/admin/homepage`, full section editor) | Real editor, built and functional | **C — but disconnected** | Saves only to `localStorage` via the mock store; **the live storefront never reads it.** This is the fix for the two B-items above — the CMS to make testimonials/stats admin-editable already exists, it's just not wired to what customers see |
| `admin/page.tsx` revenue chart (5 of 6 months hardcoded) | Fabricated dashboard trend | **B** | Admin-facing but presented as real historical data; could mislead business decisions |
| `src/lib/admin/analytics.ts` (`getRevenueSummary`, `getLowStockItems`) | Duplicate hardcoded analytics | A | Confirmed dead code, superseded by real inline queries — safe to delete |
| `prisma/seed.ts` demo accounts (admin/superadmin/reseller/customer with known passwords) | Seeded credentials | **B** | Must never run against production; document this loudly and consider a seed-guard (`if (process.env.NODE_ENV === "production") throw`) |
| `src/lib/admin/mockRepositories.ts` | In-memory repo, unconditional (not DB-fallback-gated) | B | Backs Reviews + the sidebar unread badge only; not a "silent prod fallback" risk (it's always-on for those two surfaces, not conditional), but those two surfaces must move to Prisma |
| Admin sidebar unread-notification badge vs. Dashboard's notification panel | Two different data sources for the "same" number | B | Sidebar reads mock data, dashboard panel reads real `prisma.notification` — will visibly disagree |

**Bottom line for Part 3:** the two most urgent items are the fake testimonials/stats (legal exposure, trivially fixable by wiring the already-built Homepage CMS or simply removing the specific named/quantified claims) and the non-functional Reviews moderation page.

---

## PART 4 — Admin Dashboard Audit

| Section | Status | Evidence |
|---|---|---|
| Dashboard | **Working** | Real Prisma metrics, orders, notifications, inventory (except the hardcoded revenue-chart months noted in Part 3) |
| Products | **Working** | Full CRUD via `catalogActions.ts` |
| Categories | **Working** | Full CRUD, real reordering |
| Brands | **Working** | Full CRUD |
| Media | **Partially working** | Upload is real (Cloudinary + `MediaAsset` row); the library *listing/folders/delete* run on the client-side mock store, not re-fetched from the DB — newly uploaded assets appear via local state, not true DB state |
| Homepage | **Mock data** | Full CMS editor exists and works, but persists to `localStorage` only; storefront never reads it — completely disconnected from what customers see |
| Orders | **Working** | Full CRUD/status transitions via `orderActions.ts`, verified live this project |
| Reports | **Working** | Real Prisma aggregates (Sales/Daily/Business) |
| Courier | **Missing feature** | Explicit "Coming soon" stub — honest about its own incompleteness, not a bug |
| Users/Customers | **Working** | List/edit/suspend, real Prisma |
| Resellers | **Working** | Full CRUD, wallet provisioning, status transitions |
| Wallets | **Working** | Real ledger-backed transactions and manual credit |
| Withdrawals | **Working** | Real approve/reject with ledger entries |
| Coupons | **Working** | Full CRUD |
| Reviews | **Mock data** | Entirely fake data; moderation buttons permanently disabled — **admin cannot act on a single real review today** |
| Settings | **Partially working** | Delivery charges + reseller deposit default: real. "Store identity/contact/checkout toggles" card on the same page: mock-store + `localStorage` only |
| Blogs | **Missing feature entirely** | No admin section, no Prisma model, no nav entry. Storefront `/blog` is a static "no articles yet" placeholder with nothing behind it |

**Additional cross-cutting finding:** the admin sidebar's unread-notification count and the Dashboard's notification panel read from two different, disconnected data sources (mock vs. real) — will visibly disagree in production.

---

## PART 5 — Reseller Launch Readiness

Comparing against Meesho / Shopify Collabs / CJ Dropshipping conceptually (not feature-copying) — what those platforms all get right that resellers actually depend on, checked against Bitoron:

| Capability | Status | Assessment |
|---|---|---|
| **Onboarding** (apply → pending → approved) | ✅ Working | Clean self-registration → `PENDING` → admin `approve` → wallet auto-provisioned. Solid. |
| **Approval workflow** | ✅ Working | Server-enforced status gating, verified this project |
| **Product discovery** (browse, search, filter what's resellable) | ✅ Working | Reseller-visible product flags exist and are respected; storefront correctly hides customer-only items from resellers and vice versa |
| **Pricing** (cost, min price, margin visibility) | ✅ Working | `resellerCost`/`minSellingPrice`/live profit calculator on PDP — this is a genuine strength, better UX than many real dropship platforms' bolted-on margin math |
| **Ordering** (reseller places order for their customer) | ✅ Working | `createResellerOrderAction`, server-validated pricing |
| **Customer order visibility** ("My Customer Orders") | ✅ Working | Built and verified this project — reseller dashboard shows Product/Amount/Status/Deposit columns correctly |
| **Deposit** (security deposit mechanics) | ✅ Working, but see below | Deposit hold/resolve logic is real and ledger-based; the *concept* is sound |
| **Payout (withdrawal request → admin approval → paid)** | ⚠️ **Half-built** | Withdrawal *request/approval* mechanics are real and correct — but see Part 8: **the money being withdrawn was never actually earned into the wallet in the first place for regular sales profit.** A reseller can only withdraw what an admin manually credited via `addWalletBalanceAction`, not what they organically earned from delivered orders. |
| **Support** (in-app help for resellers) | ❌ Missing | No reseller-facing support/ticket/chat surface found; only the generic site-wide `/contact` page |

### Must-have before onboarding 100 resellers (beyond Part 8's payout fix)
1. **Fix the payout gap** (Part 8) — non-negotiable, this is the entire value proposition of "reseller."
2. **A visible, accurate "why is my deposit status Pending" explanation** in the reseller dashboard — currently shows Pending/Verified with no guidance on how to move from one to the other.
3. **A lightweight reseller support channel** — even a simple "message admin" form tied to the existing `Notification`/email infrastructure would close a real gap; resellers dealing with real money will need faster response than a generic contact form.
4. **Tier system clarity** — `Reseller.tier` exists in the schema; confirm whether it currently *does* anything (different commission %, different deposit requirement, etc.) or is decorative. If decorative, either wire it up or remove it from UI before 100 resellers start asking what it means.
5. **Bulk/CSV order import is explicitly NOT recommended for launch** — resist the urge to copy this from Shopify Collabs; single-order-at-a-time with the current clean UX is the right scope for the current volume.

---

## PART 6 — Customer Experience Audit

*(Full findings from the dedicated pass; summarized here by severity.)*

### Critical
- **A visible "This is a demo checkout — no real payment is processed" notice is shown to real customers at checkout.** Must be removed regardless of what payment methods are live — this alone would make any real customer abandon the purchase.
- **Fabricated reviews and testimonials are shown as genuine** (cross-referenced with Part 3) — the single highest customer-trust risk in the whole audit.
- **No customer account/order-history area exists at all.** No `/account`, no `/orders`, no saved addresses, no way to view past orders except a session-storage-dependent "latest order" on the success page that guests lose the moment they close the tab.

### High
- **No return/refund/shipping policy page or content anywhere** — no `/returns`, no `/refund-policy`, nothing referenced in checkout or product pages. For a COD-heavy Bangladeshi storefront this is a significant, very fixable trust gap.
- **Order success page promises a "My Customer Orders" page that doesn't exist** for the buyer (only resellers have that) — a broken promise in the confirmation copy itself.
- **Guest checkout has zero order lookup path** — no order-number + phone lookup anywhere. A guest who loses their confirmation has no way to ever check their order status again.
- **Placeholder phone number in the site footer** (`+880 1700-000000`) — visible on every page, exactly where a nervous customer looks to verify legitimacy.

### Medium
- Cart and product-listing copy is reseller-oriented ("build your reseller lineup," "reseller profit") even for plain retail customers — confusing framing about what kind of site this is.
- "Reseller Code (optional)" field sits in the main checkout contact block for every customer, not just referred ones.
- Delivery method selector presents a dropdown with exactly one non-interactive option — implies choice that doesn't exist.

### Low
- No shipping/tax estimate in the cart (deferred to checkout by design — acceptable, but worth a one-line "delivery fee calculated at checkout" note).
- A version badge (`v0.3.0`) is exposed in the production footer.

---

## PART 7 — Email & Communication Readiness

**Current state (verified working with real Hostinger SMTP this project):** account verification and password reset only. Both send correctly, log to `EmailLog`, and fail gracefully without breaking the app if SMTP is misconfigured.

**Completely missing — customer:**
- Order confirmation email (currently: in-app notification only, and even that double-fires — see below)
- Order status updates (shipped, delivered, cancelled) — same gap
- Welcome/registration email distinct from verification

**Completely missing — reseller:**
- Application-submitted acknowledgment
- Approval/rejection notification
- New customer order received
- Deposit confirmation
- Withdrawal processed/paid confirmation

**Completely missing — admin:**
- Any alerting at all (new reseller application, low stock, failed payment, suspicious activity, withdrawal request pending review). Admins currently must actively check the dashboard for everything.

**Bug found in the existing (in-app, non-email) notification wiring, worth fixing alongside any email work:** `orderService.placeOrder()` directly calls `NotificationService.sendNotification()` for "Order Placed," **and separately** `checkoutActions.submitStorefrontOrderAction` publishes an `ORDER_PLACED` event to the in-process `eventBus`, which `NotificationService`'s own listener *also* turns into an "Order Placed" notification. **Every order currently generates two "Order Placed" notifications.** This needs to be resolved (pick one path) before any order-confirmation *email* is added on top, or customers will get duplicate emails too.

**Recommendation:** build order/reseller lifecycle emails as Phase 2 of the existing `src/lib/email/` foundation, reusing the exact pattern already proven in Phase 1 (template function → `sendEmail()` → `EmailLog`). The infrastructure is ready; only the specific triggers and templates are missing. Fix the double-notification bug first so it isn't inherited by email.

---

## PART 8 — Financial Safety Audit

This is the most consequential section of the audit.

### 🔴 Critical: Reseller profit is never actually deposited into the wallet

`Order.resellerProfit` is calculated correctly at order-placement time (`orderService.ts`) and displayed accurately everywhere — the reseller dashboard, admin order views, and financial reports all show the right number. **But no code path anywhere converts this figure into a real, spendable wallet balance.**

Evidence, traced directly:
- `WalletTransactionType` (the enum governing every possible ledger entry) contains only: `deposit, hold, release, refund, withdrawal, adjustment, delivery_deduction, deposit_refund, delivery_cost_deduction`. **There is no "profit" or "commission" transaction type at all.**
- `OrderService.settleOrder()` — the function that theoretically finalizes an order's finances after delivery — only calls `WalletService.settlement()`, which exclusively handles the **security deposit** (releasing the hold, or converting shortfall into `outstandingDue`). It never touches `resellerProfit`.
- `OrderService.settleOrder()` is **not called from any live admin action** — grep confirms it's referenced only in test files and in `src/lib/actions/adminActions.ts`, which was already established as dead/unwired legacy code (not imported by any real UI component). **There is currently no button, page, or automated trigger in the live app that ever calls this function.**
- The `CommissionRecord` model exists in the schema (with exactly the fields you'd want: `grossProfit`, `platformFee`, `netCommission`, `status`, `holdUntil`, `releasedAt`) but is **never referenced anywhere in `src/`** — a fully-designed-but-unbuilt commission ledger.

**Net effect:** a reseller who sells and successfully delivers orders will see their "profit" grow in every dashboard and report, but their actual withdrawable wallet balance will not increase from sales at all — only from whatever an admin manually credits via `addWalletBalanceAction` (currently intended for off-platform top-ups, not commission payout). **This must be fixed before any real reseller is onboarded** — it is the core mechanism by which "zero-investment reselling" is supposed to pay a reseller.

### 🟠 High: `settleOrder()` resolves the wrong wallet for customer-attributed orders

Independent of the above, if `settleOrder()` *is* wired up later, it has a second bug: it settles the wallet of `existing.userId` (the `Order`'s owner). For orders a reseller places directly on a customer's behalf, `userId` correctly *is* the reseller's own account — fine. But for the **other** attribution path (a real customer checks out on the storefront using a reseller's referral code — built earlier this project), `Order.userId` is the *customer's* account and the attributing reseller is tracked separately via `Order.resellerId → Reseller`. `settleOrder()` never looks at `resellerId`, so run against this order type it would attempt to settle the customer's (nonexistent) wallet, and the actual reseller would receive nothing. Whatever mechanism replaces/repairs settlement must resolve the paying wallet via `resellerId → Reseller.userId` when present, not assume `Order.userId` is always the reseller.

### 🟡 Medium: A dead duplicate wallet repository is a live landmine
`src/lib/repositories/prisma/PrismaWalletRepository.ts` (distinct from the correct, live `src/lib/finance/PrismaWalletRepository.ts`) directly writes `Wallet.totalBalance/availableBalance/heldBalance` columns in multiple places — exactly the "trust the stored balance instead of the ledger" pattern the real system deliberately avoids. It is confirmed unused today (no live import), but its existence under an identical class name is a trap for a future contributor who imports the wrong one and silently reintroduces balance/ledger drift. Recommend deleting it, not just leaving it dormant.

### 🟢 Solid: what's actually safe today
- **Checkout pricing**: fully server-resolved, never trusts client-submitted price/cost — verified and hardened early in this project.
- **Wallet balance reads**: `WalletProjectionService` always computes balance by summing the immutable `WalletTransaction` ledger at read time — never reads a possibly-stale stored column. This is the right design and it's used consistently by the live withdrawal-approval and deposit-status code paths.
- **Order status transitions**: enforced by an explicit state machine (`VALID_TRANSITIONS`) that throws on an invalid transition — a stale bug referencing non-existent statuses (`CONFIRMED`/`PACKED`) was found and fixed earlier this project; current transitions match the real Prisma `OrderStatus` enum exactly.
- **Withdrawal approval**: real, transactional, checks live ledger-computed available balance before approving — cannot pay out more than a reseller actually has.
- **Security deposit hold/release**: correctly ledger-based, correctly guards against double-release (only fires on the specific status transitions where it should).

---

## PART 9 — Production Launch Checklist

### P0 — Must fix before reseller onboarding (blocks the core business model)
| Item | Area | Est. complexity |
|---|---|---|
| Build real profit-to-wallet crediting on order delivery (new `WalletTransactionType`, wire into `updateOrderStatus`'s DELIVERED transition or a rebuilt `settleOrder`) | Financial | **Large** — touches schema (additive), core order service, needs careful idempotency (must not double-credit if status is re-set or webhook retried) |
| Fix `settleOrder`'s wallet-owner resolution for reseller-attributed customer orders (`resellerId → Reseller.userId`) | Financial | Small, once the above is designed |
| Fix duplicate "Order Placed" notification (`orderService.placeOrder` vs. `eventBus` ORDER_PLACED listener) | Notifications | Small |
| Remove "This is a demo checkout" notice from the live checkout page | Trust | Trivial |
| Remove or properly attribute the fabricated named testimonials + revenue claims (wire the existing Homepage CMS, or delete the specific claims) | Trust/Legal | Medium |
| Fix the hardcoded 5-of-6-months revenue chart on the admin dashboard | Admin trust | Trivial |
| Build minimal admin role-management (create admin/manager, assign role, self-promotion guard) | RBAC | Medium |
| Build a basic Deposit Requests review page, or clearly document `addWalletBalanceAction` as the intended manual-credit flow so it isn't confused with commission payout | Financial clarity | Small–Medium |

### P1 — Must fix before 100 real customers
| Item | Area | Est. complexity |
|---|---|---|
| Customer account area: order history, profile, saved addresses | Customer trust | Large |
| Guest order lookup (order number + phone) | Customer trust | Medium |
| Return/refund/shipping policy pages, linked from checkout and footer | Trust/Legal | Small |
| Replace placeholder footer phone number | Trust | Trivial |
| Rebuild `/admin/reviews` on real Prisma `Review` data with working moderation | Admin | Medium |
| Fix Media Library to read/write real DB state instead of local mock store | Admin | Medium |
| Order confirmation + status-update emails for customers | Communication | Medium (infra already built) |
| Reseller lifecycle emails: application, approval, order received, deposit confirmed, withdrawal paid | Communication | Medium (infra already built) |
| Admin alert emails (new application, low stock, pending withdrawal) | Communication | Small–Medium |
| Reword reseller-centric copy on customer-facing cart/checkout/listing pages | UX | Small |
| Delete dead code: `AuthService` (except the live `suspendUser` path — migrate that first), `DepositService`, standalone `WithdrawalService`, duplicate `PrismaWalletRepository`, `src/lib/auth/permissions.ts`, dead `analytics.ts` functions | Hygiene | Small, low-risk |

### P2 — Growth features
- Wire the Homepage CMS to the real storefront (turns Part 3/4's biggest disconnect into a genuine content-management win)
- Reseller support channel (ticket/message system)
- Reseller tier system — either wire real behavior differences or remove from UI
- Blog/CMS section for content marketing
- Audit-log viewing page for admins
- Real courier integration (currently an honest "coming soon" stub)

### P3 — Future ideas
- Bulk/CSV reseller order import (explicitly not recommended before this — see Part 5)
- Online payment gateways (SSLCommerz/Stripe) beyond the current COD-only live path
- Fine-grained permission system (`Permission`/`RolePermission` tables already exist, just unused) for MANAGER-level role customization
- Reseller tier-based commission/discount automation

---

## Recommended Roadmap

1. **Sprint 1 (P0, financial):** Design and build real commission crediting. This is the one item that should not be rushed — get the transaction type, idempotency, and the `resellerId`-vs-`userId` resolution right before writing any code, since a bug here is a real-money bug.
2. **Sprint 1 (P0, trust, parallel):** Remove demo-checkout notice, fix the fake testimonials/revenue chart, fix the duplicate notification. All small, no dependencies on Sprint 1's financial work.
3. **Sprint 2 (P0, RBAC):** Minimal admin role management, so the founder can actually delegate access before onboarding staff.
4. **Sprint 3 (P1):** Customer account area + guest order lookup — the biggest remaining customer-trust gap, and a prerequisite for meaningful order-status email to feel complete.
5. **Sprint 4 (P1):** Order/reseller lifecycle emails, built on the already-proven Phase 1 infrastructure.
6. **Sprint 5 (P1):** Admin dashboard cleanup (Reviews, Media Library, dead-code removal) — lower urgency, but each is a real "admin thinks this works and it doesn't" trap.
7. **Ongoing:** P2/P3 as growth priorities dictate, once P0/P1 are shipped and a small batch of real resellers/customers have validated the fixed payout flow end-to-end.

**Overall estimated complexity to reach "ready for 100 resellers":** the P0 list is roughly 2–3 focused sprints for a single experienced developer, dominated by the commission-crediting work (which deserves the most design care, not the most calendar time). Everything else in P0 is small and mechanical by comparison.
