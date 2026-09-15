"use client";

import { Fragment, useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudUpload,
  DatabaseZap,
  FlaskConical,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Badge, { type BadgeTone } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import {
  createManualBackupAction,
  getBackupCenterStateAction,
  runRestoreTrialAction,
  verifyBackupAction,
} from "@/app/actions/admin/backupActions";
import type { BackupCenterState, BackupHistoryItem } from "@/lib/backup/monitoring";
import RestoreWizard from "./RestoreWizard";

interface Props {
  currentAdminEmail: string;
  initialState: BackupCenterState | null;
}

type Message = { kind: "success" | "error" | "info"; text: string } | null;

function formatBytes(bytes: number | null): string {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : "—";
}

const RECOVERY_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  RESTORE_TESTED: { label: "Restore-tested", tone: "green" },
  RECOVERABLE: { label: "Recoverable", tone: "green" },
  IN_PROGRESS: { label: "In progress", tone: "blue" },
  FAILED: { label: "Failed", tone: "red" },
  NOT_RECOVERABLE: { label: "NOT recoverable", tone: "red" },
  LEGACY_NOT_RECOVERABLE: { label: "Legacy — NOT recoverable", tone: "amber" },
};

const OFFSITE_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  UPLOADED_VERIFIED: { label: "Verified", tone: "green" },
  PENDING: { label: "Pending", tone: "blue" },
  FAILED: { label: "Failed", tone: "red" },
  DISABLED: { label: "Disabled", tone: "gray" },
  NOT_CONFIGURED: { label: "Not configured", tone: "gray" },
};

function YesNo({ ok, label }: { ok: boolean; label?: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-success-600">
      <CheckCircle2 className="size-3.5" aria-hidden="true" /> {label ?? "Yes"}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-accent-500">
      <XCircle className="size-3.5" aria-hidden="true" /> {label ?? "No"}
    </span>
  );
}

function StatusCard({ icon, label, value, sub, tone = "default" }: { icon: React.ReactNode; label: string; value: string; sub?: string; tone?: "default" | "good" | "warn" | "bad" }) {
  const border = tone === "good" ? "border-success-500/30" : tone === "warn" ? "border-amber-300" : tone === "bad" ? "border-accent-500/40" : "border-gray-100";
  return (
    <div className={`rounded-xl border bg-white p-4 ${border}`}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold text-ink-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
    </div>
  );
}

