# Bitoron First-Launch Manual QA Checklist

**Target commit:** `85bd45d` (Phase 4A launch-blocker fixes applied)
**Purpose:** Manual, human-executed test plan before accepting real customers. No automated test suite exists yet — every item below must be walked through by hand in a browser against a real (staging or production) deployment with a live database and working SMTP.
**Scope:** Verification only. This document does not modify code, create migrations, or commit anything.

## How to use this checklist

- Work top to bottom within each section; later checks assume earlier ones passed.
- Each item has **Steps**, **Expected result**, and a **Pass/Fail** box to fill in by hand.
- Use two browser sessions (or one normal + one incognito) to hold a customer/reseller session and an admin session at the same time.
- Have direct access to: the admin panel, the database (or Prisma Studio) to inspect raw rows when a UI doesn't show something (e.g. `Order.contactEmail`, `WalletTransaction`, `EmailLog`), and the inbox(es) for every email address used below.
- Where a check depends on a Phase 4A fix (checkout email, deposit ledger, receiver emails, delivery note), it's called out explicitly — these are the highest-priority items to run first since they're the newest code.

---

## 1. Customer Checkout

### 1.1 Guest customer — no email

**Steps:**
1. Open the storefront in a private/incognito window (no login).
2. Add 1–2 products to cart, go to `/checkout`.
3. Fill in name, phone, address — leave the **email field blank**.
4. Select Cash on Delivery, place the order.

**Expected result:**
- Order places successfully, redirects to `/checkout/success`.
- Order appears in `/admin/orders` with the correct items/total.
- In the DB, `Order.contactEmail` is `null` and `Order.userId` resolves to the shared guest system account.
- No customer email is sent (check `EmailLog` — no `order-status-update` row for this order) and no error is logged.
- Order lifecycle (status changes, admin ops) continues to work normally despite no email — nothing blocks on the missing email.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.2 Guest customer — with email

**Steps:**
1. Repeat 1.1, but **type a real, reachable email address** into the checkout email field this time.
2. Place the order.

**Expected result:**
- Order places successfully.
- In the DB, `Order.contactEmail` is set to exactly what was typed.
- A confirmation-style status email ("Order received") arrives at that address shortly after placement (check `EmailLog` for a `SENT` row with `template: order-status-update`, and check the actual inbox).
- **This is the core Phase 4A fix** — confirm carefully, since before this fix the email was silently discarded.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.3 Logged-in customer — no account email

**Steps:**
1. Register a new customer account via `/register` **without** providing an email (phone + password only).
2. Log in, add items to cart, checkout — leave the checkout email field blank too.
3. Place the order.

**Expected result:**
- Order places successfully under the real customer account (`Order.userId` = that account, not the guest sentinel).
- No customer email sent (no email on file anywhere for this order).
- In-app notification still appears for this account (bell icon / `/profile` notifications) — in-app is independent of email.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.4 Logged-in customer — with email

**Steps:**
1. Register or log in with an account that has an email on file (or type one into the checkout email field even though logged in).
2. Place an order.

**Expected result:**
- Confirmation email is sent to the account's email (or the checkout-typed email, if provided — `Order.contactEmail` takes precedence over the account email when both exist).
- In-app notification also appears.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.5 Payment flow (COD-only)

**Steps:**
1. On the checkout payment step, confirm only **Cash on Delivery** is selectable.
2. Confirm bKash/Nagad/Card (SSLCommerz) and Stripe show as visibly disabled/"coming soon" and cannot be selected.
3. Place a COD order and confirm the order total matches cart subtotal + delivery fee − discount exactly.

**Expected result:**
- Only COD can be chosen; no way to reach a broken/unintegrated payment gateway.
- Order total math is correct and matches what was shown at checkout.
- No `Payment` row needs to exist for a COD order (money is collected physically) — this is expected, not a bug.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.6 Reseller-attributed storefront order

**Steps:**
1. As a guest or customer, enter a **known active reseller's** referral/store code at checkout.
2. Place the order.

**Expected result:**
- Order is created with `resellerId` set to that reseller (visible in `/admin/orders` detail as "Reseller").
- The reseller sees this order in their dashboard order list with correct attributed profit.
- Try an **invalid/unknown code** in a second order: checkout still succeeds, order places with no reseller attribution, no error shown to the customer.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 1.7 Duplicate-submission protection

