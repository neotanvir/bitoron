import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface RoleChangedTemplateParams {
  name: string;
  oldRole: string;
  newRole: string;
  changedBy: string;
  date: string;
}

export function roleChangedTemplate({
  name,
  oldRole,
  newRole,
  changedBy,
  date,
}: RoleChangedTemplateParams): RenderedEmail {
  const subject = "Your Bitoron account role has been updated";
  const safeName = escapeHtml(name || "there");
  const safeOldRole = escapeHtml(oldRole);
  const safeNewRole = escapeHtml(newRole);
  const safeChangedBy = escapeHtml(changedBy);
  const safeDate = escapeHtml(date);

  const html = emailLayout({
    previewText: `Your Bitoron account role was changed to ${safeNewRole}`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Account Role Updated</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">Your account access role on Bitoron.bd has been updated by an administrator.</p>
      <div style="margin:0 0 20px;padding:16px;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;">
        <p style="margin:0 0 8px;font-size:14px;"><strong>Previous Role:</strong> ${safeOldRole}</p>
        <p style="margin:0 0 8px;font-size:14px;"><strong>New Role:</strong> <span style="color:#2563eb;font-weight:700;">${safeNewRole}</span></p>
        <p style="margin:0 0 8px;font-size:14px;"><strong>Updated By:</strong> ${safeChangedBy}</p>
        <p style="margin:0;font-size:14px;"><strong>Date:</strong> ${safeDate}</p>
      </div>
      <p style="margin:0;color:#6b7280;font-size:13px;">This change takes effect immediately. For security, you have been signed out of all active sessions across your devices. Please log in again to continue.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    "Your account access role on Bitoron.bd has been updated by an administrator.",
    "",
    `Previous Role: ${oldRole}`,
    `New Role: ${newRole}`,
    `Updated By: ${changedBy}`,
    `Date: ${date}`,
    "",
    "This change takes effect immediately. For security, you have been signed out of all active sessions across your devices. Please log in again to continue.",
  ].join("\n");

  return { subject, html, text };
}