export default function BackupRecoveryCenter({ currentAdminEmail, initialState }: Props) {
  const [state, setState] = useState<BackupCenterState | null>(initialState);
  const [message, setMessage] = useState<Message>(null);
  const [isPending, startTransition] = useTransition();
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<BackupHistoryItem | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);

  async function refresh() {
    const r = await getBackupCenterStateAction();
    if (r.success) setState(r.data);
    else setMessage({ kind: "error", text: r.error });
  }

  function handleBackupNow() {
    setMessage(null);
    startTransition(async () => {
      const r = await createManualBackupAction();
      if (r.success) {
        setMessage({ kind: "success", text: `Backup ${r.backupId} created and verified RECOVERABLE (offsite: ${r.offsiteStatus ?? "n/a"}).` });
      } else {
        setMessage({ kind: "error", text: r.error });
      }
      await refresh();
    });
  }

  function handleVerify(row: BackupHistoryItem) {
    setBusyRow(row.id);
    startTransition(async () => {
      const r = await verifyBackupAction(row.id);
      if (r.success) {
        setMessage(
          r.recoverable
            ? { kind: "success", text: `Backup ${row.backupId} verified: RECOVERABLE.` }
            : { kind: "error", text: `Backup ${row.backupId} is NOT recoverable: ${r.checks.filter((c) => c.status === "FAIL").map((c) => c.check).join(", ")}` },
        );
        setExpanded(row.id);
      } else {
        setMessage({ kind: "error", text: r.error });
      }
      await refresh();
      setBusyRow(null);
    });
  }

  function handleTrial(row: BackupHistoryItem) {
    setBusyRow(row.id);
    startTransition(async () => {
      const r = await runRestoreTrialAction(row.id);
      if (r.success) {
        setMessage(
          r.ok
            ? { kind: "success", text: `Trial restore of ${row.backupId} passed (${r.tables} tables, ${r.dataRows} rows, rolled back).` }
            : { kind: "error", text: `Trial restore of ${row.backupId} failed: ${r.problems.join("; ")}` },
        );
      } else {
        setMessage({ kind: "error", text: r.error });
      }
      await refresh();
      setBusyRow(null);
    });
  }

  if (!state) {
    return (
      <div className="rounded-xl border border-accent-500/30 bg-accent-500/5 p-4 text-sm text-accent-500">
        Backup status could not be loaded. Try refreshing the page.
      </div>
    );
  }

  const s = state.summary;
  const readiness =
    s.freshness === "OK"
      ? { title: "Recovery readiness: READY", tone: "good" as const, text: "A verified, recoverable backup exists within the freshness window." }
      : s.freshness === "WARNING"
        ? { title: "Recovery readiness: AT RISK", tone: "warn" as const, text: `The newest recoverable backup is older than ${s.scheduler.thresholdHours} hours.` }
        : { title: "Recovery readiness: NOT READY", tone: "bad" as const, text: s.freshness === "NONE" ? "No recoverable backup exists. Legacy JSON-only backups cannot restore the database." : "The newest recoverable backup is critically old." };
  const mineActive = state.activeRestore.mine;
  const mineIsLive = mineActive && ["PENDING_CODE", "CODE_VERIFIED", "EXECUTION_CLAIMED", "EMERGENCY_BACKUP_RUNNING", "EMERGENCY_BACKUP_VERIFIED", "RESTORING", "POST_CHECKS"].includes(mineActive.status);

  return (
    <div className="flex flex-col gap-6">
      {message && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            message.kind === "success" ? "border-success-500/30 bg-success-500/5 text-success-600" : message.kind === "error" ? "border-accent-500/30 bg-accent-500/5 text-accent-500" : "border-sky-200 bg-sky-50 text-sky-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <section
        className={`flex items-start gap-3 rounded-xl border p-4 ${
          readiness.tone === "good" ? "border-success-500/30 bg-success-500/5" : readiness.tone === "warn" ? "border-amber-300 bg-amber-50" : "border-accent-500/30 bg-accent-500/5"
        }`}
      >
        {readiness.tone === "good" ? (
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success-600" aria-hidden="true" />
        ) : (
          <ShieldAlert className={`mt-0.5 size-5 shrink-0 ${readiness.tone === "warn" ? "text-amber-700" : "text-accent-500"}`} aria-hidden="true" />
        )}
        <div>
          <p className="text-sm font-semibold text-ink-900">{readiness.title}</p>
          <p className="text-sm text-ink-600">{readiness.text}</p>
          {!s.scheduler.endpointEnabled && (
            <p className="mt-1 text-xs text-amber-700">Automatic daily backups are not active: BACKUP_CRON_SECRET is not configured and no scheduler is calling the backup endpoint.</p>
          )}
          {!s.storage.outsideApplicationDirectory && (
            <p className="mt-1 text-xs text-amber-700">Backups are stored inside the application directory. Set BACKUP_STORAGE_DIR to a location that survives deployments.</p>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatusCard
          icon={<Clock className="size-5 text-primary-600" aria-hidden="true" />}
          label="Last recoverable backup"
          value={s.lastRecoverable ? formatDateTime(s.lastRecoverable.createdAt) : "None"}
          sub={s.lastRecoverable ? `${s.lastRecoverableAgeHours} h old · ${formatBytes(s.lastRecoverable.sizeBytes)}` : "No recoverable SQL backup yet"}
          tone={readiness.tone}
        />
        <StatusCard
          icon={<CheckCircle2 className="size-5 text-primary-600" aria-hidden="true" />}
          label="Last verification"
          value={s.lastVerification ? (s.lastVerification.recoverable ? "Recoverable" : "NOT recoverable") : "None yet"}
          sub={s.lastVerification ? `${s.lastVerification.backupId} · ${formatDateTime(s.lastVerification.at)}` : undefined}
          tone={s.lastVerification ? (s.lastVerification.recoverable ? "good" : "bad") : "default"}
        />
        <StatusCard
          icon={<FlaskConical className="size-5 text-primary-600" aria-hidden="true" />}
          label="Last restore test"
          value={s.lastRestoreTest ? formatDateTime(s.lastRestoreTest.at) : "Never"}
          sub={s.lastRestoreTest ? s.lastRestoreTest.backupId : state.restore.trialEnabled ? "Run a trial restore on a recoverable backup" : "Trial restores disabled"}
        />
        <StatusCard
          icon={<DatabaseZap className="size-5 text-primary-600" aria-hidden="true" />}
          label="Backups"
          value={`${s.recoverableCount} recoverable / ${s.backupCount} total`}
          sub={`${s.failedLast7Days} failed in the last 7 days${s.lastFailed ? ` · last failure ${formatDateTime(s.lastFailed.createdAt)}` : ""}`}
          tone={s.failedLast7Days > 0 ? "warn" : "default"}
        />
        <StatusCard
          icon={<CloudUpload className="size-5 text-primary-600" aria-hidden="true" />}
          label="Offsite (SFTP)"
          value={s.offsite.state === "CONFIGURED" ? (s.offsite.lastUpload?.status === "UPLOADED_VERIFIED" ? "Verified copy exists" : s.offsite.lastUpload?.status === "FAILED" ? "Last upload FAILED" : "Configured") : s.offsite.state.replace("_", " ").toLowerCase()}
          sub={s.offsite.issues[0] ?? (s.offsite.lastUpload ? `Last: ${s.offsite.lastUpload.backupId}` : "Backups are local-only until offsite is configured")}
          tone={s.offsite.lastUpload?.status === "FAILED" || s.offsite.state === "INCOMPLETE" ? "bad" : s.offsite.lastUpload?.status === "UPLOADED_VERIFIED" ? "good" : "warn"}
        />
        <StatusCard
          icon={<Clock className="size-5 text-primary-600" aria-hidden="true" />}
          label="Last scheduled backup"
          value={s.lastScheduled ? formatDateTime(s.lastScheduled.at) : "Never"}
          sub={s.lastScheduled ? RECOVERY_LABEL[s.lastScheduled.recoveryState]?.label : "Scheduler has not run yet"}
          tone={s.lastScheduled ? "default" : "warn"}
        />
        <StatusCard
          icon={<HardDrive className="size-5 text-primary-600" aria-hidden="true" />}
          label="Retention"
          value={s.retention.enabled ? "Automatic (conservative)" : "Disabled"}
          sub={`${s.retention.policy.dailyDays} daily · ${s.retention.policy.weeklyWeeks} weekly · ${s.retention.policy.monthlyMonths} monthly · ${s.retention.locallyPrunedCount} pruned`}
        />
        <StatusCard
          icon={<ShieldAlert className="size-5 text-primary-600" aria-hidden="true" />}
          label="Restore"
          value={state.restore.enabled && state.restore.configurationBlockers.length === 0 ? "Available (gated)" : "Disabled"}
          sub={state.restore.configurationBlockers[0] ?? `Backups up to ${state.restore.maxAgeDays} days old`}
          tone={state.restore.enabled && state.restore.configurationBlockers.length === 0 ? "default" : "warn"}
        />
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <Button onClick={handleBackupNow} loading={isPending && busyRow === null} disabled={isPending || s.locks.backupRunning}>
          <DatabaseZap className="size-4" aria-hidden="true" />
          {s.locks.backupRunning ? "Backup running…" : "Backup Now"}
        </Button>
        <Button variant="secondary" onClick={() => startTransition(refresh)} disabled={isPending}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Refresh
        </Button>
        {mineIsLive && (
          <Button variant="outline" onClick={() => setResumeOpen(true)}>
            Resume my restore request ({mineActive!.status.replace(/_/g, " ").toLowerCase()})
          </Button>
        )}
        {state.activeRestore.other && (
          <span className="text-sm text-amber-700">Another SUPER_ADMIN has an active restore request ({state.activeRestore.other.status}).</span>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-100 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-ink-900">Backup History</h2>
          <p className="text-xs text-ink-500">
            &ldquo;Integrity&rdquo; means size, SHA-256, gzip and framing verified. Only <strong>Recoverable</strong> / <strong>Restore-tested</strong> backups can be restored.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-3 py-2 font-medium" aria-label="Details" />
                <th className="px-3 py-2 font-medium">Date / time</th>
                <th className="px-3 py-2 font-medium">Commit</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">SQL</th>
                <th className="px-3 py-2 font-medium">Manifest (JSON)</th>
                <th className="px-3 py-2 font-medium">Integrity</th>
                <th className="px-3 py-2 font-medium">Recoverable</th>
                <th className="px-3 py-2 font-medium">Restore-tested</th>
                <th className="px-3 py-2 font-medium">Offsite</th>
                <th className="px-3 py-2 font-medium">Size</th>
                <th className="px-3 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {state.history.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-ink-400">
                    No backups yet — click &ldquo;Backup Now&rdquo; to create the first recoverable backup.
                  </td>
                </tr>
              )}
              {state.history.map((row) => {
                const rec = RECOVERY_LABEL[row.recoveryState];
                const off = OFFSITE_LABEL[row.offsiteStatus] ?? { label: row.offsiteStatus, tone: "gray" as BadgeTone };
                const canRestore = row.restoreBlockers.length === 0;
                const isOpen = expanded === row.id;
                return (
                  <Fragment key={row.id}>
                    <tr className={row.legacy ? "bg-amber-50/40" : undefined}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : row.id)}
                          aria-label={isOpen ? `Hide details for ${row.backupId}` : `Show details for ${row.backupId}`}
                          aria-expanded={isOpen}
                          className="rounded p-1 text-ink-400 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary-500"
                        >
                          {isOpen ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-ink-800">
                        <div>{formatDateTime(row.createdAt)}</div>
                        <div className="font-mono text-[11px] text-ink-400">{row.backupId}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-ink-500">{row.gitCommit ?? "—"}</td>
                      <td className="px-3 py-2">
                        <Badge tone={row.type === "PRE_RESTORE" ? "amber" : row.type === "SCHEDULED" ? "blue" : "gray"}>{row.type}</Badge>
                      </td>
                      <td className="px-3 py-2"><YesNo ok={row.sqlArtifact} /></td>
                      <td className="px-3 py-2"><YesNo ok={row.manifest} /></td>
                      <td className="px-3 py-2"><YesNo ok={row.integrityVerified} /></td>
                      <td className="px-3 py-2"><Badge tone={rec?.tone ?? "gray"}>{rec?.label ?? row.recoveryState}</Badge></td>
                      <td className="px-3 py-2">{row.restoreTested ? <YesNo ok label={formatDateTime(row.restoreTestedAt)} /> : <span className="text-ink-400">—</span>}</td>
                      <td className="px-3 py-2"><Badge tone={off.tone}>{off.label}</Badge></td>
                      <td className="px-3 py-2 text-ink-600">{formatBytes(row.sizeBytes)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          {!row.legacy && !row.localDeleted && (
                            <button
                              type="button"
                              onClick={() => handleVerify(row)}
                              disabled={isPending}
                              className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-ink-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {busyRow === row.id ? "Working…" : "Verify"}
                            </button>
                          )}
                          {state.restore.trialEnabled && (row.recoverable || row.trialFailed) && (
                            <button
                              type="button"
                              onClick={() => handleTrial(row)}
                              disabled={isPending || s.locks.restoreRunning}
                              className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-ink-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Trial restore
                            </button>
                          )}
                          {row.recoverable && (
                            <button
                              type="button"
                              onClick={() => setRestoreTarget(row)}
                              disabled={!canRestore || isPending}
                              title={canRestore ? undefined : row.restoreBlockers.join(" ")}
                              className="rounded-md border border-accent-500/40 px-2 py-1 text-xs font-medium text-accent-500 hover:bg-accent-500/5 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Restore…
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={12} className="bg-gray-50/60 px-6 py-3 text-xs text-ink-600">
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="space-y-1">
                              <p><span className="font-semibold">Status:</span> {row.status}{row.failureStage ? ` (failed at ${row.failureStage})` : ""}</p>
                              {row.errorMessage && <p className="text-accent-500">{row.errorMessage}</p>}
                              <p><span className="font-semibold">SHA-256:</span> <span className="break-all font-mono">{row.sha256 ?? "—"}</span></p>
                              <p><span className="font-semibold">Schema:</span> {row.migrationCount ?? "—"} migrations, head {row.migrationsHead ?? "—"} · {row.tableCount ?? "—"} tables · {row.totalRows ?? "—"} rows</p>
                              <p><span className="font-semibold">Verified:</span> {formatDateTime(row.verifiedAt)}</p>
                              {row.offsiteError && <p className="text-accent-500">Offsite: {row.offsiteError}</p>}
                              {row.localDeleted && <p>Local artifact pruned by retention: {row.retentionNote}</p>}
                              {row.recoverable && row.restoreBlockers.length > 0 && (
                                <div>
                                  <p className="font-semibold">Restore unavailable because:</p>
                                  <ul className="list-disc pl-5">{row.restoreBlockers.map((b) => <li key={b}>{b}</li>)}</ul>
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="mb-1 font-semibold">Verification checks</p>
                              {row.verificationChecks.length === 0 ? (
                                <p className="text-ink-400">{row.legacy ? "Legacy backup — produced by the retired JSON-only pipeline and never recoverable." : "Not verified yet."}</p>
                              ) : (
                                <ul className="space-y-0.5">
                                  {row.verificationChecks.map((c) => (
                                    <li key={c.check} className="flex gap-2">
                                      <span className={c.status === "PASS" ? "text-success-600" : "text-accent-500"}>{c.status}</span>
                                      <span className="font-medium">{c.check}</span>
                                      <span className="text-ink-400">{c.details}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Backups cover the Bitoron application schema only (Supabase auth/storage/realtime are managed by Supabase). Hostinger&apos;s daily website
          backup is a separate hosting-level layer and is not a substitute for these verified database backups. Passwords, connection strings,
          authorization codes and SFTP credentials are never shown here.
        </p>
      </section>

      {(restoreTarget || (resumeOpen && mineActive)) && (
        <RestoreWizard
          backup={restoreTarget ?? state.history.find((h) => h.id === mineActive?.backupId) ?? null}
          initialRequest={restoreTarget ? null : mineActive}
          currentAdminEmail={currentAdminEmail}
          onClose={() => {
            setRestoreTarget(null);
            setResumeOpen(false);
            void refresh();
          }}
        />
      )}
    </div>
  );
}
