import assert from "node:assert";
import type { PrismaClient } from "@prisma/client";
import { RESTORE_REQUEST_ALERT_SKIP_REASONS, resolveAlertRecipients, sendBackupAlert, sendRestoreRequestAlert, type MailMessage } from "./notifications";

/**
 * sendRestoreRequestAlert delivery semantics: best-effort, every recipient
 * attempted even when one fails, the requester never alerted, and the
 * skipped cases reported with fixed, non-identifying reasons. Also the
 * SUPER_ADMIN fallback used for backup/restore outcome alerts when
 * BACKUP_ALERT_EMAILS is unset.
 */

/** Honours the `user.status` filter of the query, like the database would. */
function statusAwarePrisma(admins: Array<{ email: string; status: string }>, calls: { findMany: number }): PrismaClient {
  return {
    userRole: {
      findMany: async (args: { where?: { user?: { status?: string } } }) => {
        calls.findMany++;
        const wanted = args.where?.user?.status;
        return admins.filter((a) => !wanted || a.status === wanted).map((a) => ({ user: { email: a.email, status: a.status } }));
      },
    },
    systemSetting: { findUnique: async () => null, upsert: async () => null },
  } as unknown as PrismaClient;
}

function fakePrisma(adminEmails: string[], calls: { findMany: number }): PrismaClient {
  return {
    userRole: {
      findMany: async () => {
        calls.findMany++;
        return adminEmails.map((email) => ({ user: { email } }));
      },
    },
  } as unknown as PrismaClient;
}

const info = {
  requestId: "req_test_1",
  requesterEmail: "Requester@Example.com",
  backupTimestampId: "bk_20260919T114621Z_2f305d6cdaf2",
  ipAddress: "203.0.113.10",
  userAgent: "test-agent",
};
const now = () => new Date("2026-09-19T12:00:00Z");

