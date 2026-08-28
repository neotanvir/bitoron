"use client";

import { useState, useTransition } from "react";
import { RefreshCw, DatabaseZap, ShieldAlert, CheckCircle2, XCircle, Clock, AlertTriangle } from "lucide-react";
import {
  createManualBackupAction,
  getBackupStatusAction,
  getBackupHistoryAction,
  reverifyBackupAction,
  type BackupStatusSummary,
  type BackupHistoryRow,
} from "@/app/actions/admin/backupActions";
import RestoreWizard from "./RestoreWizard";

interface Props {
  currentAdminEmail: string;
  initialStatus: BackupStatusSummary | null;
  initialHistory: BackupHistoryRow[];
}

export default function BackupRecoveryCenter({ currentAdminEmail, initialStatus, initialHistory }: Props) {
  const [status, setStatus] = useState(initialStatus);
  const [history, setHistory] = useState(initialHistory);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [restoreTarget, setRestoreTarget] = useState<BackupHistoryRow | null>(null);

  async function refresh() {
    const [s, h] = await Promise.all([getBackupStatusAction(), getBackupHistoryAction()]);
    if (s.success) setStatus(s.data ?? null);
    if (h.success) setHistory(h.data ?? []);
  }

  function handleBackupNow() {
    setMessage(null);
    startTransition(async () => {
      const result = await createManualBackupAction();
      if (result.success) {
        setMessage({ kind: "success", text: `Backup ${result.timestampId} completed and verified.` });
      } else {
        setMessage({ kind: "error", text: `Backup failed: ${result.error ?? "unknown error"}. Not reported as successful.` });
      }
      await refresh();
    });
  }

  function handleReverify(id: string) {
    startTransition(async () => {
      const result = await reverifyBackupAction(id);
      setMessage(
        result.success
          ? { kind: "success", text: "Verification passed." }
          : { kind: "error", text: `Verification failed: ${result.error ?? "one or more checks failed"}.` },
      );
      await refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            message.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Current status */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatusCard
          icon={<Clock className="size-5 text-primary-600" aria-hidden="true" />}
          label="Last successful backup"
          value={status?.lastSuccessfulBackup ? new Date(status.lastSuccessfulBackup.timestamp).toLocaleString() : "None yet"}
          sub={status?.lastSuccessfulBackup ? `${status.lastSuccessfulBackup.totalSizeKb} KB` : undefined}
        />
        <StatusCard
          icon={
            status?.lastVerification?.passed ? (
              <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
            ) : (
              <XCircle className="size-5 text-red-600" aria-hidden="true" />
            )
          }
          label="Last verification"
          value={status?.lastVerification ? (status.lastVerification.passed ? "Passed" : "Failed") : "None yet"}
          sub={status?.lastVerification ? new Date(status.lastVerification.verifiedAt).toLocaleString() : undefined}
        />
        <StatusCard
          icon={<DatabaseZap className="size-5 text-primary-600" aria-hidden="true" />}
          label="Backup count"
          value={String(status?.backupCount ?? 0)}
        />
        <StatusCard
          icon={<ShieldAlert className={`size-5 ${status?.hostingerConfigured ? "text-emerald-600" : "text-amber-600"}`} aria-hidden="true" />}
          label="Hostinger offsite"
          value={status?.hostingerConfigured ? "Configured" : "Not configured"}
          sub={status?.hostingerConfigured ? undefined : "Backups are local-only until SFTP env vars are set."}
        />
      </section>

      {/* Actions */}
      <section className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleBackupNow}
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
        >
          <DatabaseZap className="size-4" aria-hidden="true" />
          {isPending ? "Working…" : "Backup Now"}
        </button>
        <button
          type="button"
          onClick={() => startTransition(refresh)}
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-ink-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Refresh
        </button>
      </section>

      {/* History */}
      <section className="overflow-hidden rounded-xl border border-gray-100">
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-ink-900">Backup History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-4 py-2 font-medium">Date / time</th>
                <th className="px-4 py-2 font-medium">Commit</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">SQL dump</th>
                <th className="px-4 py-2 font-medium">JSON snapshot</th>
                <th className="px-4 py-2 font-medium">Verified</th>
                <th className="px-4 py-2 font-medium">Offsite</th>
                <th className="px-4 py-2 font-medium">Size</th>
                <th className="px-4 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {history.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-ink-400">
                    No backups yet — click &ldquo;Backup Now&rdquo; to create the first one.
                  </td>
                </tr>
              )}
              {history.map((row) => (
                <tr key={row.timestampId}>
                  <td className="px-4 py-2 text-ink-800">{new Date(row.timestamp).toLocaleString()}</td>
                  <td className="px-4 py-2 font-mono text-xs text-ink-500">{row.gitCommit}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        row.type === "PRE_RESTORE" ? "bg-amber-50 text-amber-700" : "bg-primary-50 text-primary-700"
                      }`}
                    >
                      {row.type}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <Badge ok={row.sqlDumpPresent} />
                  </td>
                  <td className="px-4 py-2">
                    <Badge ok={row.jsonSnapshotPresent} />
                  </td>
                  <td className="px-4 py-2">{row.verified === null ? <Muted text="—" /> : <Badge ok={row.verified} />}</td>
                  <td className="px-4 py-2">
                    <Badge ok={row.sftpUploaded} />
                  </td>
                  <td className="px-4 py-2 text-ink-600">{row.totalSizeKb} KB</td>
                  <td className="px-4 py-2">
                    <div className="flex gap-2">
                      {row.id && (
                        <button
                          type="button"
                          onClick={() => handleReverify(row.id!)}
                          className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-ink-600 hover:bg-gray-50"
                        >
                          Verify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(row)}
                        disabled={row.verified !== true}
                        className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                        title={row.verified !== true ? "Only a verified backup can be restored" : undefined}
                      >
                        Restore…
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Passwords, connection strings, API keys, and SMTP/SFTP credentials are never shown on this page or returned by
          any action here — only file names, sizes, timestamps, and pass/fail results.
        </p>
      </section>

      {restoreTarget && (
        <RestoreWizard
          backup={restoreTarget}
          currentAdminEmail={currentAdminEmail}
          onClose={() => {
            setRestoreTarget(null);
            void refresh();
          }}
        />
      )}
    </div>
  );
}

function StatusCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-100 p-4">
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold text-ink-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
    </div>
  );
}

function Badge({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-emerald-700">
      <CheckCircle2 className="size-3.5" aria-hidden="true" /> Yes
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-red-600">
      <XCircle className="size-3.5" aria-hidden="true" /> No
    </span>
  );
}

function Muted({ text }: { text: string }) {
  return <span className="text-ink-400">{text}</span>;
}
