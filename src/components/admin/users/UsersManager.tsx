"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { statusTone, humanizeStatus } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import { TextField, SelectField } from "@/components/admin/form";
import { formatDate } from "@/lib/admin";
import { useAdminService, useUsers } from "@/lib/admin/store";
import type { AdminUser, UserInput, UserRole, UserStatus } from "@/lib/admin/store";

const STATUS_OPTIONS: { value: UserStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "SUSPENDED", label: "Suspended" },
];

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "SUPER_ADMIN", label: "Super Admin" },
  { value: "ADMIN", label: "Admin" },
  { value: "MANAGER", label: "Manager" },
  { value: "RESELLER", label: "Reseller" },
  { value: "CUSTOMER", label: "Customer" },
];

const EMPTY: UserInput = {
  name: "",
  email: "",
  phone: "",
  status: "ACTIVE",
  role: "CUSTOMER",
};

export default function UsersManager() {
  const users = useUsers();
  const service = useAdminService();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<UserInput>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (statusFilter && user.status !== statusFilter) return false;
      if (query) {
        const haystack = `${user.name} ${user.email} ${user.phone}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [users, search, statusFilter]);

  const modalOpen = creating || editing !== null;

  function openCreate() {
    setDraft(EMPTY);
    setErrors({});
    setCreating(true);
    setEditing(null);
  }

  function openEdit(user: AdminUser) {
    setDraft({
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      role: user.role,
    });
    setErrors({});
    setEditing(user);
    setCreating(false);
  }

  function closeModal() {
    setCreating(false);
    setEditing(null);
  }

  function patch(update: Partial<UserInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function save() {
    const nextErrors: typeof errors = {};
    if (!draft.name.trim()) nextErrors.name = "Name is required";
    if (!draft.email.trim()) nextErrors.email = "Email is required";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (editing) service.users.update(editing.id, draft);
    else service.users.create(draft);
    closeModal();
  }

  const columns: Column<AdminUser>[] = [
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
            user.status === "SUSPENDED"
              ? { label: "Reactivate", onSelect: () => service.users.setStatus(user.id, "ACTIVE") }
              : {
                  label: "Suspend",
                  danger: true,
                  onSelect: () => service.users.setStatus(user.id, "SUSPENDED"),
                },
            { label: "Delete", danger: true, onSelect: () => setDeleteTarget(user) },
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
        <div className="flex items-center gap-2">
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
          <button
            type="button"
            onClick={openCreate}
            className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add User
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(user) => user.id}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your search or filters."
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit user" : "Add user"}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create user"}</Button>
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
            required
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
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Role"
              value={draft.role}
              onChange={(role) => patch({ role: role as UserRole })}
              options={ROLE_OPTIONS}
            />
            <SelectField
              label="Status"
              value={draft.status}
              onChange={(status) => patch({ status: status as UserStatus })}
              options={STATUS_OPTIONS}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete “${deleteTarget.name}”?` : ""}
        description="This permanently removes the user account from the mock data."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteTarget) service.users.remove(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
