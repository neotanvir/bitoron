"use client";

import { useEffect, useState } from "react";
import { Send, Eye, Edit3, ShieldAlert } from "lucide-react";
import Modal from "@/components/admin/Modal";
import Badge from "@/components/admin/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import {
  updateEmailTemplateAction,
  sendTestEmailTemplateAction,
  type EmailTemplateRow,
} from "@/app/actions/admin/emailTemplateActions";
import { interpolateVariables } from "@/lib/email/templateRenderer";

const SAMPLE_DATA: Record<string, string> = {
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
  timestamp: "2026-08-22 04:00 AM",
};

interface EmailTemplateEditorModalProps {
  open: boolean;
  template: EmailTemplateRow | null;
  isSuperAdmin: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EmailTemplateEditorModal({
  open,
  template,
  isSuperAdmin,
  onClose,
  onSuccess,
}: EmailTemplateEditorModalProps) {
  const { success, error: toastError } = useToast();
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");

  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [textBody, setTextBody] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    if (template) {
      setSubject(template.subject);
      setHtmlBody(template.htmlBody);
      setTextBody(template.textBody);
      setIsActive(template.isActive);
    }
  }, [template]);

  if (!template) return null;

  function insertVariable(variableName: string) {
    const token = `{{${variableName}}}`;
    setHtmlBody((prev) => `${prev} ${token}`);
  }

  async function handleSave() {
    if (!template) return;
    if (!isSuperAdmin) {
      toastError("Only a SUPER_ADMIN can save template modifications.");
      return;
    }
    if (!subject.trim() || !htmlBody.trim()) {
      toastError("Subject line and HTML body content are required.");
      return;
    }

    setSaving(true);
    const res = await updateEmailTemplateAction({
      id: template.id,
      subject: subject.trim(),
      htmlBody: htmlBody.trim(),
      textBody: textBody.trim(),
      isActive,
    });
    setSaving(false);

    if (!res.success) {
      toastError(res.error || "Failed to update template.");
      return;
    }

    success(`Template '${template.name}' saved successfully.`);
    onSuccess();
    onClose();
  }

  async function handleSendTest() {
    if (!template) return;
    if (!testEmail.trim() || !testEmail.includes("@")) {
      toastError("Enter a valid email address for test delivery.");
      return;
    }

    setSendingTest(true);
    const res = await sendTestEmailTemplateAction({
      templateKey: template.key,
      recipientEmail: testEmail.trim(),
      subject,
      htmlBody,
      textBody,
    });
    setSendingTest(false);

    if (!res.success) {
      toastError(res.error || "Test dispatch failed.");
      return;
    }

    success(`Test email sent to ${testEmail.trim()}`);
  }

  const previewSubject = interpolateVariables(subject, SAMPLE_DATA);
  const previewHtml = interpolateVariables(htmlBody, SAMPLE_DATA);

  return (
    <Modal open={open} onClose={onClose} title={`Edit Template — ${template.name}`} size="lg">
      <div className="flex flex-col gap-5">
        {/* Banner metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-ink-600">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink-900">Key:</span>
            <code className="rounded bg-white px-1.5 py-0.5 font-mono border border-gray-200 text-ink-800">
              {template.key}
            </code>
            {template.isSystem ? <Badge tone="amber">System Protected</Badge> : <Badge tone="gray">Custom</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink-900">Category:</span>
            <Badge tone="blue">{template.category}</Badge>
          </div>
        </div>

        {/* Access Warning if not SUPER_ADMIN */}
        {!isSuperAdmin && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldAlert className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>Read-Only View:</strong> As an Admin, you can preview and test templates, but saving modifications requires a <strong>SUPER_ADMIN</strong> role.
            </span>
          </div>
        )}

        {/* Tabs & Controls */}
        <div className="flex items-center justify-between border-b border-gray-200 pb-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === "edit" ? "bg-primary-600 text-white" : "text-ink-600 hover:bg-gray-100"
              }`}
            >
              <Edit3 className="size-3.5" /> Edit Template
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === "preview" ? "bg-primary-600 text-white" : "text-ink-600 hover:bg-gray-100"
              }`}
            >
              <Eye className="size-3.5" /> Live Preview
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink-800 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={!isSuperAdmin}
              className="size-4 rounded border-gray-300 text-primary-600 focus:ring-primary-600 disabled:opacity-50"
            />
            <span>Active Status</span>
          </label>
        </div>

        {/* Tab Content */}
        {activeTab === "edit" ? (
          <div className="flex flex-col gap-4">
            {/* Subject */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="template-subject" className="text-xs font-semibold text-ink-900">
                Subject Line <span className="text-accent-500">*</span>
              </label>
              <input
                id="template-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={!isSuperAdmin}
                className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:bg-gray-50"
              />
            </div>

            {/* Variable Tokens Helper */}
            {template.variables.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-lg border border-blue-100 bg-blue-50/50 p-2.5">
                <span className="text-xs font-semibold text-blue-900">Available Variables (Click to insert):</span>
                <div className="flex flex-wrap gap-1.5">
                  {template.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVariable(v)}
                      disabled={!isSuperAdmin}
                      className="rounded border border-blue-200 bg-white px-2 py-0.5 text-xs font-mono text-blue-800 hover:bg-blue-100 transition-colors disabled:opacity-50"
                    >
                      {`{{${v}}}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* HTML Body */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="template-html" className="text-xs font-semibold text-ink-900">
                HTML Body <span className="text-accent-500">*</span>
              </label>
              <textarea
                id="template-html"
                rows={10}
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                disabled={!isSuperAdmin}
                className="w-full rounded-lg border border-gray-200 p-3 font-mono text-xs text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:bg-gray-50"
              />
            </div>

            {/* Text Body */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="template-text" className="text-xs font-semibold text-ink-900">
                Plain Text Body
              </label>
              <textarea
                id="template-text"
                rows={4}
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                disabled={!isSuperAdmin}
                className="w-full rounded-lg border border-gray-200 p-3 font-mono text-xs text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:bg-gray-50"
              />
            </div>
          </div>
        ) : (
          /* Live Preview Tab */
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
              <p className="text-xs font-semibold text-ink-500">Rendered Subject:</p>
              <p className="text-sm font-bold text-ink-900">{previewSubject}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="mb-2 text-xs font-semibold text-ink-500 border-b pb-1">Rendered HTML Output:</p>
              <iframe
                title="Email Template Preview"
                srcDoc={previewHtml}
                className="w-full min-h-[350px] rounded border border-gray-100 bg-white"
              />
            </div>
          </div>
        )}

        {/* Send Test Email Drawer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Enter email for test dispatch..."
              className="h-9 w-64 rounded-lg border border-gray-200 px-3 text-xs text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
            <button
              type="button"
              onClick={handleSendTest}
              disabled={sendingTest}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              <Send className="size-3.5" />
              {sendingTest ? "Sending…" : "Send Test Email"}
            </button>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-gray-200 bg-white px-4 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50"
            >
              Close
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-9 rounded-lg bg-primary-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
