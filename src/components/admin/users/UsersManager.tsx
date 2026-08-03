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
import type { AdminUserRow } from "@/app/actions/admin/userActions";
import type { UserRole, UserStatus, UserInput } from "@/lib/admin/store";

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

interface UsersManagerProps {
  initialUsers?: AdminUserRow[];
}

export default function UsersManager({ initialUsers = [] }: UsersManagerProps) {
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<UserInput>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);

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

  const modalOpen = creating || editing !== null;

  function openCreate() {
    setDraft(EMPTY);
    setErrors({});
    setCreating(true);
    setEditing(null);
  }

  function openEdit(user: AdminUserRow) {
    setDraft({
      name: user.name,
      email: user.email ?? "",
      phone: user.phone ?? "",
      status: user.status as UserStatus,
      role: user.role as UserRole,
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

    // TODO: Wire to a real updateAdminUserAction / createAdminUserAction (Phase 3.2.3)
    if (editing) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editing.id
            ? { ...u, name: draft.name, email: draft.email, phone: draft.phone, status: draft.status, role: draft.role }
            : u,
        ),
      );
    }
    closeModal();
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
              // TODO: Wire to real setUserStatusAction (Phase 3.2.3)
              onSelect: () => {
                setUsers((prev) =>
                  prev.map((u) =>
                    u.id === user.id
                      ? { ...u, status: user.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED" }
                      : u,
                  ),
                );
              },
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
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : ""}
        description="This will permanently remove the user account."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteTarget) {
            // TODO: Wire to real deleteAdminUserAction (Phase 3.2.3)
            setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
