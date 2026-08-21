"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { sendEmail } from "@/lib/email/service";
import { interpolateVariables } from "@/lib/email/templateRenderer";

export interface EmailTemplateRow {
  id: string;
  key: string;
  name: string;
  category: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  variables: string[];
  isActive: boolean;
  isSystem: boolean;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Sample variables map for rendering test emails / live previews */
const SAMPLE_VARIABLES: Record<string, string> = {
  name: "Demo Customer",
  orderNumber: "BTR-2026-9901",
  statusLabel: "Processing",
  statusTitle: "Order Confirmed",
  statusBody: "Your order has been received and is currently being processed.",
  url: "https://bitoron.bd/reset-password?token=sample_demo_token_12345",
  source: "WEBSITE",
  total: "৳ 1,450.00",
  grandTotal: "৳ 1,450.00",
  customerName: "Demo Customer",
  customerPhone: "01700000000",
  itemsSummary: "2x 2026 Daily Planner & Diary",
  remarks: "Payment proof verified by finance team.",
  oldRole: "Customer",
  newRole: "Manager",
  changedBy: "Super Admin",
  date: "2026-08-22",
  timestamp: new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }),
};

/**
 * List all email templates for admin management.
 * Accessible by SUPER_ADMIN and ADMIN (read-only view). MANAGER is 403.
 */
export async function getEmailTemplatesAction(search?: string): Promise<{
  success: boolean;
  templates: EmailTemplateRow[];
  error?: string;
}> {
  try {
    await requireRole(["SUPER_ADMIN", "ADMIN"]);

    const query = search?.trim();
    const where = query
      ? {
          OR: [
            { key: { contains: query, mode: "insensitive" as const } },
            { name: { contains: query, mode: "insensitive" as const } },
            { category: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {};

    const templates = await prisma.emailTemplate.findMany({
      where,
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    });

    const rows: EmailTemplateRow[] = templates.map((t) => ({
      id: t.id,
      key: t.key,
      name: t.name,
      category: t.category,
      subject: t.subject,
      htmlBody: t.htmlBody,
      textBody: t.textBody,
      variables: Array.isArray(t.variables) ? (t.variables as string[]) : [],
      isActive: t.isActive,
      isSystem: t.isSystem,
      updatedBy: t.updatedBy,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }));

    return { success: true, templates: rows };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load email templates.";
    return { success: false, templates: [], error: message };
  }
}

/**
 * Updates an email template.
 * Restricted strictly to SUPER_ADMIN callers. ADMIN and MANAGER are blocked.
 */
export async function updateEmailTemplateAction(input: {
  id: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  isActive: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);

    if (!input.subject.trim()) {
      return { success: false, error: "Subject line is required." };
    }
    if (!input.htmlBody.trim()) {
      return { success: false, error: "HTML body content is required." };
    }

    const existing = await prisma.emailTemplate.findUnique({
      where: { id: input.id },
    });
    if (!existing) {
      return { success: false, error: "Template not found." };
    }

    await prisma.emailTemplate.update({
      where: { id: input.id },
      data: {
        subject: input.subject.trim(),
        htmlBody: input.htmlBody.trim(),
        textBody: input.textBody.trim(),
        isActive: input.isActive,
        updatedBy: admin.id,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "EMAIL_TEMPLATE_UPDATED",
        entityType: "EmailTemplate",
        entityId: existing.id,
        details: {
          key: existing.key,
          name: existing.name,
          isActive: input.isActive,
        },
      },
    });

    revalidatePath("/admin/settings/email-templates");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update email template.";
    return { success: false, error: message };
  }
}

/**
 * Sends a live test email using sample variables to test template rendering and SMTP delivery.
 * Accessible by SUPER_ADMIN and ADMIN callers.
 */
export async function sendTestEmailTemplateAction(input: {
  templateKey: string;
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  textBody: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["SUPER_ADMIN", "ADMIN"]);

    if (!input.recipientEmail.trim() || !input.recipientEmail.includes("@")) {
      return { success: false, error: "A valid recipient email address is required for test dispatch." };
    }

    const sampleSub = interpolateVariables(input.subject, SAMPLE_VARIABLES);
    const sampleHtml = interpolateVariables(input.htmlBody, SAMPLE_VARIABLES);
    const sampleText = interpolateVariables(input.textBody, SAMPLE_VARIABLES);

    const result = await sendEmail({
      to: input.recipientEmail.trim(),
      sender: "system",
      template: input.templateKey,
      subject: `[TEST] ${sampleSub}`,
      html: sampleHtml,
      text: sampleText,
      variables: SAMPLE_VARIABLES,
    });

    if (!result.success) {
      return { success: false, error: result.error || "SMTP dispatch failed." };
    }

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "TEST_EMAIL_SENT",
        entityType: "EmailTemplate",
        entityId: input.templateKey,
        details: {
          recipient: input.recipientEmail.trim(),
        },
      },
    });

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send test email.";
    return { success: false, error: message };
  }
}
