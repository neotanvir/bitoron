"use client";

import { useMemo, useState } from "react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Badge from "@/components/admin/Badge";
import { formatDate } from "@/lib/admin";
import EmailTemplateEditorModal from "./EmailTemplateEditorModal";
import {
  getEmailTemplatesAction,
  type EmailTemplateRow,
} from "@/app/actions/admin/emailTemplateActions";
import { useToast } from "@/components/ui/ToastProvider";

interface EmailTemplatesTableProps {
  initialTemplates: EmailTemplateRow[];
  currentRole: string;
}

export default function EmailTemplatesTable({
  initialTemplates,
  currentRole,
}: EmailTemplatesTableProps) {
  const [templates, setTemplates] = useState<EmailTemplateRow[]>(initialTemplates);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<EmailTemplateRow | null>(null);
  const { error: toastError } = useToast();

  const isSuperAdmin = currentRole === "SUPER_ADMIN";

  async function refreshTemplates() {
    const res = await getEmailTemplatesAction();
    if (res.success) {
      setTemplates(res.templates);
    } else {
      toastError(res.error || "Failed to refresh templates.");
    }
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return templates;
    return templates.filter((t) => {
      const haystack = `${t.name} ${t.key} ${t.category} ${t.subject}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [templates, search]);

  const columns: Column<EmailTemplateRow>[] = [
    {
      header: "Template",
      cell: (t) => (
        <div>
          <p className="font-semibold text-ink-900">{t.name}</p>
          <code className="text-xs font-mono text-ink-500">{t.key}</code>
        </div>
      ),
    },
    {
      header: "Category",
      cell: (t) => <Badge tone="blue">{t.category}</Badge>,
    },
    {
      header: "System Protected",
      cell: (t) =>
        t.isSystem ? (
          <Badge tone="amber">System</Badge>
        ) : (
          <Badge tone="gray">Custom</Badge>
        ),
    },
    {
      header: "Status",
      cell: (t) =>
        t.isActive ? (
          <Badge tone="green">Active</Badge>
        ) : (
          <Badge tone="red">Disabled</Badge>
        ),
    },
    {
      header: "Last Updated",
      cell: (t) => (
        <span className="text-xs text-ink-500">{formatDate(new Date(t.updatedAt))}</span>
      ),
    },
    {
      header: "Actions",
      align: "right",
      cell: (t) => (
        <button
          type="button"
          onClick={() => setEditing(t)}
          className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50"
        >
          {isSuperAdmin ? "Edit" : "View"}
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search templates by name, key, or category…"
          aria-label="Search email templates"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-80"
        />
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(t) => t.id}
        emptyTitle="No email templates found"
        emptyDescription="Try adjusting your search query."
      />

      <EmailTemplateEditorModal
        open={editing !== null}
        template={editing}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setEditing(null)}
        onSuccess={refreshTemplates}
      />
    </div>
  );
}
