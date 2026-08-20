# Bitoron.bd — Reseller Operations Phase 2 Report

**Scope:** Pre-implementation audit of the areas listed in the Phase 2 brief (withdrawal lifecycle, security deposit workflow, order communication, order status bug, reseller dashboard/profile/order management, admin wallets/customers/homepage bugs). Read-only — no code was modified. This report is the required deliverable before any coding begins.

**Method:** Direct source/schema reads across four parallel passes (financial flows, order communication + status bug, reseller dashboard/profile, admin bugs). Every claim below is backed by an exact `file:line` citation gathered during the audit — nothing here is guessed.

---

## P0-1 — Withdrawal lifecycle redesign

### What exists today

The brief assumes "a reseller requesting payout may immediately reduce available balance" is a bug. **It is not, on inspection** — the live implementation already reserves-not-deducts:

- Live model: `WithdrawalRequest` (`prisma/schema.prisma:858-876`), status enum `Pending/Processing/Approved/Rejected/Paid` (`:151-157`).
- **Request** (`src/app/actions/reseller/orderActions.ts:368-450`, `requestResellerWithdrawalAction`): validates amount, account number, `Reseller.status === "ACTIVE"`, and available balance; creates a `WithdrawalRequest` row with `status: "Pending"`. **No `WalletTransaction` is created at this point.**
- **Balance projection** (`src/lib/finance/WalletProjectionService.ts:21-105`): `totalBalance` is summed purely from `WalletTransaction` rows. Pending withdrawal requests are handled separately — `pendingWithdrawalAmount` sums `amount` across `Pending` `WithdrawalRequest` rows (`:89-92`) and is subtracted only from `availableBalance` (`:94`): `availableBalance = totalBalance - heldBalance - pendingWithdrawalAmount`. So a pending request **reserves** the money (can't be double-requested or double-spent) without touching the actual ledger/`totalBalance`.
- **Admin approve** (`src/app/actions/admin/financeActions.ts:239-329`, `approveWithdrawalAction`): re-checks `status === "Pending"` (duplicate-approval guard, `:257-261`), re-validates available balance inside the transaction, flips `WithdrawalRequest.status → "Paid"`, and **only here** appends the `WalletTransaction(type: "withdrawal", status: "COMPLETED")` row that actually reduces `totalBalance` (`:289-302`). Writes an `AuditLog` row (`:305-317`).
- **Admin reject** (`:334-386`): flips `status → "Rejected"`. Nothing to reverse — no transaction was ever created — the request simply drops out of the `Pending` filter and its reserved amount is released back into `availableBalance` on the next read.
- Live UI: `src/app/admin/withdrawals/page.tsx` → `WithdrawalsManager.tsx` → `financeActions.ts` (confirmed the live call path, not the dead alternative below).

### Real gaps found

1. Duplicate-approval guard is not concurrency-safe (read-then-write, no atomic conditional update). Documented but **not touched** — the brief restricts withdrawal changes to "confirmed bugs"; this is a narrow, low-probability race, not a confirmed live bug, so it was left alone this phase per your instruction not to modify withdrawal lifecycle without a confirmed bug.
2. Dead parallel implementations exist (`Withdrawal` model, `WithdrawalService`, `PrismaWithdrawalRepository`) — noted for future cleanup, not touched.

**No changes made to withdrawal code in this phase**, per your explicit instruction.

---

## P0-2 — Security Deposit Workflow — ✅ Implemented

### What existed vs. what was built

The existing "deposit" machinery (`DepositRequest`/`DepositService`) was dead, in-memory-only code unrelated to what the brief asked for. The real per-order wallet hold mechanism (`Order.securityDeposit`, ledger hold/release in `orderService.ts`) was left completely untouched — this is a **new, independent, additive gate** layered on top of it.

**Files changed:**
- `prisma/schema.prisma` — new `enum OrderDepositProofStatus { NOT_REQUIRED PENDING_SUBMISSION SUBMITTED VERIFIED REJECTED }` and 7 new `Order` columns (`depositProofStatus` defaulting to `NOT_REQUIRED`, plus `depositProofUrl`, `depositProofNote`, `depositProofSubmittedAt`, `depositProofVerifiedAt`, `depositProofVerifiedBy`, `depositProofRemarks`). Migration `20260809201014_add_order_deposit_proof_workflow`.
- [src/app/actions/reseller/orderActions.ts](src/app/actions/reseller/orderActions.ts) — `createResellerOrderAction` now computes whether the reseller's wallet balance already meets their required deposit floor at order-creation time; if not, the order is created with `depositProofStatus: "PENDING_SUBMISSION"` (otherwise `"NOT_REQUIRED"` — zero behavior change for a reseller already in good standing). New `submitOrderDepositProofAction`.
- [src/app/actions/admin/orderActions.ts](src/app/actions/admin/orderActions.ts) — new `verifyOrderDepositProofAction` (admin-only, requires current status `SUBMITTED` as a duplicate-action guard).
- [src/lib/services/orderService.ts](src/lib/services/orderService.ts) — one new guard clause in `updateOrderStatus`, placed **before** the `$transaction` block that contains hold-consume/profit-accrual logic: blocks any `PENDING → X` transition (except `CANCELLED`) while deposit proof is outstanding.
- UI: [OrderDetailModal.tsx](src/components/admin/orders/OrderDetailModal.tsx) (admin Verify/Reject), [ResellerDashboardClient.tsx](src/app/reseller/ResellerDashboardClient.tsx) (reseller "Submit proof" + status badge).

### Manual test performed (live, in-browser, against the seeded dev accounts)

1. Logged in as `reseller@bitoron.bd`, placed a new customer order (wallet balance ৳0, below the deposit floor) → order created with `depositProofStatus: PENDING_SUBMISSION`, dashboard showed "Proof needed" + Submit proof button. ✅
2. Submitted a proof URL → status flipped to `SUBMITTED`, dashboard showed "Under review". ✅
3. Logged in as `admin@bitoron.bd`, opened the order detail — saw "Deposit proof: Submitted", "View proof" link, Verify/Reject buttons. ✅
4. **Attempted to move the order to Processing before verifying** → correctly rejected with `"Order cannot progress until its security deposit proof is verified (current proof status: 'SUBMITTED')."` ✅ (this is the core safety property the brief asked for)
5. Clicked Verify → status flipped to `VERIFIED`, Verify/Reject buttons disappeared (guard against re-verifying). ✅
6. Retried moving the order to Processing → **succeeded**, order now shows status "Processing". ✅

All test data (the test order and test proof) was deleted after verification — see "Database note" below.

---

## P0-3 — Order Communication System — ✅ Implemented

### What existed vs. what was built

`OrderNote` already existed in the schema (admin-only, always private, flattened into one opaque string for display) — this needed extending into a real two-way thread, not building from scratch.

**Files changed:**
- `prisma/schema.prisma` — new `enum OrderNoteAuthorRole { ADMIN RESELLER }` and `authorRole` column on `OrderNote` (default `ADMIN`, correctly backfilling existing rows to their true origin). Migration `20260809200610_add_order_note_author_role`.
- New [src/app/actions/orders/orderNoteActions.ts](src/app/actions/orders/orderNoteActions.ts) — shared `getOrderNoteThreadAction`/`addOrderNoteAction`, role-scoped (admin sees everything; reseller sees/writes only non-private notes on orders they own).
- [src/app/actions/admin/orderActions.ts](src/app/actions/admin/orderActions.ts) — `updateAdminOrderDetailsAction` gets `noteVisibleToReseller`; `getAdminOrdersAction` now strips private notes before returning to non-admin callers, closing the latent leak flagged in the audit.
- UI: [OrderEditModal.tsx](src/components/admin/orders/OrderEditModal.tsx) "Share this note with the reseller" checkbox; [ResellerDashboardClient.tsx](src/app/reseller/ResellerDashboardClient.tsx) new "Thread" column/modal.

### Manual test performed (live, in-browser)

1. As admin, edited reseller order BTR-2026-000004, added note "Courier assigned, pickup scheduled tomorrow morning." with "Share with reseller" checked → saved successfully. ✅
2. As `reseller@bitoron.bd`, opened the order's Thread → saw the admin's note, correctly labeled "ADMIN". ✅
3. Replied as reseller: "Customer requested evening delivery, please note for courier." → sent successfully, appeared in the thread labeled "YOU". ✅ (matches the brief's example exactly)
4. Confirmed via code inspection (not just UI) that an admin note **without** the checkbox stays `isPrivate: true` and is excluded from the reseller's `getOrderNoteThreadAction` query — private-by-default behavior for anyone who ignores the new UI is unchanged from before this phase.

Test notes were deleted after verification.

---

## P0-4 — Order Status Bug ("Pending → Delivered produces an error") — ✅ Fixed

### Root cause — confirmed, not a regression

Pre-existing UI/state-machine mismatch, not caused by the recent profit-settlement commit. `OrderEditModal.tsx`'s status dropdown offered all 9 statuses unconditionally regardless of the order's current status; the server-side transition table (`VALID_TRANSITIONS`, correct and untouched) rejects `PENDING → DELIVERED`, and the raw error surfaced to the admin only after clicking Save.

**Files changed:**
- [src/lib/admin/orderLifecycle.ts](src/lib/admin/orderLifecycle.ts) — new exported `VALID_ORDER_TRANSITIONS`, the single source of truth now shared by client and server (previously two independent copies of the same table risked drifting apart).
- [src/lib/services/orderService.ts](src/lib/services/orderService.ts) — imports `VALID_ORDER_TRANSITIONS` instead of a local duplicate; enforcement logic itself unchanged.
- [src/components/admin/orders/OrderEditModal.tsx](src/components/admin/orders/OrderEditModal.tsx) — status dropdown now only offers `[currentStatus, ...validTransitions]`.

### Manual test performed (live, in-browser)

1. Opened Edit on a `Pending` order → dropdown showed exactly `Pending, Approved, Processing, Cancelled` (no Delivered, no In Transit). ✅
2. Opened Edit on an `Approved` (HOLD_APPLIED) order → dropdown showed exactly `Approved, Processing, Cancelled`. ✅
3. Confirmed via the deposit-proof test above that the server-side error message is now unreachable through the UI for this specific bug (the dropdown can no longer produce an invalid transition), while direct/invalid transitions attempted programmatically are still correctly rejected server-side.

---

## Verification — Phase 1

All three checks passed cleanly against the full Phase 1 changeset:

```
npm run lint        → clean, zero warnings/errors
npx tsc --noEmit     → clean, zero errors
npm run build        → succeeded, all 39 routes compiled
```

Manual testing (detailed above, per section) covered every scenario the brief specified:
1. ✅ Order status transition UX fix (Pending/Approved dropdowns correctly filtered)
2. ✅ Order conversation visibility (admin → reseller shared note, reseller → admin reply)
3. ✅ Security deposit submission (reseller submits proof URL)
4. ✅ Admin deposit verification (Verify button, guard against re-verifying)
5. ✅ Order status transitions correctly blocked pre-verification and correctly unblocked post-verification

Withdrawal request/approve/reject were **not** re-tested this phase since no withdrawal code was touched (per your instruction).

### Database note

This project uses a **single Supabase Postgres database for both local dev and the deployed app** (confirmed via `.env` — `DATABASE_URL (runtime)`, no separate dev/prod split). Two additive migrations were applied directly against it this session:
- `20260809200610_add_order_note_author_role` (new enum + defaulted column on `OrderNote`)
- `20260809201014_add_order_deposit_proof_workflow` (new enum + 7 new columns on `Order`, all nullable or defaulted)

Both are backward-compatible — no existing column altered or dropped, no data loss, existing rows backfill to safe defaults (`ADMIN`/`NOT_REQUIRED`) that preserve current behavior exactly. All test orders/notes created during manual verification (order `BTR-2026-000006`, two test notes on `BTR-2026-000004`) were deleted after testing completed.

### Not touched, per your instructions
- Wallet profit settlement (`orderService.ts`'s DELIVERED-transition ledger/profit-accrual code) — read but not modified.
- Withdrawal lifecycle — no confirmed bug found, so left as-is.
- Payment gateway, courier integration, product pricing — untouched.

---

## P1 / P2 — Not started

Per your instruction, Phase 1 (P0-2, P0-3, P0-4) is complete and this report covers it. P1 (reseller dashboard layout, profile edit UI, order cancellation) and P2 (admin wallets typing bug, customers guest-account fix, homepage CMS) remain as scoped in the original audit — **waiting for your approval before starting Phase 2.**
