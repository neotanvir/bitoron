import { prisma } from "@/lib/prisma";
import type { AuditLog, ID, SystemSetting } from "@/lib/database";
import type { AuditLogQuery, AuditLogRepository, SystemSettingRepository } from "../admin";
import type { CreateInput, PaginatedResult, UpdateInput } from "../base";
import type { AuditLog as PrismaAuditLog, SystemSetting as PrismaSystemSetting } from "@prisma/client";

function mapPrismaAuditLog(a: PrismaAuditLog): AuditLog {
  return {
    id: a.id,
    userId: a.userId,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    details: (a.details as Record<string, unknown>) || {},
    ipAddress: a.ipAddress,
    userAgent: a.userAgent,
    createdAt: a.createdAt,
  };
}

// ---------------------------------------------------------------------------
// SystemSetting read cache (Performance Phase 2)
//
// Every settings-backed service (homepage CMS, featured categories, section
// config, marketing stats, delivery charges, theme, order receivers) reads
// through PrismaSystemSettingRepository.findByKey, so caching HERE covers all
// of them with one change. Raw Prisma rows are cached PRIVATELY per key with
// a short TTL; every hit maps to a fresh domain object, so callers can never
// mutate shared state. All writes in this class invalidate immediately, so
// admin/CMS edits stay effective in real time — the TTL only bounds staleness
// for any write path that might exist outside this repository.
// ---------------------------------------------------------------------------

const SYSTEM_SETTING_TTL_MS = 30_000;

const systemSettingCache = new Map<string, { row: PrismaSystemSetting | null; expiresAt: number }>();

// Guards a read/write race: if a findByKey() DB call is still in flight when
// a write invalidates the key, the read resolving afterward would otherwise
// re-populate the cache with the pre-write value it already fetched,
// silently undoing the invalidation for up to SYSTEM_SETTING_TTL_MS. Every
// write bumps this; a read only commits its result to the cache if no write
// happened while it was waiting on Prisma. Global rather than per-key —
// writes are rare, deliberate admin actions, so occasionally skipping an
// unrelated key's cache write during a concurrent write elsewhere costs one
// extra query, not a correctness problem, and keeps this a one-line change
// per call site instead of a second map to keep in sync.
let cacheEpoch = 0;

function cacheGet(key: string, now: number): { row: PrismaSystemSetting | null } | undefined {
  const entry = systemSettingCache.get(key);
  if (!entry || now >= entry.expiresAt) {
    systemSettingCache.delete(key);
    return undefined;
  }
  return entry;
}

function cacheSet(key: string, row: PrismaSystemSetting | null, now: number) {
  systemSettingCache.set(key, { row, expiresAt: now + SYSTEM_SETTING_TTL_MS });
}

/** Test hook + defensive invalidation for any non-repository write path. */
export function clearSystemSettingCache() {
  systemSettingCache.clear();
}

function mapPrismaSystemSetting(s: PrismaSystemSetting): SystemSetting {
  return {
    id: s.id,
    key: s.key,
    value: s.value,
    description: s.description,
    updatedBy: s.updatedBy,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Prisma AuditLog Repository
// ---------------------------------------------------------------------------
export class PrismaAuditLogRepository implements AuditLogRepository {
  async findById(id: ID): Promise<AuditLog | null> {
    const item = await prisma.auditLog.findUnique({ where: { id } });
    return item ? mapPrismaAuditLog(item) : null;
  }

  async query(params: AuditLogQuery): Promise<PaginatedResult<AuditLog>> {
    const page = params.pagination?.page || 1;
    const pageSize = params.pagination?.pageSize || 20;

    const where = {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.action ? { action: params.action } : {}),
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.entityId ? { entityId: params.entityId } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { items: items.map(mapPrismaAuditLog), total, page, pageSize };
  }

  async logEvent(input: Omit<CreateInput<AuditLog>, "id" | "createdAt">): Promise<AuditLog> {
    const item = await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType ?? "System",
        entityId: input.entityId ?? null,
        details: JSON.parse(JSON.stringify(input.details || {})),
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
    return mapPrismaAuditLog(item);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<AuditLog>> {
    return this.query({ pagination: params?.pagination });
  }

  async create(input: CreateInput<AuditLog>): Promise<AuditLog> {
    return this.logEvent(input);
  }

  async update(id: ID, input: UpdateInput<AuditLog>): Promise<AuditLog> {
    const updated = await prisma.auditLog.update({
      where: { id },
      data: {
        ...input,
        details: input.details ? JSON.parse(JSON.stringify(input.details)) : undefined,
      },
    });
    return mapPrismaAuditLog(updated);
  }

  async delete(id: ID): Promise<void> {
    // Audit logs are append-only / immutable in production
    await prisma.auditLog.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma SystemSetting Repository
// ---------------------------------------------------------------------------
export class PrismaSystemSettingRepository implements SystemSettingRepository {
  async findById(id: ID): Promise<SystemSetting | null> {
    const item = await prisma.systemSetting.findUnique({ where: { id } });
    return item ? mapPrismaSystemSetting(item) : null;
  }

  async findByKey(key: string): Promise<SystemSetting | null> {
    const now = Date.now();
    const cached = cacheGet(key, now);
    if (cached) {
      return cached.row ? mapPrismaSystemSetting(cached.row) : null;
    }
    const epochAtStart = cacheEpoch;
    const item = await prisma.systemSetting.findUnique({ where: { key } });
    if (cacheEpoch === epochAtStart) {
      cacheSet(key, item, now);
    }
    return item ? mapPrismaSystemSetting(item) : null;
  }

  async setSetting(key: string, value: unknown, description?: string): Promise<SystemSetting> {
    const item = await prisma.systemSetting.upsert({
      where: { key },
      update: {
        value: JSON.parse(JSON.stringify(value)),
        ...(description ? { description } : {}),
      },
      create: {
        key,
        value: JSON.parse(JSON.stringify(value)),
        description: description ?? null,
      },
    });
    systemSettingCache.delete(key);
    cacheEpoch++;
    return mapPrismaSystemSetting(item);
  }

  async listAll(): Promise<SystemSetting[]> {
    const items = await prisma.systemSetting.findMany({ orderBy: { key: "asc" } });
    return items.map(mapPrismaSystemSetting);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<SystemSetting>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.systemSetting.findMany({ skip: (page - 1) * pageSize, take: pageSize, orderBy: { key: "asc" } }),
      prisma.systemSetting.count(),
    ]);

    return { items: items.map(mapPrismaSystemSetting), total, page, pageSize };
  }

  async create(input: CreateInput<SystemSetting>): Promise<SystemSetting> {
    return this.setSetting(input.key, input.value, input.description ?? undefined);
  }

  async update(id: ID, input: UpdateInput<SystemSetting>): Promise<SystemSetting> {
    const updated = await prisma.systemSetting.update({
      where: { id },
      data: {
        ...input,
        value: input.value ? JSON.parse(JSON.stringify(input.value)) : undefined,
      },
    });
    // No current caller uses this generic id-based update for SystemSetting
    // (every real write path goes through setSetting() above) — invalidating
    // here anyway so the cache can't go stale the moment one does.
    systemSettingCache.delete(updated.key);
    cacheEpoch++;
    return mapPrismaSystemSetting(updated);
  }

  async delete(id: ID): Promise<void> {
    // Same reasoning as update() above — no current caller, invalidated defensively.
    const deleted = await prisma.systemSetting.delete({ where: { id } });
    systemSettingCache.delete(deleted.key);
    cacheEpoch++;
  }
}
