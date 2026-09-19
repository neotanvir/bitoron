import assert from "node:assert";
import type { PrismaClient } from "@prisma/client";
import { RESTORE_REQUEST_ALERT_SKIP_REASONS, sendRestoreRequestAlert, type MailMessage } from "./notifications";

/**
 * sendRestoreRequestAlert delivery semantics: best-effort, every recipient
 * attempted even when one fails, the requester never alerted, and the
 * skipped cases reported with fixed, non-identifying reasons.
 */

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

  console.log("  Restore request alert delivery: all tests passed.\n");
}

if (require.main === module) {
  runRestoreRequestAlertTests().catch((err) => {
    console.error("❌ RESTORE REQUEST ALERT TEST FAILED:", err);
    process.exit(1);
  });
}
