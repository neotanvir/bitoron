"use client";

import { useMemo, useState } from "react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { statusTone, humanizeStatus } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { formatDate } from "@/lib/admin";
import {
  getAdminUsersAction,
  updateAdminUserAction,
  setUserStatusAction,
  type AdminUserRow,
} from "@/app/actions/admin/userActions";
import { useToast } from "@/components/ui/ToastProvider";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "SUSPENDED", label: "Suspended" },
];

interface EditDraft {
  name: string;
  email: string;
  phone: string;
}

interface UsersManagerProps {
  initialUsers?: AdminUserRow[];
}

export default function UsersManager({ initialUsers = [] }: UsersManagerProps) {
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const { success, error: toastError } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [draft, setDraft] = useState<EditDraft>({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<AdminUserRow | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  async function refreshUsers() {
    const res = await getAdminUsersAction();
    if (res.success) setUsers(res.users);
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (statusFilter && user.status !== statusFilter) return false;
      if (query) {
        const haystack = `${user.name} ${user.email} ${user.phone ?? ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [users, search, statusFilter]);

  function openEdit(user: AdminUserRow) {
    setDraft({ name: user.name, email: user.email ?? "", phone: user.phone ?? "" });
    setErrors({});
    setEditing(user);
  }

  function closeModal() {
    if (saving) return;
    setEditing(null);
  }

  function patch(update: Partial<EditDraft>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  async function save() {
    if (!editing) return;
    const nextErrors: typeof errors = {};
    if (!draft.name.trim()) nextErrors.name = "Name is required";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    const result = await updateAdminUserAction({
      userId: editing.id,
      name: draft.name,
      email: draft.email || null,
      phone: draft.phone,
    });
    setSaving(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to update user.");
      return;
    }
    success("User updated successfully");
    await refreshUsers();
    setEditing(null);
  }

  async function confirmStatusChange() {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    setUpdatingStatus(true);
    const result = await setUserStatusAction(statusTarget.id, nextStatus);
    setUpdatingStatus(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to update user status.");
      setStatusTarget(null);
      return;
    }
    success(
      nextStatus === "SUSPENDED"
        ? `${statusTarget.name} suspended and signed out of all sessions`
        : `${statusTarget.name} reactivated`,
    );
    await refreshUsers();
    setStatusTarget(null);
  }

  const columns: Column<AdminUserRow>[] = [
    {
      header: "User",
      cell: (user) => (
        <div>
          <p className="font-medium text-ink-900">{user.name}</p>
          <p className="text-xs text-ink-400">{user.email}</p>
        </div>
      ),
    },
    { header: "Phone", hideOnMobile: true, cell: (user) => user.phone || "—" },
    {
      header: "Role",
      hideOnMobile: true,
      cell: (user) => <Badge tone="blue">{humanizeStatus(user.role)}</Badge>,
    },
    { header: "Joined", hideOnMobile: true, cell: (user) => formatDate(new Date(user.createdAt)) },
    {
      header: "Status",
      cell: (user) => <Badge tone={statusTone(user.status)}>{humanizeStatus(user.status)}</Badge>,
    },
    {
      header: "",
      align: "right",
      cell: (user) => (
        <ActionMenu
          items={[
            { label: "Edit", onSelect: () => openEdit(user) },
            {
              label: user.status === "SUSPENDED" ? "Reactivate" : "Suspend",
              danger: user.status !== "SUSPENDED",
              onSelect: () => setStatusTarget(user),
            },
            {
              label: "Delete",
              danger: true,
              disabled: user.status === "SUSPENDED",
              onSelect: () => setStatusTarget(user),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search users…"
          aria-label="Search users"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(user) => user.id}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your search or filters."
      />

      <Modal
        open={editing !== null}
        onClose={closeModal}
        title="Edit user"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label="Name"
            required
            value={draft.name}
            onChange={(name) => patch({ name })}
            error={errors.name}
            autoFocus
          />
          <TextField
            label="Email"
            type="email"
            value={draft.email}
            onChange={(email) => patch({ email })}
            error={errors.email}
          />
          <TextField
            label="Phone"
            type="tel"
            value={draft.phone}
            onChange={(phone) => patch({ phone })}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={statusTarget !== null}
        title={
          statusTarget
            ? statusTarget.status === "SUSPENDED"
              ? `Reactivate "${statusTarget.name}"?`
              : `Suspend "${statusTarget.name}"?`
            : ""
        }
        description={
          statusTarget?.status === "SUSPENDED"
            ? "This restores account access."
            : "This suspends the account and signs it out of every active session. Accounts are never deleted from the database — this can be reversed at any time."
        }
        confirmLabel={updatingStatus ? "Working…" : statusTarget?.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
        danger={statusTarget?.status !== "SUSPENDED"}
        onConfirm={confirmStatusChange}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
