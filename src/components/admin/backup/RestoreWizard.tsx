"use client";

import { useEffect, useRef, useState } from "react";
import { X, ShieldAlert, Loader2, CheckCircle2, XCircle, HelpCircle } from "lucide-react";
import {
  getBackupDetailAction,
  requestRestoreAction,
  verifyRestoreCodeAction,
  beginRestoreAction,
  getRestoreStatusAction,
  abortRestoreAction,
} from "@/app/actions/admin/backupActions";
import type { BackupHistoryRow } from "@/app/actions/admin/backupActions";

type WizardStep =
  | "PREVIEW"
  | "CONFIRM"
  | "REQUESTING_CODE"
  | "ENTER_CODE"
  | "READY_TO_RESTORE"
  | "EXECUTING"
  | "COMPLETED"
  | "FAILED";

interface Props {
  backup: BackupHistoryRow;
  currentAdminEmail: string;
  onClose: () => void;
}

const CONFIRM_PHRASE = "RESTORE PRODUCTION DATABASE";

const EXECUTING_LABELS: Record<string, string> = {
  CODE_VERIFIED: "Authorized — ready to begin",
  EMERGENCY_BACKUP_RUNNING: "Creating mandatory emergency backup…",
  EMERGENCY_BACKUP_VERIFIED: "Emergency backup verified — restoring…",
  RESTORING: "Restoring selected backup…",
  POST_CHECKS: "Running post-restore health checks…",
};

