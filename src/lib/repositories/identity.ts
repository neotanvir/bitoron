import type { ID, Permission, Role, User } from "@/lib/database";
import type { Repository } from "./base";

export interface UserRepository extends Repository<User> {
  findByEmail(email: string): Promise<User | null>;
  findByPhone(phone: string): Promise<User | null>;
  /** Resolves a user's effective permission keys via their roles. */
  listPermissionKeys(userId: ID): Promise<string[]>;
  assignRole(userId: ID, roleId: ID): Promise<void>;
  removeRole(userId: ID, roleId: ID): Promise<void>;
}

export interface RoleRepository extends Repository<Role> {
  findByName(name: string): Promise<Role | null>;
  setPermissions(roleId: ID, permissionIds: ID[]): Promise<void>;
}

export interface PermissionRepository extends Repository<Permission> {
  findByKey(key: string): Promise<Permission | null>;
}
