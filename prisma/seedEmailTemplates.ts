import type { PrismaClient } from "@prisma/client";
import { passwordResetTemplate } from "../src/lib/email/templates/passwordReset";
import { verifyEmailTemplate } from "../src/lib/email/templates/verifyEmail";
import { orderStatusUpdateTemplate } from "../src/lib/email/templates/orderStatusUpdate";
import { internalOrderNotificationTemplate } from "../src/lib/email/templates/internalOrderNotification";
import { depositApprovedTemplate } from "../src/lib/email/templates/depositApproved";
import { depositRejectedTemplate } from "../src/lib/email/templates/depositRejected";
import { roleChangedTemplate } from "../src/lib/email/templates/roleChanged";
import { testEmailTemplate } from "../src/lib/email/templates/testEmail";

export async function seedEmailTemplates(prisma: PrismaClient) {
  console.log("=== BTR-038.1 SEED EMAIL TEMPLATES START ===");

  // Render static defaults as initial baseline content
  const pwd = passwordResetTemplate({ name: "{{name}}", url: "{{url}}" });
  const ver = verifyEmailTemplate({ name: "{{name}}", url: "{{url}}" });
  const ord = orderStatusUpdateTemplate({
    name: "{{name}}",
    orderNumber: "{{orderNumber}}",
    statusTitle: "{{statusTitle}}",
    statusBody: "{{statusBody}}",
  });
  const intOrd = internalOrderNotificationTemplate({
    orderNumber: "{{orderNumber}}",
    statusTitle: "{{statusTitle}}",
    customerName: "{{customerName}}",
    customerPhone: "{{customerPhone}}",
    grandTotal: "{{grandTotal}}",
    itemsSummary: "{{itemsSummary}}",
    resellerName: "{{resellerName}}",
  });
  const depApp = depositApprovedTemplate({ name: "{{name}}", orderNumber: "{{orderNumber}}" });
  const depRej = depositRejectedTemplate({
    name: "{{name}}",
    orderNumber: "{{orderNumber}}",
    remarks: "{{remarks}}",
  });
  const roleChg = roleChangedTemplate({
    name: "{{name}}",
    oldRole: "{{oldRole}}",
    newRole: "{{newRole}}",
    changedBy: "{{changedBy}}",
    date: "{{date}}",
  });
  const testTmpl = testEmailTemplate({ triggeredByName: "{{name}}" });

  const templates = [
    {
      key: "password-reset",
      name: "Password Reset Request",
      category: "AUTH",
      isSystem: true,
      subject: pwd.subject,
      htmlBody: pwd.html,
      textBody: pwd.text,
      variables: ["name", "url"],
    },
    {
      key: "verify-email",
      name: "Email Verification",
      category: "AUTH",
      isSystem: true,
      subject: ver.subject,
      htmlBody: ver.html,
      textBody: ver.text,
      variables: ["name", "url"],
    },
    {
      key: "order-status-update",
      name: "Order Status Update",
      category: "TRANSACTIONAL",
      isSystem: true,
      subject: ord.subject,
      htmlBody: ord.html,
      textBody: ord.text,
      variables: ["name", "orderNumber", "statusTitle", "statusBody"],
    },
    {
      key: "internal-order-notification",
      name: "Admin Internal Order Notification",
      category: "ADMIN",
      isSystem: true,
      subject: intOrd.subject,
      htmlBody: intOrd.html,
      textBody: intOrd.text,
      variables: ["orderNumber", "statusTitle", "customerName", "customerPhone", "grandTotal", "itemsSummary", "resellerName"],
    },
    {
      key: "deposit-approved",
      name: "Reseller Security Deposit Approved",
      category: "TRANSACTIONAL",
      isSystem: true,
      subject: depApp.subject,
      htmlBody: depApp.html,
      textBody: depApp.text,
      variables: ["name", "orderNumber"],
    },
    {
      key: "deposit-rejected",
      name: "Reseller Security Deposit Rejected",
      category: "TRANSACTIONAL",
      isSystem: true,
      subject: depRej.subject,
      htmlBody: depRej.html,
      textBody: depRej.text,
      variables: ["name", "orderNumber", "remarks"],
    },
    {
      key: "role-changed",
      name: "Account Role Changed",
      category: "ACCOUNT",
      isSystem: true,
      subject: roleChg.subject,
      htmlBody: roleChg.html,
      textBody: roleChg.text,
      variables: ["name", "oldRole", "newRole", "changedBy", "date"],
    },
    {
      key: "test-email",
      name: "Admin Test Email Dispatch",
      category: "ADMIN",
      isSystem: false,
      subject: testTmpl.subject,
      htmlBody: testTmpl.html,
      textBody: testTmpl.text,
      variables: ["name", "timestamp"],
    },
  ];

  for (const t of templates) {
    await prisma.emailTemplate.upsert({
      where: { key: t.key },
      update: {
        name: t.name,
        category: t.category,
        isSystem: t.isSystem,
        variables: t.variables,
      },
      create: {
        key: t.key,
        name: t.name,
        category: t.category,
        isSystem: t.isSystem,
        subject: t.subject,
        htmlBody: t.htmlBody,
        textBody: t.textBody,
        variables: t.variables,
        isActive: true,
      },
    });
    console.log(`   - Upserted EmailTemplate '${t.key}' (${t.name})`);
  }

  console.log("=== BTR-038.1 SEED EMAIL TEMPLATES END ===");
}

if (require.main === module) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  seedEmailTemplates(prisma)
    .then(() => {
      console.log("Email templates seeded successfully.");
    })
    .catch((e: unknown) => {
      console.error("Email templates seed error:", e);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
