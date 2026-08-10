"use client";

import { useMemo, useState } from "react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import Badge from "@/components/admin/Badge";
import { ROLE_LABELS, ROLE_VALUES, type Role } from "@/lib/admin/rbac";
import {
  getRoleAssignableUsersAction,
  changeUserRoleAction,
  type RoleAssignableUserRow,
} from "@/app/actions/admin/roleActions";
import { useToast } from "@/components/ui/ToastProvider";

const ROLE_BADGE_TONE: Record<Role, "red" | "blue" | "amber" | "green" | "gray"> = {
  SUPER_ADMIN: "red",
  ADMIN: "blue",
  MANAGER: "amber",
  RESELLER: "green",
  CUSTOMER: "gray",
};

function primaryRole(roles: string[]): Role | null {
  for (const value of ROLE_VALUES) {
    if (roles.includes(value)) return value;
  }
  return null;
}

interface RoleManagementTableProps {
  initialUsers?: RoleAssignableUserRow[];
  /** The currently signed-in SUPER_ADMIN's own user id — used to block self-targeting in the UI too. */
  currentUserId: string;
}

export default function RoleManagementTable({ initialUsers = [], currentUserId }: RoleManagementTableProps) {
  const [users, setUsers] = useState<RoleAssignableUserRow[]>(initialUsers);
  const { success, error: toastError } = useToast();

  const [search, setSearch] = useState("");
  const [pendingTarget, setPendingTarget] = useState<RoleAssignableUserRow | null>(null);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);

  async function refreshUsers() {
    const res = await getRoleAssignableUsersAction();
    if (res.success) setUsers(res.users);
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) => {
      const haystack = `${user.name} ${user.email ?? ""} ${user.phone ?? ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [users, search]);

  function requestRoleChange(user: RoleAssignableUserRow, newRole: Role) {
    if (user.id === currentUserId) {
      toastError("You cannot change your own role. Ask another SUPER_ADMIN to do it.");
      return;
    }
    if (primaryRole(user.roles) === newRole) return;
    setPendingTarget(user);
    setPendingRole(newRole);
  }

  async function confirmRoleChange() {
    if (!pendingTarget || !pendingRole) return;
    setSaving(true);
    const result = await changeUserRoleAction({ userId: pendingTarget.id, newRole: pendingRole });
    setSaving(false);

    if (!result.success) {
      toastError(result.error ?? "Failed to change role.");
      setPendingTarget(null);
      setPendingRole(null);
      return;
    }
    success(`${pendingTarget.name} is now ${ROLE_LABELS[pendingRole]}. They've been signed out of every device.`);
    await refreshUsers();
    setPendingTarget(null);
    setPendingRole(null);
  }

  const columns: Column<RoleAssignableUserRow>[] = [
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
      header: "Current role",
      cell: (user) => {
        const role = primaryRole(user.roles);
        return role ? <Badge tone={ROLE_BADGE_TONE[role]}>{ROLE_LABELS[role]}</Badge> : <Badge>No role</Badge>;
      },
    },
    {
      header: "Change role",
      align: "right",
      cell: (user) => (
        <select
          aria-label={`Change role for ${user.name}`}
          value={primaryRole(user.roles) ?? ""}
          disabled={user.id === currentUserId}
          onChange={(event) => requestRoleChange(user, event.target.value as Role)}
          className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-ink-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          {ROLE_VALUES.map((value) => (
            <option key={value} value={value}>
              {ROLE_LABELS[value]}
            </option>
          ))}
        </select>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search users…"
        aria-label="Search users"
        className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
      />

      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(user) => user.id}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your search."
      />

      <ConfirmDialog
        open={pendingTarget !== null && pendingRole !== null}
        title={pendingTarget && pendingRole ? `Change ${pendingTarget.name}'s role to ${ROLE_LABELS[pendingRole]}?` : ""}
        description="This takes effect immediately and signs the user out of every active session on every device."
        confirmLabel={saving ? "Working…" : "Change role"}
        danger
        loading={saving}
        onConfirm={confirmRoleChange}
        onCancel={() => {
          if (saving) return;
          setPendingTarget(null);
          setPendingRole(null);
        }}
      />
    </div>
  );
}
