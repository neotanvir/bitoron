"use client";

import { useMemo, useState } from "react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { statusTone, humanizeStatus } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import { TextField, SelectField } from "@/components/admin/form";
import { formatDate } from "@/lib/admin";
import { ROLE_LABELS, ROLE_VALUES, canManageUser, type Role } from "@/lib/admin/rbac";
import {
  getAdminUsersAction,
  updateAdminUserAction,
  setUserStatusAction,
  getAdminUserDetailAction,
  createAdminUserAction,
  revokeUserSessionsAction,
  triggerPasswordResetAction,
  type AdminUserRow,
  type AdminUserDetail,
} from "@/app/actions/admin/userActions";
import { changeUserRoleAction } from "@/app/actions/admin/roleActions";
import { useToast } from "@/components/ui/ToastProvider";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "SUSPENDED", label: "Suspended" },
];

interface EditDraft {
  name: string;
  email: string;
  phone: string;
}

interface CreateDraft {
  name: string;
  phone: string;
  email: string;
  role: Role;
}

interface AdminUsersPortalProps {
  initialUsers?: AdminUserRow[];
  viewerId: string;
  viewerRoles: string[];
}

export default function AdminUsersPortal({ initialUsers = [], viewerId, viewerRoles }: AdminUsersPortalProps) {
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const { success, error: toastError } = useToast();

  const viewerIsSuperAdmin = viewerRoles.includes("SUPER_ADMIN");
  const viewerCanAssignRoles = viewerIsSuperAdmin || viewerRoles.includes("ADMIN");
  const viewerCanCreate = viewerCanAssignRoles;
  const assignableRoles = ROLE_VALUES.filter((r) => viewerIsSuperAdmin || r !== "SUPER_ADMIN");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [draft, setDraft] = useState<EditDraft>({ name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);

  const [creating, setCreating] = useState(false);
  const [createDraft, setCreateDraft] = useState<CreateDraft>({ name: "", phone: "", email: "", role: "CUSTOMER" });
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSaving, setCreateSaving] = useState(false);

  const [statusTarget, setStatusTarget] = useState<AdminUserRow | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [sessionsTarget, setSessionsTarget] = useState<AdminUserRow | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const [roleChangeTarget, setRoleChangeTarget] = useState<AdminUserRow | null>(null);
  const [roleChangeNewRole, setRoleChangeNewRole] = useState<Role>("CUSTOMER");
  const [roleChangeSaving, setRoleChangeSaving] = useState(false);

  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [resetSendingId, setResetSendingId] = useState<string | null>(null);

  async function refreshUsers() {
    const res = await getAdminUsersAction({
      search: search || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
    });
    if (res.success) setUsers(res.users);
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter && user.role !== roleFilter) return false;
      if (statusFilter && user.status !== statusFilter) return false;
      if (query) {
        const haystack = `${user.name} ${user.email ?? ""} ${user.phone ?? ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  function rowCanManage(user: AdminUserRow): boolean {
    return canManageUser(viewerRoles, [user.role]);
  }

  // --- Edit profile ---------------------------------------------------------

  function openEdit(user: AdminUserRow) {
    setDraft({ name: user.name, email: user.email ?? "", phone: user.phone ?? "" });
    setEditing(user);
  }

  async function saveEdit() {
    if (!editing) return;
    if (!draft.name.trim()) {
      toastError("Name is required.");
      return;
    }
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
    success("User updated.");
    await refreshUsers();
    setEditing(null);
  }

  // --- Create user ------------------------------------------------------------

  async function submitCreate() {
    if (!createDraft.name.trim() || !createDraft.phone.trim()) {
      setCreateError("Name and phone are required.");
      return;
    }
    setCreateSaving(true);
    setCreateError(null);
    const result = await createAdminUserAction({
      name: createDraft.name,
      phone: createDraft.phone,
      email: createDraft.email || null,
      role: createDraft.role,
    });
    setCreateSaving(false);

    if (!result.success) {
      setCreateError(result.error ?? "Failed to create user.");
      return;
    }
    success(
      createDraft.email
        ? `${createDraft.name} created. A password-reset link was sent to their email.`
        : `${createDraft.name} created.`,
    );
    await refreshUsers();
    setCreating(false);
    setCreateDraft({ name: "", phone: "", email: "", role: "CUSTOMER" });
  }

  // --- Suspend / reactivate -----------------------------------------------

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
        ? `${statusTarget.name} suspended and signed out of all sessions.`
        : `${statusTarget.name} reactivated.`,
    );
    await refreshUsers();
    setStatusTarget(null);
  }

  // --- Revoke sessions ------------------------------------------------------

  async function confirmRevokeSessions() {
    if (!sessionsTarget) return;
    setRevokingSessions(true);
    const result = await revokeUserSessionsAction(sessionsTarget.id);
    setRevokingSessions(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to revoke sessions.");
      setSessionsTarget(null);
      return;
    }
    success(`${sessionsTarget.name} signed out of every device.`);
    setSessionsTarget(null);
  }

  // --- Role change ------------------------------------------------------------

  function openRoleChange(user: AdminUserRow) {
    setRoleChangeNewRole(user.role as Role);
    setRoleChangeTarget(user);
  }

  async function confirmRoleChange() {
    if (!roleChangeTarget) return;
    setRoleChangeSaving(true);
    const result = await changeUserRoleAction({ userId: roleChangeTarget.id, newRole: roleChangeNewRole });
    setRoleChangeSaving(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to change role.");
      setRoleChangeTarget(null);
      return;
    }
    success(`${roleChangeTarget.name} is now ${ROLE_LABELS[roleChangeNewRole]}. They've been signed out of every device.`);
    await refreshUsers();
    setRoleChangeTarget(null);
  }

  // --- Password reset trigger -------------------------------------------

  async function sendPasswordReset(user: AdminUserRow) {
    setResetSendingId(user.id);
    const result = await triggerPasswordResetAction(user.id);
    setResetSendingId(null);

    if (!result.success) {
      toastError(result.error ?? "Failed to send password-reset email.");
      return;
    }
    success(`Password-reset link sent to ${user.name}.`);
  }

  // --- Detail view ------------------------------------------------------------

  async function openDetail(user: AdminUserRow) {
    setDetailUserId(user.id);
    setDetail(null);
    setDetailLoading(true);
    const result = await getAdminUserDetailAction(user.id);
    setDetailLoading(false);
    if (!result.success || !result.user) {
      toastError(result.error ?? "Failed to load user.");
      setDetailUserId(null);
      return;
    }
    setDetail(result.user);
  }

  const columns: Column<AdminUserRow>[] = [
    {
      header: "User",
      cell: (user) => (
        <div>
          <p className="font-medium text-ink-900">{user.name}</p>
          <p className="text-xs text-ink-400">{user.email ?? user.phone ?? "—"}</p>
        </div>
      ),
    },
    {
      header: "Role",
      hideOnMobile: true,
      cell: (user) => <Badge tone="blue">{ROLE_LABELS[user.role as Role] ?? user.role}</Badge>,
    },
    {
      header: "Joined",
      hideOnMobile: true,
      cell: (user) => formatDate(new Date(user.createdAt)),
    },
    {
      header: "Status",
      cell: (user) => <Badge tone={statusTone(user.status)}>{humanizeStatus(user.status)}</Badge>,
    },
    {
      header: "",
      align: "right",
      cell: (user) => {
        const manageable = rowCanManage(user) && user.id !== viewerId;
        return (
          <ActionMenu
            items={[
              { label: "View details", onSelect: () => openDetail(user) },
              { label: "Edit profile", disabled: !rowCanManage(user), onSelect: () => openEdit(user) },
              {
                label: "Change role",
                disabled: !manageable || !viewerCanAssignRoles,
                onSelect: () => openRoleChange(user),
              },
              {
                label: user.status === "SUSPENDED" ? "Reactivate" : "Suspend",
                danger: user.status !== "SUSPENDED",
                disabled: !manageable,
                onSelect: () => setStatusTarget(user),
              },
              {
                label: "Revoke sessions",
                disabled: !manageable,
                onSelect: () => setSessionsTarget(user),
              },
              {
                label: "Send password reset",
                disabled: !rowCanManage(user) || resetSendingId === user.id,
                onSelect: () => sendPasswordReset(user),
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users…"
            aria-label="Search users"
            className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
          />
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <option value="">All roles</option>
            {ROLE_VALUES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {viewerCanCreate && (
          <Button onClick={() => setCreating(true)} className="sm:w-auto">
            Create user
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(user) => user.id}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your search or filters."
        onRowClick={openDetail}
      />

      {/* Edit profile */}
      <Modal
        open={editing !== null}
        onClose={() => !saving && setEditing(null)}
        title="Edit user"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField label="Name" required value={draft.name} onChange={(name) => setDraft((d) => ({ ...d, name }))} autoFocus />
          <TextField label="Email" type="email" value={draft.email} onChange={(email) => setDraft((d) => ({ ...d, email }))} />
          <TextField label="Phone" type="tel" value={draft.phone} onChange={(phone) => setDraft((d) => ({ ...d, phone }))} />
        </div>
      </Modal>

      {/* Create user */}
      <Modal
        open={creating}
        onClose={() => !createSaving && setCreating(false)}
        title="Create user"
        description="No password is set here — the new user gets a password-reset link by email to set their own."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)} disabled={createSaving}>
              Cancel
            </Button>
            <Button onClick={submitCreate} disabled={createSaving}>
              {createSaving ? "Creating…" : "Create user"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {createError && (
            <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
              {createError}
            </p>
          )}
          <TextField
            label="Name"
            required
            value={createDraft.name}
            onChange={(name) => setCreateDraft((d) => ({ ...d, name }))}
            autoFocus
          />
          <TextField
            label="Phone"
            type="tel"
            required
            value={createDraft.phone}
            onChange={(phone) => setCreateDraft((d) => ({ ...d, phone }))}
          />
          <TextField
            label="Email"
            type="email"
            hint="Optional — required if they should receive the password-reset invite by email."
            value={createDraft.email}
            onChange={(email) => setCreateDraft((d) => ({ ...d, email }))}
          />
          <SelectField
            label="Role"
            value={createDraft.role}
            onChange={(value) => setCreateDraft((d) => ({ ...d, role: value as Role }))}
            options={assignableRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
          />
        </div>
      </Modal>

      {/* Suspend / reactivate */}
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
            : "This suspends the account and signs it out of every active session. Accounts are never deleted — this can be reversed at any time."
        }
        confirmLabel={updatingStatus ? "Working…" : statusTarget?.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
        danger={statusTarget?.status !== "SUSPENDED"}
        loading={updatingStatus}
        onConfirm={confirmStatusChange}
        onCancel={() => setStatusTarget(null)}
      />

      {/* Revoke sessions */}
      <ConfirmDialog
        open={sessionsTarget !== null}
        title={sessionsTarget ? `Revoke sessions for "${sessionsTarget.name}"?` : ""}
        description="Signs this user out of every device immediately. Their account stays active — this doesn't suspend them."
        confirmLabel={revokingSessions ? "Working…" : "Revoke sessions"}
        danger
        loading={revokingSessions}
        onConfirm={confirmRevokeSessions}
        onCancel={() => setSessionsTarget(null)}
      />

      {/* Role change */}
      <Modal
        open={roleChangeTarget !== null}
        onClose={() => !roleChangeSaving && setRoleChangeTarget(null)}
        title={roleChangeTarget ? `Change ${roleChangeTarget.name}'s role` : ""}
        description="This takes effect immediately and signs the user out of every active session."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleChangeTarget(null)} disabled={roleChangeSaving}>
              Cancel
            </Button>
            <Button onClick={confirmRoleChange} disabled={roleChangeSaving}>
              {roleChangeSaving ? "Working…" : "Change role"}
            </Button>
          </>
        }
      >
        <SelectField
          label="New role"
          value={roleChangeNewRole}
          onChange={(value) => setRoleChangeNewRole(value as Role)}
          options={assignableRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        />
      </Modal>

      {/* Detail view */}
      <Modal
        open={detailUserId !== null}
        onClose={() => setDetailUserId(null)}
        title={detail?.name ?? "User details"}
        size="lg"
      >
        {detailLoading || !detail ? (
          <p className="py-6 text-center text-sm text-ink-400">Loading…</p>
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Email</p>
                <p className="break-all text-ink-800">{detail.email ?? "No email on file"}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Phone</p>
                <p className="break-all text-ink-800">{detail.phone}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Roles</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {detail.roles.length === 0 ? (
                    <Badge>No role</Badge>
                  ) : (
                    detail.roles.map((r) => (
                      <Badge key={r} tone="blue">
                        {ROLE_LABELS[r as Role] ?? r}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Status</p>
                <Badge tone={statusTone(detail.status)}>{humanizeStatus(detail.status)}</Badge>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Email verified</p>
                <p className="text-ink-800">{detail.emailVerified ? "Yes" : "No"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Joined</p>
                <p className="text-ink-800">{formatDate(new Date(detail.createdAt))}</p>
              </div>
            </div>

            {detail.reseller && (
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Reseller profile</p>
                <p className="mt-1 text-ink-800">
                  {detail.reseller.storeName ?? "Unnamed store"} — {humanizeStatus(detail.reseller.status)}
                </p>
              </div>
            )}

            {!detail.canManage && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                You don&rsquo;t have permission to manage this user.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
