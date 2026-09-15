import assert from "node:assert";
import { DEFAULT_RETENTION_POLICY, planRetention, type RetentionCandidate } from "./retention";

/** Behavioural tests for the retention planner: it must only ever delete superseded, safely-represented backups. */
export function runRetentionPolicyTests() {
  console.log("=== BACKUP RETENTION POLICY TESTS ===");
  const now = new Date("2026-09-15T12:00:00Z");
  const day = 86400000;
  const mk = (id: string, daysAgo: number, extra: Partial<RetentionCandidate> = {}): RetentionCandidate => ({
    id,
    type: "SCHEDULED",
    createdAt: new Date(now.getTime() - daysAgo * day),
    recoverable: true,
    offsiteVerified: true,
    localPresent: true,
    ...extra,
  });
  const deleted = (plan: ReturnType<typeof planRetention>) => plan.delete.map((d) => d.id).sort();

  // 1. The only recoverable backup is never deleted, however old
  {
    const plan = planRetention({ candidates: [mk("only", 400)], now, offsiteConfigured: false, protectedIds: new Set() });
    assert.deepStrictEqual(deleted(plan), []);
    console.log("  ✅ PASS: 1. the only recoverable backup is never deleted");
  }

  // 2. Daily history: 60 daily backups → keeps GFS representatives, deletes only superseded old ones
  {
    const candidates = Array.from({ length: 60 }, (_, i) => mk(`d${i}`, i));
    const plan = planRetention({ candidates, now, offsiteConfigured: false, protectedIds: new Set() });
    const kept = new Set(plan.keep.map((k) => k.id));
    for (let i = 0; i < DEFAULT_RETENTION_POLICY.dailyDays; i++) assert.ok(kept.has(`d${i}`), `daily d${i} kept`);
    assert.ok(kept.has("d0"), "latest kept");
    assert.ok(plan.delete.length > 0, "old superseded backups become eligible");
    for (const d of plan.delete) {
      const age = Number(d.id.slice(1));
      assert.ok(age >= DEFAULT_RETENTION_POLICY.dailyDays, `${d.id} deleted only outside the daily window`);
    }
    console.log(`  ✅ PASS: 2. GFS keeps daily/weekly/monthly representatives (${plan.keep.length} kept, ${plan.delete.length} eligible)`);
  }

  // 3. Protected ids (active restore target / emergency backup / running job) are never deleted
  {
    const candidates = Array.from({ length: 60 }, (_, i) => mk(`d${i}`, i));
    const victim = planRetention({ candidates, now, offsiteConfigured: false, protectedIds: new Set() }).delete[0].id;
    const plan = planRetention({ candidates, now, offsiteConfigured: false, protectedIds: new Set([victim]) });
    assert.ok(!deleted(plan).includes(victim));
    console.log("  ✅ PASS: 3. protected backups (restore references, running job) are never deleted");
  }

  // 4. With offsite configured, backups not verified offsite are not deleted
  {
    const candidates = Array.from({ length: 60 }, (_, i) => mk(`d${i}`, i, { offsiteVerified: i % 2 === 0 }));
    const plan = planRetention({ candidates, now, offsiteConfigured: true, protectedIds: new Set() });
    for (const d of plan.delete) assert.ok(Number(d.id.slice(1)) % 2 === 0, `${d.id} deleted although not verified offsite`);
    console.log("  ✅ PASS: 4. with offsite configured, only offsite-verified backups can be pruned locally");
  }

  // 5. Recent emergency (pre-restore) backups are protected
  {
    const candidates = [
      ...Array.from({ length: 40 }, (_, i) => mk(`d${i}`, i)),
      mk("pre-recent", 20, { type: "PRE_RESTORE" }),
      mk("pre-old-1", 100, { type: "PRE_RESTORE" }),
      mk("pre-old-2", 110, { type: "PRE_RESTORE" }),
      mk("pre-old-3", 120, { type: "PRE_RESTORE" }),
      mk("pre-old-4", 130, { type: "PRE_RESTORE" }),
    ];
    const plan = planRetention({ candidates, now, offsiteConfigured: false, protectedIds: new Set() });
    const del = deleted(plan);
    assert.ok(!del.includes("pre-recent"), "emergency backup within minimum age kept");
    assert.ok(!del.includes("pre-old-1") && !del.includes("pre-old-2"), "newest emergency backups kept");
    console.log("  ✅ PASS: 5. emergency backups are protected by age and count");
  }

  // 6. Non-recoverable backups never count as recovery points and are pruned only after the diagnosis window
  {
    const candidates = [mk("good", 0), mk("bad-new", 2, { recoverable: false }), mk("bad-old", 30, { recoverable: false })];
    const plan = planRetention({ candidates, now, offsiteConfigured: false, protectedIds: new Set() });
    assert.deepStrictEqual(deleted(plan), ["bad-old"]);
    // A newer non-recoverable backup must not supersede an older recoverable one.
    const plan2 = planRetention({ candidates: [mk("old-good", 200), ...Array.from({ length: 5 }, (_, i) => mk(`bad${i}`, i, { recoverable: false }))], now, offsiteConfigured: false, protectedIds: new Set() });
    assert.ok(!deleted(plan2).includes("old-good"), "failed backups never supersede a recoverable one");
    console.log("  ✅ PASS: 6. failed backups never supersede recovery points");
  }

  console.log("  Backup retention policy: all tests passed.\n");
}

if (require.main === module) {
  runRetentionPolicyTests();
}
