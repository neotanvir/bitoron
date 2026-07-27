export type UserRole = "CUSTOMER" | "RESELLER" | "ADMIN" | "STAFF";
export type UserStatus = "ACTIVE" | "PENDING_VERIFICATION" | "INACTIVE" | "SUSPENDED";

export interface AuthUserContext {
  id: string;
  role: UserRole;
  status: UserStatus;
  resellerId?: string | null;
  resellerStatus?: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | null;
}

/**
 * Checks if user is an active Administrator.
 */
export function isAdmin(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user && user.role === "ADMIN" && user.status === "ACTIVE");
}

/**
 * Checks if user is an approved, active Reseller.
 */
export function isApprovedReseller(user: AuthUserContext | null | undefined): boolean {
  return Boolean(
    user &&
      (user.role === "RESELLER" || user.role === "ADMIN") &&
      user.status === "ACTIVE" &&
      (user.resellerStatus === "APPROVED" || user.role === "ADMIN"),
  );
}

/** Permission evaluator: Managing catalog products, categories, brands */
export function canManageProducts(user: AuthUserContext | null | undefined): boolean {
  return isAdmin(user);
}

/** Permission evaluator: Verifying and approving manual deposit requests */
export function canApproveDeposits(user: AuthUserContext | null | undefined): boolean {
  return isAdmin(user);
}

/** Permission evaluator: Processing and paying out withdrawal requests */
export function canApproveWithdrawals(user: AuthUserContext | null | undefined): boolean {
  return isAdmin(user);
}

/** Permission evaluator: Managing users, roles, and reseller verification */
export function canManageUsers(user: AuthUserContext | null | undefined): boolean {
  return isAdmin(user);
}

/** Permission evaluator: Placing reseller customer orders */
export function canPlaceOrders(user: AuthUserContext | null | undefined): boolean {
  return isApprovedReseller(user);
}

/** Permission evaluator: Accessing reseller wallet and ledger */
export function canViewWallet(user: AuthUserContext | null | undefined): boolean {
  return Boolean(user && (user.role === "RESELLER" || user.role === "ADMIN") && user.status === "ACTIVE");
}