**Steps:**
1. Start checkout, and immediately double-click "Place Order" (or use browser dev tools to fire the request twice quickly).

**Expected result:**
- Only **one** order is created, not two — confirm in `/admin/orders` and by item count / inventory deducted only once.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

---

## 2. Admin Operations

### 2.1 Order management — dashboard visibility

**Steps:**
1. Log in as ADMIN (or SUPER_ADMIN), open `/admin/orders`.
2. Confirm every order placed in Section 1 appears with correct customer name, phone, email (if any), items, and total.

**Expected result:**
- All orders visible; email column shows the real `contactEmail`/account email or "—" when absent, never crashes on a null email.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.2 Order status transitions

**Steps:**
1. Open an order, use "Edit order" to move it through PENDING → PROCESSING → SHIPPED → DELIVERED, one step at a time.
2. Attempt an invalid transition (e.g. try to jump straight from PENDING to DELIVERED via the dropdown) — confirm it's not even offered as an option.

**Expected result:**
- Each valid transition succeeds and is reflected immediately in the order list and detail view.
- Invalid transitions are not selectable in the UI (dropdown only offers valid forward states).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.3 Order timeline

**Steps:**
1. Open the order detail modal for the order from 2.2, view "Order timeline".

**Expected result:**
- Every status change made in 2.2 appears as its own timeline entry, in order, with a timestamp and the correct status/description — this is real `OrderTimeline` data, not a static progress bar.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.4 Order notes / conversation

**Steps:**
1. In the order detail modal, add an internal note (leave "share with reseller" unchecked).
2. Add a second note **with** "share with reseller" checked.
3. Log in as the attributed reseller (if the order has one) and view the same order.

**Expected result:**
- Both notes are visible to ADMIN/SUPER_ADMIN.
- Only the second (shared) note is visible to the reseller — the private note must not appear on their side.
- If a MANAGER account is available, confirm MANAGER can see the shared note but not the private one, and can add operational notes but they always land as visible/shared (never private).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.5 Manual courier entry (Phase 4A)

**Steps:**
1. Open "Edit order" for a PROCESSING/SHIPPED order.
2. Set a courier company from the dropdown, enter a tracking number, and enter text in the **"Delivery note"** field (e.g. "Left with security guard").
3. Save, then reopen the order detail view.

**Expected result:**
- Courier name and tracking number are saved and displayed correctly in the order detail view.
- The delivery note is saved as an order note (visible in the conversation/notes thread).
- No courier API call is made anywhere — this is a fully manual entry, confirm no network errors related to a courier integration appear in server logs.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.6 Order emails — customer side

**Steps:**
1. Change the status of the order from 1.2 (guest with email) from PROCESSING → SHIPPED → DELIVERED.

**Expected result:**
- A status-update email is sent to `Order.contactEmail` at each transition that has customer-facing copy (SHIPPED, DELIVERED at minimum).
- Exactly **one** email per status change — no duplicates (see Section 4.4 for a dedicated duplicate check).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.7 Order emails — admin/internal receivers (Phase 4A)

**Steps:**
1. Go to `/admin/settings`, find "Order notification receivers", add 1–2 real email addresses, save.
2. Place a **new** order (any checkout path) and confirm both addresses receive an internal notification email.
3. Cancel an order and confirm the receivers are notified again (if cancellation is in scope — check `notifyAdmins` fires on both PENDING and CANCELLED).
4. Remove all receiver addresses, save, place another order — confirm **no** internal email is sent and the order still places normally (must be a no-op, not an error).

**Expected result:**
- Every configured receiver gets an email for new/cancelled orders, independent of whether the order itself has a customer email.
- Empty receiver list = silent no-op, order flow unaffected.
- Changing the receiver list is logged in the audit log (`/admin/audit-log`, action `ORDER_NOTIFICATION_RECEIVERS_UPDATED`).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 2.8 Deposit-proof verification (reseller orders with unmet deposit)

**Steps:**
1. As a reseller whose wallet balance is below the required security deposit, place an order via the reseller panel.
2. As admin, open the order — confirm a "Deposit proof" badge/section is visible, submit/verify or reject it.

