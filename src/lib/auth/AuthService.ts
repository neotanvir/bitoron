if (typeof window !== "undefined") {
  throw new Error("This module is server-only and cannot be executed in the browser.");
}
import type { Reseller, User, Wallet } from "@/lib/database";
import { hashPassword, verifyPassword } from "./passwords";
import { WalletService } from "@/lib/finance/WalletService";
import { prisma } from "@/lib/prisma";
import { AuditLogService } from "@/lib/services/AuditLogService";

export interface RegisterUserInput {
  name: string;
  phone: string;
  password: string;
  email?: string;
  role?: "CUSTOMER" | "RESELLER" | "ADMIN";
}

export interface RegisterResellerInput extends RegisterUserInput {
  storeName: string;
  storeSlug: string;
  referralNumber?: string;
}

export class AuthService {
  private static mockUsers: Map<string, User> = new Map();
  private static mockResellers: Map<string, Reseller> = new Map();

  private static isLiveDbConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL);
  }

  public static clearAll(): void {
    this.mockUsers.clear();
    this.mockResellers.clear();
  }

  private static seeded = false;

  private static async ensureMockSeed() {
    if (this.seeded) return;
    this.seeded = true;

    const adminHash = await hashPassword("Admin123!");
    const superHash = await hashPassword("SuperAdmin123!");
    const resellerHash = await hashPassword("Reseller123!");
    const now = new Date();

    this.mockUsers.set("usr_admin", {
      id: "usr_admin",
      name: "Admin User",
      email: "admin@bitoron.bd",
      emailVerifiedAt: now,
      phone: "01700000002",
      passwordHash: adminHash,
      avatarUrl: null,
      role: "ADMIN",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    this.mockUsers.set("usr_super", {
      id: "usr_super",
      name: "Super Admin",
      email: "superadmin@bitoron.bd",
      emailVerifiedAt: now,
      phone: "01700000001",
      passwordHash: superHash,
      avatarUrl: null,
      role: "ADMIN",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });

    this.mockUsers.set("usr_reseller", {
      id: "usr_reseller",
      name: "Demo Reseller",
      email: "reseller@bitoron.bd",
      emailVerifiedAt: now,
      phone: "01700000003",
      passwordHash: resellerHash,
      avatarUrl: null,
      role: "RESELLER",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Registers a standard Customer or User identity.
   */
  public static async registerUser(input: RegisterUserInput): Promise<User> {
    await this.ensureMockSeed();
    const { name, phone, password, email, role = "CUSTOMER" } = input;
    const passwordHash = await hashPassword(password);
    const now = new Date();

    if (this.isLiveDbConfigured()) {
      const record = await prisma.user.create({
        data: {
          name,
          phone,
          email: email ?? null,
          passwordHash,
          status: "ACTIVE",
        },
      });
      return this.mapUser(record, role);
    }

    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const user: User = {
      id,
      name,
      email: email ?? `${phone}@bitoron.bd`,
      emailVerifiedAt: null,
      phone,
      passwordHash,
      avatarUrl: null,
      role,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    };

    this.mockUsers.set(id, user);
    return user;
  }

  /**
   * Registers a Reseller application.
   * CRITICAL RULE: Wallets are NOT created upon registration.
   * Account starts in PENDING verification status awaiting Admin approval.
   */
  public static async registerReseller(input: RegisterResellerInput): Promise<{ user: User; reseller: Reseller }> {
    const { storeName, storeSlug, referralNumber } = input;
    const user = await this.registerUser({ ...input, role: "RESELLER" });
    const now = new Date();

    if (this.isLiveDbConfigured()) {
      const record = await prisma.reseller.create({
        data: {
          userId: user.id,
          storeName,
          storeSlug,
          referralNumber: referralNumber ?? user.phone,
          status: "PENDING",
        },
      });
      const reseller = this.mapReseller(record);
      return { user, reseller };
    }

    const resellerId = `res_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const reseller: Reseller = {
      id: resellerId,
      userId: user.id,
      storeName,
      storeSlug,
      storeLogoUrl: null,
      storeBannerUrl: null,
      storeDescription: null,
      status: "PENDING",
      verificationStatus: "PENDING",
      walletId: null,
      referralCode: storeSlug,
      referralNumber: referralNumber ?? user.phone,
      tier: "STARTER",
      verifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.mockResellers.set(resellerId, reseller);
    return { user, reseller };
  }

  /**
   * Validates credentials during login.
   */
  public static async validateCredentials(identifier: string, password: string): Promise<User | null> {
    await this.ensureMockSeed();
    if (this.isLiveDbConfigured()) {
      const record = await prisma.user.findFirst({
        where: {
          OR: [{ phone: identifier }, { email: identifier }],
        },
      });
      if (!record || record.status === "SUSPENDED" || !record.passwordHash) return null;
      const isValid = await verifyPassword(password, record.passwordHash);
      return isValid ? this.mapUser(record) : null;
    }

    const user = Array.from(this.mockUsers.values()).find(
      (u) => u.phone === identifier || u.email === identifier
    );
    if (!user || user.status === "SUSPENDED" || !user.passwordHash) return null;

    const isValid = await verifyPassword(password, user.passwordHash);
    return isValid ? user : null;
  }

  /**
   * Admin approves reseller application.
   * CRITICAL RULE: Initializes reseller wallet inside transaction upon approval.
   */
  public static async approveReseller(
    resellerId: string,
    adminUserId: string,
  ): Promise<{ reseller: Reseller; wallet: Wallet }> {
    const now = new Date();

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        const record = await tx.reseller.findUnique({ where: { id: resellerId } });
        if (!record) throw new Error(`Reseller '${resellerId}' not found`);

        const walletRecord = await tx.wallet.create({
          data: { userId: record.userId, totalBalance: 0, heldBalance: 0, availableBalance: 0, outstandingDue: 0 },
        });

        const updatedReseller = await tx.reseller.update({
          where: { id: resellerId },
          data: {
            status: "ACTIVE",
            approvedBy: adminUserId,
          },
        });

        return {
          reseller: this.mapReseller(updatedReseller),
          wallet: {
            id: walletRecord.id,
            userId: walletRecord.userId,
            resellerId,
            totalBalance: 0,
            heldBalance: 0,
            availableBalance: 0,
            outstandingDue: 0,
            balance: 0,
            pendingBalance: 0,
            currency: "BDT",
            createdAt: now,
            updatedAt: now,
          },
        };
      });
    }

    const reseller = Array.from(this.mockResellers.values()).find((r) => r.id === resellerId);
    if (!reseller) throw new Error(`Reseller '${resellerId}' not found`);

    const wallet = WalletService.getOrCreateWallet(reseller.userId);
    reseller.status = "APPROVED" as unknown as Reseller["status"];
    reseller.verificationStatus = "APPROVED";
    reseller.verifiedAt = now;
    reseller.approvedBy = adminUserId;
    reseller.walletId = wallet.id;

    AuditLogService.logAction({
      actorId: adminUserId,
      action: "RESELLER_APPROVED",
      targetType: "Reseller",
      targetId: resellerId,
      remarks: `Approved reseller store '${reseller.storeName}' and initialized wallet`,
    });

    return { reseller, wallet };
  }

  /**
   * Admin suspends user and revokes all active database sessions immediately.
   */
  public static async suspendUser(userId: string, adminUserId: string): Promise<void> {
    if (this.isLiveDbConfigured()) {
      await prisma.$transaction([
        prisma.user.update({ where: { id: userId }, data: { status: "SUSPENDED" } }),
        prisma.session.deleteMany({ where: { userId } }),
      ]);
      await AuditLogService.logAction({
        actorId: adminUserId,
        action: "USER_SUSPENDED",
        targetType: "User",
        targetId: userId,
        remarks: "Suspended user account and revoked active sessions",
      });
      return;
    }

    const user = this.mockUsers.get(userId);
    if (user) {
      user.status = "SUSPENDED";
      user.updatedBy = adminUserId;
    }

    AuditLogService.logAction({
      actorId: adminUserId,
      action: "USER_SUSPENDED",
      targetType: "User",
      targetId: userId,
      remarks: "Suspended user account and revoked active sessions",
    });
  }

  private static mapUser(record: unknown, defaultRole: User["role"] = "CUSTOMER"): User {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      name: String(r.name),
      email: r.email ? String(r.email) : `${r.phone}@bitoron.bd`,
      emailVerifiedAt: r.emailVerifiedAt ? new Date(r.emailVerifiedAt as string | number | Date) : null,
      phone: String(r.phone),
      passwordHash: r.passwordHash ? String(r.passwordHash) : null,
      avatarUrl: r.avatarUrl ? String(r.avatarUrl) : null,
      role: defaultRole,
      status: r.status as User["status"],
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }

  private static mapReseller(record: unknown): Reseller {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      userId: String(r.userId),
      storeName: String(r.storeName),
      storeSlug: String(r.storeSlug),
      storeLogoUrl: r.storeLogoUrl ? String(r.storeLogoUrl) : null,
      storeBannerUrl: r.storeBannerUrl ? String(r.storeBannerUrl) : null,
      storeDescription: r.storeDescription ? String(r.storeDescription) : null,
      status: r.status as Reseller["status"],
      verificationStatus: (r.status as Reseller["verificationStatus"]) || "PENDING",
      walletId: r.walletId ? String(r.walletId) : null,
      referralCode: String(r.storeSlug),
      referralNumber: String(r.referralNumber || ""),
      tier: "STARTER",
      verifiedAt: r.verifiedAt ? new Date(r.verifiedAt as string | number | Date) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }
}
