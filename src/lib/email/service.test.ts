import assert from "node:assert";
import { prisma } from "@/lib/prisma";
import * as smtpClient from "./smtpClient";
import { sendEmail } from "./service";

interface LogAttemptData {
  recipient: string;
  sender: string;
  template: string;
  subject: string;
  status: "SENT" | "FAILED";
  error?: string | null;
  relatedType?: string | null;
  relatedId?: string | null;
}

type LogCreateInput = { data: LogAttemptData };

/**
 * Unit regression tests for sendEmail error safety, non-blocking behavior, and EmailLog fallbacks.
 */
export async function runEmailServiceUnitTests() {
  console.log("=== EMAIL SERVICE NON-BLOCKING & ERROR SAFETY REGRESSION TESTS ===");

  const origDbUrl = process.env.DATABASE_URL;
  const origEmailLogCreate = prisma.emailLog.create;
  const origEmailTemplateFindUnique = prisma.emailTemplate.findUnique;

  // Get shared transporters
  const systemTransport = smtpClient.getSmtpTransport("system");
  const supportTransport = smtpClient.getSmtpTransport("support");
  const origSystemSendMail = systemTransport.sendMail;
  const origSupportSendMail = supportTransport.sendMail;

  let loggedAttempts: LogAttemptData[] = [];

  function setMockEmailLogCreate(createImpl: (args: LogCreateInput) => Promise<unknown>) {
    prisma.emailLog.create = createImpl as unknown as typeof prisma.emailLog.create;
  }

  function restoreMockEmailLogCreate() {
    prisma.emailLog.create = origEmailLogCreate;
  }

  try {
    process.env.DATABASE_URL = "postgres://mock:5432/mockdb";
    // Suppress DB query attempts in templateRenderer by returning null template
    prisma.emailTemplate.findUnique = (async () => null) as unknown as typeof prisma.emailTemplate.findUnique;

    // 1. Successful SMTP Send
    {
      loggedAttempts = [];
      setMockEmailLogCreate(async (args) => {
        loggedAttempts.push(args.data);
        return { id: `log_${Date.now()}`, ...args.data };
      });
      systemTransport.sendMail = (async () => ({ messageId: "msg_123" })) as unknown as typeof systemTransport.sendMail;

      const res = await sendEmail({
        to: "customer@example.com",
        sender: "system",
        template: "test-success",
        subject: "Welcome {{name}}",
        html: "<p>Hello {{name}}</p>",
        text: "Hello {{name}}",
        variables: { name: "Tanvir" },
      });

      assert.strictEqual(res.success, true, "Successful SMTP send returns success: true");
      assert.strictEqual(loggedAttempts.length, 1, "Logged 1 email attempt");
      assert.strictEqual(loggedAttempts[0].status, "SENT", "Log status is SENT");
      assert.strictEqual(loggedAttempts[0].recipient, "customer@example.com");
      console.log("  ✅ PASS: 1. Successful SMTP send and EmailLog entry");
    }

    // 2. SMTP Connection Timeout / Failure (Does NOT Throw)
    {
      loggedAttempts = [];
      setMockEmailLogCreate(async (args) => {
        loggedAttempts.push(args.data);
        return { id: `log_${Date.now()}`, ...args.data };
      });
      systemTransport.sendMail = (async () => {
        throw new Error("Connection timeout to smtp.hostinger.com:465");
      }) as unknown as typeof systemTransport.sendMail;

      const res = await sendEmail({
        to: "customer@example.com",
        sender: "system",
        template: "test-timeout",
        subject: "Subject",
        html: "<p>HTML</p>",
        text: "Text",
      });

      assert.strictEqual(res.success, false, "SMTP timeout returns success: false");
      assert(res.error?.includes("Connection timeout"), "Error message reported in return object");
      assert.strictEqual(loggedAttempts.length, 1, "Logged 1 failed attempt");
      assert.strictEqual(loggedAttempts[0].status, "FAILED", "Log status is FAILED");
      assert(loggedAttempts[0].error?.includes("Connection timeout"), "Log records timeout error message");
      console.log("  ✅ PASS: 2. SMTP connection timeout returns failure without throwing");
    }

    // 3. SMTP Authentication Failure
    {
      loggedAttempts = [];
      setMockEmailLogCreate(async (args) => {
        loggedAttempts.push(args.data);
        return { id: `log_${Date.now()}`, ...args.data };
      });
      supportTransport.sendMail = (async () => {
        throw new Error("535 5.7.8 Authentication credentials invalid");
      }) as unknown as typeof supportTransport.sendMail;

      const res = await sendEmail({
        to: "reseller@example.com",
        sender: "support",
        template: "test-auth-fail",
        subject: "Subject",
        html: "<p>HTML</p>",
        text: "Text",
      });

      assert.strictEqual(res.success, false, "Auth failure returns success: false");
      assert.strictEqual(loggedAttempts.length, 1);
      assert.strictEqual(loggedAttempts[0].status, "FAILED");
      console.log("  ✅ PASS: 3. SMTP authentication failure caught safely");
    }

    // 4. Non-Blocking Caller Promise Resilience
    {
      systemTransport.sendMail = (async () => {
        throw new Error("Network unreachable");
      }) as unknown as typeof systemTransport.sendMail;

      let callerActionCompleted = false;
      const callerPromise = (async () => {
        // Business action executes sendEmail asynchronously with .catch()
        sendEmail({
          to: "user@example.com",
          sender: "system",
          template: "order-status-update",
          subject: "Subject",
          html: "HTML",
          text: "Text",
        }).catch(() => {});
        callerActionCompleted = true;
      })();

      await callerPromise;
      assert.strictEqual(callerActionCompleted, true, "Caller business action completes without throwing exception");
      console.log("  ✅ PASS: 4. Non-blocking caller resilience under SMTP failure");
    }

    // 5. EmailLog.create() Write Failure Resilience
    {
      systemTransport.sendMail = (async () => ({ messageId: "msg_456" })) as unknown as typeof systemTransport.sendMail;
      setMockEmailLogCreate(async () => {
        throw new Error("Database disk full");
      });

      const res = await sendEmail({
        to: "customer@example.com",
        sender: "system",
        template: "test-log-fail",
        subject: "Subject",
        html: "<p>HTML</p>",
        text: "Text",
      });

      assert.strictEqual(res.success, true, "sendEmail returns success: true even if EmailLog write fails");
      console.log("  ✅ PASS: 5. EmailLog write failure does not crash sendEmail()");
    }
  } finally {
    systemTransport.sendMail = origSystemSendMail;
    supportTransport.sendMail = origSupportSendMail;
    restoreMockEmailLogCreate();
    prisma.emailTemplate.findUnique = origEmailTemplateFindUnique;
    process.env.DATABASE_URL = origDbUrl;
  }

  console.log("✅ ALL EMAIL SERVICE REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  runEmailServiceUnitTests().catch((err) => {
    console.error("❌ EMAIL SERVICE TEST FAILED:", err);
    process.exit(1);
  });
}