**Expected result:**
- Order cannot progress past PENDING until the proof is verified (attempting to change status shows an error referencing the unverified proof).
- Verify/reject correctly unblocks/keeps-blocking the order, and the reseller receives an email about the outcome (deposit-approved/rejected template).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

---

## 3. Reseller Operations

### 3.1 Registration

**Steps:**
1. Go to `/become-a-reseller` (or `/register?role=reseller`), fill out the full reseller registration form (email is **mandatory** here, unlike customer registration) — name, email, phone, password, DOB, gender, district, address.
2. Submit.

**Expected result:**
- Account created with `Reseller.status = PENDING`.
- Reseller cannot yet access reseller-only order-placement features until approved (confirm by trying to reach `/reseller` and seeing a pending/awaiting-approval state, not the full dashboard).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 3.2 Admin approval

**Steps:**
1. As ADMIN/SUPER_ADMIN, go to `/admin/resellers`, find the pending reseller, approve them.

**Expected result:**
- `Reseller.status` becomes `ACTIVE`, `approvedAt`/`approvedBy` are set.
- The reseller can now log in and reach the full `/reseller` dashboard and place orders.
- Confirm the reseller gets notified of approval (email and/or in-app).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 3.3 Reseller order placement

**Steps:**
1. As the now-active reseller, go to the reseller order-creation flow in `/reseller`, add a product with a selling price **above** its minimum selling price, enter a customer name/phone/address, submit.
2. Try again with a selling price **below** the minimum selling price.

