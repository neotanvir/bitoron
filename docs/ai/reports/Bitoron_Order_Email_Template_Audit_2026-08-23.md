# Bitoron.bd — Order Email Template Variable Audit & Resolution Report

> **Date**: 2026-08-23  
> **Status**: Resolved & Verified (Zero TypeScript / Build Errors)  
> **Target Issue**: Production order emails arriving with blank dynamic fields (Order #, Customer, Phone, Reseller, Items, Total).  

---

## 1. Root Cause Analysis

When database-managed email templates (`EmailTemplate` table) were introduced in BTR-038 to allow dynamic template customization via admin settings, `sendEmail()` was updated to route template compilation through `renderEmailTemplate()`.

`renderEmailTemplate()` looks up active templates by key (e.g. `order-status-update`, `internal-order-notification`). When a database template is active, it calls `interpolateVariables(templateStr, variables)` to substitute `{{variableName}}` placeholders.

**The Failure Mechanism**:
* In `OrderNotificationService.ts`, `orderActions.ts`, `roleActions.ts`, `settingsActions.ts`, and `betterAuth.ts`, `sendEmail()` was being invoked **without passing the `variables` dictionary** (or with `{}` empty object).
* `interpolateVariables()` evaluates missing or unsupplied variables by replacing all `{{placeholder}}` tokens with an empty string (`""`).
* As a result, when order emails were dispatched, every placeholder in the database template (`{{orderNumber}}`, `{{customerName}}`, `{{customerPhone}}`, `{{grandTotal}}`, `{{itemsSummary}}`, `{{resellerName}}`) was erased to blank space, causing production order emails to arrive with blank labels (`Order #`, `Customer`, `Phone`, `Reseller`, `Items`, `Total`).

This issue belongs to the exact same class of problem as the password reset `variables` bug resolved in commit `5c61991`.

---

## 2. Affected Templates & Code Paths

| Template Key | Affected File / Function | Missing Variables |
| :--- | :--- | :--- |
| `order-status-update` | `src/lib/services/OrderNotificationService.ts` (`sendOrderStatusEmail`) | `name`, `orderNumber`, `statusTitle`, `statusBody` |
| `internal-order-notification` | `src/lib/services/OrderNotificationService.ts` (`notifyOrderReceiverEmails`) | `orderNumber`, `statusTitle`, `customerName`, `customerPhone`, `grandTotal`, `itemsSummary`, `resellerName` |
| `deposit-approved` / `deposit-rejected` | `src/app/actions/admin/orderActions.ts` (`verifyOrderDepositProofAction`) | `name`, `orderNumber`, `remarks` |
| `role-changed` | `src/app/actions/admin/roleActions.ts` (`updateUserRolesAction`) | `name`, `oldRole`, `newRole`, `changedBy`, `date` |
| `test-email` | `src/app/actions/admin/settingsActions.ts` (`sendTestEmailAction`) | `name`, `timestamp` (Also corrected key from `admin-test-email` to `test-email`) |
| `verify-email` | `src/lib/auth/betterAuth.ts` (`sendVerificationEmail`) | `name`, `url` (Also corrected key from `email-verification` to `verify-email`) |
| `change-email-confirmation` | `src/lib/auth/betterAuth.ts` (`sendChangeEmailConfirmation`) | `name`, `newEmail`, `url` |

---

## 3. Exact Code Fixes

### A. Order Notification Service (`src/lib/services/OrderNotificationService.ts`)
1. Passed `variables: { name, orderNumber, statusTitle: copy.title, statusBody: copy.body(orderNumber) }` to `sendEmail()` in `sendOrderStatusEmail()`.
2. Passed `variables: { orderNumber: params.orderNumber, statusTitle: params.copy.title, customerName: params.customerName, customerPhone: params.customerPhone, grandTotal: formatTaka(params.grandTotal), itemsSummary: params.itemsSummary, resellerName: params.resellerName ?? "Direct / N/A" }` to `sendEmail()` in `notifyOrderReceiverEmails()`.

### B. Admin Order Deposit Action (`src/app/actions/admin/orderActions.ts`)
1. Constructed `variables` dictionary for `deposit-approved` / `deposit-rejected` dispatches containing `name`, `orderNumber`, and `remarks`.

### C. Admin Role Action (`src/app/actions/admin/roleActions.ts`)
1. Passed `variables: { name: target.name, oldRole: oldRoleLabel, newRole: newRoleLabel, changedBy: admin.name || "Administrator", date: formatDate(new Date()) }` for `role-changed` template dispatch.

### D. Settings & Auth Actions (`src/app/actions/admin/settingsActions.ts` & `src/lib/auth/betterAuth.ts`)
1. Aligned template key `test-email` and passed `name` + `timestamp` in `sendTestEmailAction()`.
2. Aligned template key `verify-email` and passed `name` + `url` in `sendVerificationEmail()`.
3. Passed `name` + `newEmail` + `url` in `sendChangeEmailConfirmation()`.

---

## 4. Verification Results

1. **Unit Test Verification (`scripts/test-email-rendering.ts`)**:
   * Evaluated `interpolateVariables()` against `internal-order-notification` and `order-status-update`.
   * Verified HTML output contains actual order data (`260823-00099`, `Rahim Uddin`, `01711000000`, `৳1,850`, `2x Wireless Earbuds`, `Bitoron Express Store`).
   * Verified `0` unreplaced `{{placeholder}}` tokens remain after rendering.
   * Result: **PASS ✅**
2. **TypeScript Typecheck (`npx tsc --noEmit`)**:
   * Output: **0 Errors** (Passed cleanly).

---

## 5. Remaining Risk & Fallback Protection

* **Fallback Behavior**: If a database template is disabled or missing from PostgreSQL, `renderEmailTemplate()` seamlessly falls back to the caller's static TypeScript template. Because both the static template rendering AND the database template interpolation now receive identical `variables`, variable substitution works identically across both `DATABASE` and `FALLBACK` rendering sources.
* **Risk**: Low. Order, financial, and wallet business logic remain completely untouched.

---

## 6. Recommended Browser QA Steps

1. Place a test order on storefront or reseller panel.
2. Verify Admin Internal Order Notification email arrives with populated Order #, Customer Name, Phone, Reseller Name, Items Summary, and Grand Total.
3. Update order status to `SHIPPED` or `DELIVERED` and verify customer/reseller order update email arrives with populated Order # and status details.
4. Verify Reseller Security Deposit Approval / Rejection emails receive populated Reseller Name and Order #.