export async function runRestoreRequestAlertTests() {
  console.log("=== RESTORE REQUEST ALERT DELIVERY TESTS ===");

  // 1. Three recipients, one fails: all attempted, counts exact, requester excluded.
  {
    const calls = { findMany: 0 };
    const attempted: MailMessage[] = [];
    const result = await sendRestoreRequestAlert(
      {
        prisma: fakePrisma(["requester@example.com", "b@example.com", "c@example.com"], calls),
        env: { BACKUP_ALERT_EMAILS: "owner@example.com" },
        now,
        mailer: async (m) => {
          attempted.push(m);
          return m.to === "b@example.com" ? { success: false, error: "550 rejected" } : { success: true };
        },
      },
      info,
    );
    assert.deepStrictEqual(result, { sent: 2, failed: 1 }, "2 delivered, 1 failed, nothing skipped");
    assert.deepStrictEqual(attempted.map((m) => m.to), ["owner@example.com", "b@example.com", "c@example.com"], "every recipient attempted, including after the failure");
    assert.ok(!attempted.some((m) => m.to.toLowerCase() === "requester@example.com"), "requester (case-insensitive) is never alerted");
    for (const m of attempted) {
      assert.strictEqual(m.template, "restore-request-alert");
      assert.strictEqual(m.relatedId, info.requestId);
    }
    console.log("  ✅ PASS: 1. one failing recipient does not stop delivery to the others; counts 2 sent / 1 failed; requester excluded");
  }

  // 2. Requester is the only candidate (also listed in BACKUP_ALERT_EMAILS): skipped, nothing sent.
  {
    const calls = { findMany: 0 };
    let mailed = 0;
    const result = await sendRestoreRequestAlert(
      {
        prisma: fakePrisma(["requester@example.com"], calls),
        env: { BACKUP_ALERT_EMAILS: "REQUESTER@example.com" },
        now,
        mailer: async () => {
          mailed++;
          return { success: true };
        },
      },
      info,
    );
    assert.deepStrictEqual(result, { sent: 0, failed: 0, skipped: "no other recipients" });
    assert.strictEqual(mailed, 0, "no email attempted when only the requester qualifies");
    console.log("  ✅ PASS: 2. no recipient other than the requester → skipped 'no other recipients', nothing sent");
  }

  // 3. No mailer configured: skipped before any lookup.
  {
    const calls = { findMany: 0 };
    const result = await sendRestoreRequestAlert({ prisma: fakePrisma(["b@example.com"], calls), env: {}, now, mailer: null }, info);
    assert.deepStrictEqual(result, { sent: 0, failed: 0, skipped: "no mailer" });
    assert.strictEqual(calls.findMany, 0, "no recipient lookup without a mailer");
    console.log("  ✅ PASS: 3. no mailer → skipped 'no mailer', no recipient lookup");
  }

  // 4. Every skip reason is a fixed, non-identifying string (these are persisted in the authorization trail).
  {
    for (const r of RESTORE_REQUEST_ALERT_SKIP_REASONS) assert.ok(/^[a-z ]+$/.test(r), `skip reason "${r}" is a plain fixed phrase`);
    console.log("  ✅ PASS: 4. skip reasons are fixed phrases with no identifying data");
  }

  // 5. Outcome-alert fallback (BACKUP_ALERT_EMAILS unset): only ACTIVE SUPER_ADMINs, phone sentinels excluded.
  {
    const calls = { findMany: 0 };
    const recipients = await resolveAlertRecipients(
      statusAwarePrisma(
        [
          { email: "owner@example.com", status: "ACTIVE" },
          { email: "suspended@example.com", status: "SUSPENDED" },
          { email: "inactive@example.com", status: "INACTIVE" },
          { email: "8801700000000@phone.bitoron.bd", status: "ACTIVE" },
        ],
        calls,
      ),
      {},
    );
    assert.deepStrictEqual(recipients, ["owner@example.com"], "suspended/inactive SUPER_ADMINs and phone sentinels never receive alerts");
    console.log("  ✅ PASS: 5. SUPER_ADMIN alert fallback reaches only ACTIVE admins with a real address");
  }

  // 6. Configured BACKUP_ALERT_EMAILS replaces the fallback (no SUPER_ADMIN lookup).
  {
    const calls = { findMany: 0 };
    const recipients = await resolveAlertRecipients(statusAwarePrisma([{ email: "owner@example.com", status: "ACTIVE" }], calls), {
      BACKUP_ALERT_EMAILS: "ops@example.com, ops@example.com, not-an-address",
    });
    assert.deepStrictEqual(recipients, ["ops@example.com"], "configured list is de-duplicated and validated");
    assert.strictEqual(calls.findMany, 0, "no SUPER_ADMIN lookup when BACKUP_ALERT_EMAILS is configured");
    console.log("  ✅ PASS: 6. BACKUP_ALERT_EMAILS, when configured, replaces the SUPER_ADMIN fallback");
  }

  // 7. A failing or throwing mailer never throws out of an outcome alert (the restore outcome is already recorded).
  {
    const calls = { findMany: 0 };
    const deps = { prisma: statusAwarePrisma([{ email: "owner@example.com", status: "ACTIVE" }], calls), env: {}, now };
    const failed = await sendBackupAlert({ ...deps, mailer: async () => ({ success: false, error: "550 rejected" }) }, { kind: "RESTORE_COMPLETED", subject: "s", lines: ["l"] });
    assert.deepStrictEqual(failed, { sent: 0 }, "failed delivery is reported, not thrown");
    const thrown = await sendBackupAlert(
      {
        ...deps,
        mailer: async () => {
          throw new Error("smtp crashed");
        },
      },
      { kind: "RESTORE_FAILED", subject: "s", lines: ["l"] },
    );
    assert.deepStrictEqual(thrown, { sent: 0, skipped: "alert error" }, "a throwing mailer is contained");
    console.log("  ✅ PASS: 7. outcome-alert delivery failures are contained and never propagate");
  }

  console.log("  Restore request alert delivery: all tests passed.\n");
}

if (require.main === module) {
  runRestoreRequestAlertTests().catch((err) => {
    console.error("❌ RESTORE REQUEST ALERT TEST FAILED:", err);
    process.exit(1);
  });
}