**Expected result:**
- First order succeeds; `resellerProfit`/`unitProfit` calculated correctly (selling price − reseller's cost).
- Second attempt is rejected with a clear "below minimum selling price" error — no order created.
- Reseller sees this order in their own order list; it correctly does **not** appear as a "customer order" in any customer's own history.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 3.4 Security deposit hold (Phase 4A fix — verify carefully)

**Steps:**
1. Ensure a reseller has enough wallet balance to cover a security deposit (deposit via `/admin/wallets` or the deposit-request flow, get it approved).
2. As **admin**, create an order via `/admin/orders` "create order" and explicitly attribute it to this reseller (`resellerId` set at creation time — this is the exact path the Phase 4A fix targeted).
3. Confirm the order was created with a non-zero `securityDeposit`.
4. Move the order's status forward: PENDING → PROCESSING → **SHIPPED**.

**Expected result:**
- Step 4 **must succeed** — before the fix, this exact flow (admin-created order + resellerId at creation) would throw `"Security hold transition failed: No hold ledger transaction found for order..."` and the status update would fail outright. This is the single highest-priority regression check in this whole document.
- In the DB, confirm a `WalletTransaction` row exists with `type: hold`, `orderId` = the **real** order id (not a random placeholder string), and its status correctly transitions `HELD → CONSUMED` when the order ships.
- Also test the CANCELLED path: create another such order, cancel it before shipping — confirm the hold transitions `HELD → RELEASED` without error.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 3.5 Profit settlement

**Steps:**
1. Take the order from 3.3 (or 3.4) through to DELIVERED.
2. Check the reseller's wallet summary (`/reseller` dashboard or `/admin/wallets`) for "pending profit".
3. Wait for (or manually adjust, if a fast-forward mechanism exists in a test environment) the profit clearance window configured in `/admin/settings` ("Reseller profit clearance"), then have admin release the cleared profit.

**Expected result:**
- On DELIVERED, a `reseller_profit` ledger entry appears with status `PENDING` (visible as "pending profit", not yet withdrawable).
- After the clearance window and admin release, it becomes `COMPLETED` and is added to the reseller's available/withdrawable balance.
- Then test the reversal path: take a **different** delivered order and mark it RETURNED or REFUNDED — confirm its pending profit (if still pending) is reversed and the reseller is notified ("profit reversed") rather than silently vanishing.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 3.6 Withdrawal

**Steps:**
1. As the reseller, request a withdrawal for an amount at or below their available balance, via a supported method (bKash/Nagad/Bank).
2. Try requesting an amount **above** available balance — confirm it's rejected.
3. As admin, go to `/admin/withdrawals`, approve then mark the valid request as Paid.

**Expected result:**
- Valid withdrawal request succeeds and appears in `/admin/withdrawals` as Pending.
- Over-balance request is rejected client- or server-side with a clear error, no request created.
- After admin marks it Paid, the reseller's available balance decreases by exactly that amount, and the reseller receives a "withdrawal paid" notification.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

---

## 4. Notification Verification

### 4.1 Customer email

**Steps:**
1. Cross-check every email sent in Sections 1 and 2 against `EmailLog` (via DB/Prisma Studio) — recipient, template, status.

**Expected result:**
- Every `SENT` row corresponds to a real, expected event (order placed/shipped/delivered with an email on file).
- Any `FAILED` rows have a clear error (e.g. bad address) — investigate any unexpected failures against the configured SMTP credentials, not the application logic.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 4.2 Admin receiver email

**Steps:**
1. Re-confirm 2.7's results against `EmailLog` — look for `template: internal-order-notification` rows, one per configured receiver per qualifying event.

**Expected result:**
- One row per receiver per event; content (order number, customer, items, total) matches the real order.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 4.3 Reseller notification

**Steps:**
1. For an order attributed to a reseller (but where the reseller is **not** the buyer — i.e. a storefront order with a referral code, not a reseller-panel order), change its status.
2. Check the reseller's in-app notifications (`/reseller`) for an entry.

**Expected result:**
- Reseller gets an **in-app** notification only (no email/SMS to the reseller for this event, by design — they already have dashboard visibility).
- For a reseller-panel order (reseller *is* the buyer), confirm they get the full buyer notification instead (this is the same single dispatch, not a second one).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 4.4 Duplicate notification checks (regression test — this was a previously-fixed bug)

**Steps:**
1. Take an order through PENDING → PROCESSING → SHIPPED → **DELIVERED**.
2. Count how many DELIVERED-related emails/in-app notifications the customer received.
3. Repeat with an order that gets CANCELLED.
4. As a stress test, if possible, trigger the same status update twice in quick succession (e.g. resubmit the status-change form quickly, or call the action twice) and confirm no duplicate is produced.

**Expected result:**
- Exactly **one** notification (per channel) per status change — this was a known historical bug (two independent trigger paths for DELIVERED) that has since been fixed; confirm it stays fixed.
- Re-triggering the same event is a no-op (idempotency check keyed on the timeline entry) — no second email, no duplicate in-app row.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 4.5 Guest email vs. shared guest account isolation

**Steps:**
1. Place two separate guest orders (from 1.1 and 1.2) with **different** emails.
2. Confirm nothing in the admin panel or notification data mixes them up (e.g. no notification meant for guest order A's email accidentally goes to guest order B's email).

**Expected result:**
- Each guest order's email dispatch is scoped strictly to that order's own `Order.contactEmail` — no cross-contamination via the shared guest system account.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

---

## 5. Security Verification

### 5.1 Role permission boundaries

Test as each role in turn (create one throwaway test account per role if needed):

| Action | SUPER_ADMIN | ADMIN | MANAGER | RESELLER | CUSTOMER |
|---|---|---|---|---|---|
| View all orders | should succeed | should succeed | should succeed (read-only) | own orders only | own orders only |
| Change order status | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| Edit courier/tracking/delivery note | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| Add private (internal) note | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| Add operational/shared note | should succeed | should succeed | should succeed | own orders only | should be blocked |
| Verify deposit proof | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| View audit log | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| Manage order-notification receiver emails | should succeed | should succeed | **should be blocked** | should be blocked | should be blocked |
| Manage users (create/suspend/change role) | can act on anyone | can act on anyone except SUPER_ADMIN | can act only on RESELLER/CUSTOMER/no-role | should be blocked | should be blocked |

**Steps:** For each cell marked "should be blocked," attempt the action both through the UI (control should be hidden/disabled) **and** by directly invoking it if you have a way to (confirms the server-side check, not just a hidden button).

**Expected result:** Every "should be blocked" cell is actually blocked server-side, not just hidden in the UI.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 5.2 Admin restrictions — last administrator protection

**Steps:**
1. If there is only one SUPER_ADMIN account, attempt to demote or suspend it (as itself or as another ADMIN, if one exists).

**Expected result:**
- Action is blocked with a clear "cannot remove the last administrator" style error — the platform must never end up with zero admins.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 5.3 Admin restrictions — hierarchy enforcement

**Steps:**
1. As ADMIN, attempt to suspend or change the role of a SUPER_ADMIN account.
2. As MANAGER, attempt to suspend or change the role of an ADMIN or another MANAGER account.

**Expected result:**
- Both attempts are blocked (ADMIN cannot act on SUPER_ADMIN; MANAGER cannot act on ADMIN/MANAGER/SUPER_ADMIN).

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 5.4 Reseller data isolation

**Steps:**
1. Log in as Reseller A, note their order list and wallet balance.
2. Attempt to view Reseller B's orders or wallet by manipulating a URL/id if one is visible anywhere (e.g. changing an order id in a detail URL to one that belongs to Reseller B).
3. Call `getAdminOrdersAction`-style data fetches (if reachable from the client) with a `resellerId` filter set to Reseller B's id while logged in as Reseller A.

**Expected result:**
- Reseller A can never see Reseller B's orders, wallet, or customer data, regardless of what filter/id is passed — access is always scoped server-side to the caller's own reseller id, not just filtered client-side.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 5.5 Guest / customer checkout tampering

**Steps:**
1. Using browser dev tools, attempt to submit a checkout request with a manually lowered `unitPrice` for an item.
2. Attempt to submit a checkout request impersonating another user's id (if a user id field is reachable in the request).

**Expected result:**
- Server always re-resolves price/cost from the database — a tampered price has no effect on the actual order total.
- Identity is always taken from the verified session, never from client-supplied data — impersonation attempt fails or is silently ignored in favor of the real session identity.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

### 5.6 Session / password security spot-check

**Steps:**
1. Confirm password reset flow works end-to-end (request → email → reset → login with new password).
2. Confirm changing an account's email requires verification before it takes effect.
3. Confirm suspending a reseller/user invalidates their active sessions (they're logged out / blocked on next request, not just blocked from new logins).

**Expected result:** All three behave as described.

**Pass/Fail:** ☐ Pass ☐ Fail — Notes: __________

---

## 6. Production Checklist

Classify each area after running the sections above.

### Ready
*(Fill in only after the corresponding checks above pass cleanly — do not pre-mark as Ready.)*

- [ ] Guest checkout (with and without email)
- [ ] Logged-in customer checkout (with and without email)
- [ ] COD payment flow
- [ ] Admin order management (status, timeline, notes)
- [ ] Manual courier entry (name, tracking, delivery note)
- [ ] Reseller registration → approval → order placement
- [ ] Reseller security deposit hold/release/consume (Phase 4A regression check, §3.4)
- [ ] Reseller profit accrual, clearance, and reversal
- [ ] Reseller withdrawal
- [ ] Customer/admin/reseller notification dispatch, no duplicates
- [ ] RBAC boundaries across all five roles

### Needs Monitoring
*(Known-working but worth watching closely in the first weeks of real traffic.)*

- SMTP deliverability in production (spam-folder risk, bounce rates) — watch `EmailLog` `FAILED` rows daily for the first 1–2 weeks.
- Notification idempotency relies on a JSON-path existence check rather than a DB constraint — low risk given the single-call-site design, but worth a periodic spot-check for duplicate emails/notifications as order volume grows (see §4.4).
- Admin-created, reseller-attributed orders (§3.4) exercise the exact code path the Phase 4A ledger fix targeted — monitor the first several real occurrences of this specific flow closely until confidence is established.
- Guest checkout email capture (§1.2) is new; watch for any guest orders where a customer reports "I gave my email but got no confirmation" — cross-check `Order.contactEmail` in the DB against what they claim they typed.

### Future Improvement
*(Explicitly out of scope for this launch — do not block launch on these.)*

- Courier API integration (manual entry only for now, by design).
- SMS provider integration (abstraction exists, no provider wired, by design).
- Courier delivery-status/location tracking beyond initial assignment (`CourierTracking.status`/`location` have no update UI yet).
- Admin-facing "message the customer" tool (phone-call-based communication assumed for this launch).
- Stronger notification idempotency (DB-level constraint instead of JSON-path query).
- 2FA / break-glass admin access.
- Hiding (vs. showing disabled) the SSLCommerz/Stripe payment options until they're actually integrated.

---

*This document is a manual test plan only. No code, schema, or configuration was changed while producing it.*