export default function RestoreWizard({ backup, currentAdminEmail, onClose }: Props) {
  const [step, setStep] = useState<WizardStep>("PREVIEW");
  const [detail, setDetail] = useState<Extract<Awaited<ReturnType<typeof getBackupDetailAction>>, { success: true }>["data"] | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [healthChecks, setHealthChecks] = useState<Array<{ check: string; status: string; details: string }> | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    getBackupDetailAction(backup.timestampId).then((r) => {
      if (r.success) setDetail(r.data);
    });
  }, [backup.timestampId]);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  function startPolling(id: string) {
    pollRef.current = setInterval(async () => {
      const result = await getRestoreStatusAction(id);
      if (!result.success || !result.data) return;
      const s = result.data.request.status;
      setRestoreStatus(s);
      if (result.data.request.healthChecks) {
        setHealthChecks(result.data.request.healthChecks as never);
      }
      if (s === "COMPLETED") {
        setStep("COMPLETED");
        if (pollRef.current) clearInterval(pollRef.current);
      } else if (s === "FAILED" || s === "ABORTED" || s === "UNKNOWN_RECOVERY_REQUIRED") {
        setStep("FAILED");
        setError(result.data.request.failureReason ?? s);
        if (pollRef.current) clearInterval(pollRef.current);
      }
    }, 3000);
  }

  async function handleRequestCode() {
    setBusy(true);
    setError(null);
    setStep("REQUESTING_CODE");
    const result = await requestRestoreAction(backup.id!);
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? "Failed to request authorization.");
      setStep("CONFIRM");
      return;
    }
    setRequestId(result.requestId);
    setStep("ENTER_CODE");
  }

  async function handleVerifyCode() {
    if (!requestId) return;
    setBusy(true);
    setError(null);
    const result = await verifyRestoreCodeAction(requestId, code);
    setBusy(false);
    if (!result.success) {
      setError(`Code rejected: ${result.error}`);
      return;
    }
    setStep("READY_TO_RESTORE");
  }

  async function handleBeginRestore() {
    if (!requestId) return;
    setBusy(true);
    setError(null);
    const result = await beginRestoreAction(requestId);
    setBusy(false);
    if (!result.success) {
      setError(result.error ?? "Failed to start the restore executor.");
      return;
    }
    setStep("EXECUTING");
    setRestoreStatus("EMERGENCY_BACKUP_RUNNING");
    startPolling(requestId);
  }

  async function handleAbort() {
    if (!requestId) return;
    await abortRestoreAction(requestId);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink-900">
            <ShieldAlert className="size-5 text-red-600" aria-hidden="true" />
            Restore Database — {backup.timestampId}
          </h2>
          {(step === "PREVIEW" || step === "CONFIRM") && (
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-ink-400 hover:bg-gray-50">
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        {step === "PREVIEW" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-600">
              This will replace the entire production database with the contents of this backup. Review the details below
              before continuing.
            </p>
            <dl className="grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-4 text-sm">
              <dt className="text-ink-500">Git commit at backup time</dt>
              <dd className="font-mono text-ink-800">{detail?.entry.gitCommit ?? "—"}</dd>
              <dt className="text-ink-500">Backup size</dt>
              <dd className="text-ink-800">{detail?.entry.totalSizeKb ?? "—"} KB</dd>
              <dt className="text-ink-500">Checksum recorded</dt>
              <dd className="font-mono text-xs text-ink-800">{detail?.record?.sha256 ?? "not recorded"}</dd>
              <dt className="text-ink-500">Verified</dt>
              <dd className="text-ink-800">{detail?.record?.status === "COMPLETED" ? "Yes" : "No — cannot restore from an unverified backup"}</dd>
            </dl>
            {detail?.metadata?.rowCounts && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-500">Row counts at backup time</p>
                <div className="grid max-h-40 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-gray-100 p-3 text-xs sm:grid-cols-3">
                  {Object.entries(detail.metadata.rowCounts).map(([table, count]) => (
                    <div key={table} className="flex justify-between gap-2">
                      <span className="text-ink-500">{table}</span>
                      <span className="font-mono text-ink-800">{String(count)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-gray-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep("CONFIRM")}
                disabled={detail?.record?.status !== "COMPLETED"}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
              >
                Continue to confirmation
              </button>
            </div>
          </div>
        )}

        {step === "CONFIRM" && (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">This is destructive and cannot be undone by clicking a button.</p>
              <p className="mt-1">
                A fresh emergency backup will be created and verified automatically before anything is touched — if that
                step fails for any reason, the restore will not proceed. All active sessions will be invalidated
                (users, including you, will be logged out).
              </p>
            </div>
            <label className="text-sm text-ink-700">
              Type <span className="font-mono font-semibold">{CONFIRM_PHRASE}</span> to continue:
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                autoComplete="off"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStep("PREVIEW")} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-gray-50">
                Back
              </button>
              <button
                type="button"
                onClick={handleRequestCode}
                disabled={confirmText !== CONFIRM_PHRASE || busy}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
              >
                Send authorization code to {currentAdminEmail || "my email"}
              </button>
            </div>
          </div>
        )}

        {step === "REQUESTING_CODE" && <CenteredSpinner label="Sending authorization code…" />}

        {step === "ENTER_CODE" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-600">
              An 8-digit code was emailed to {currentAdminEmail || "your address"}. It expires in 10 minutes and can be
              used once. Three wrong attempts cancels this request entirely.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="00000000"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              autoComplete="off"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={handleAbort} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-gray-50">
                Cancel restore
              </button>
              <button
                type="button"
                onClick={handleVerifyCode}
                disabled={code.length !== 8 || busy}
                className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-40"
              >
                Verify code
              </button>
            </div>
          </div>
        )}

        {step === "READY_TO_RESTORE" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden="true" /> Authorization confirmed.
            </div>
            <p className="text-sm text-ink-600">
              Starting the restore will run out-of-process: emergency backup first (must succeed and verify), then the
              restore itself, then automated health checks. You can leave this open to watch progress.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={handleAbort} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-gray-50">
                Cancel restore
              </button>
              <button
                type="button"
                onClick={handleBeginRestore}
                disabled={busy}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
              >
                Begin restore
              </button>
            </div>
          </div>
        )}

        {step === "EXECUTING" && (
          <div className="flex flex-col items-center gap-4 py-4">
            <Loader2 className="size-8 animate-spin text-primary-600" aria-hidden="true" />
            <p className="text-sm font-medium text-ink-800">{EXECUTING_LABELS[restoreStatus ?? ""] ?? "Working…"}</p>
            <p className="text-xs text-ink-500">This page updates automatically — do not close the tab, but it is safe to if you must; the restore runs independently of this browser.</p>
          </div>
        )}

        {step === "COMPLETED" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="size-6" aria-hidden="true" />
              <p className="text-base font-semibold">Restore completed and all health checks passed.</p>
            </div>
            {healthChecks && <HealthCheckList checks={healthChecks} />}
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
                Close
              </button>
            </div>
          </div>
        )}

        {step === "FAILED" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-red-700">
              {restoreStatus === "UNKNOWN_RECOVERY_REQUIRED" ? (
                <HelpCircle className="size-6" aria-hidden="true" />
              ) : (
                <XCircle className="size-6" aria-hidden="true" />
              )}
              <p className="text-base font-semibold">
                {restoreStatus === "UNKNOWN_RECOVERY_REQUIRED" ? "Outcome could not be determined — manual review required." : "Restore did not complete successfully."}
              </p>
            </div>
            <p className="text-sm text-ink-600">{error}</p>
            {healthChecks && <HealthCheckList checks={healthChecks} />}
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-gray-50">
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CenteredSpinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8">
      <Loader2 className="size-6 animate-spin text-primary-600" aria-hidden="true" />
      <p className="text-sm text-ink-600">{label}</p>
    </div>
  );
}

function HealthCheckList({ checks }: { checks: Array<{ check: string; status: string; details: string }> }) {
  return (
    <ul className="flex flex-col gap-1 rounded-lg border border-gray-100 p-3 text-xs">
      {checks.map((c) => (
        <li key={c.check} className="flex items-center justify-between gap-2">
          <span className="text-ink-600">{c.check}</span>
          <span className={c.status === "PASS" ? "font-medium text-emerald-700" : "font-medium text-red-600"}>{c.status}</span>
        </li>
      ))}
    </ul>
  );
}
