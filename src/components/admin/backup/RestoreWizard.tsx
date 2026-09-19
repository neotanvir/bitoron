"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, HelpCircle, Loader2, ShieldAlert, XCircle } from "lucide-react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import {
  abortRestoreAction,
  beginRestoreAction,
  getRestoreStatusAction,
  requestRestoreAction,
  resendRestoreCodeAction,
  verifyRestoreCodeAction,
} from "@/app/actions/admin/backupActions";
import type { BackupHistoryItem } from "@/lib/backup/monitoring";
import type { RestoreRequestDTO } from "@/lib/backup/restoreDto";
import type { RestoreLogEntry } from "@/lib/backup/restoreLog";
import {
  RESTORE_CODE_LENGTH,
  RESTORE_CODE_MAX_ATTEMPTS,
  RESTORE_CODE_MAX_SENDS,
  RESTORE_CODE_TTL_MINUTES,
} from "@/lib/backup/restoreLimits";

interface Props {
  backup: BackupHistoryItem | null;
  /** An existing request to resume (e.g. after a browser refresh). */
  initialRequest: RestoreRequestDTO | null;
  currentAdminEmail: string;
  onClose: () => void;
}

type Step = "PREVIEW" | "CONFIRM" | "ENTER_CODE" | "READY" | "EXECUTING" | "RESULT";

const CONFIRM_PHRASE = "RESTORE PRODUCTION DATABASE";

const EXECUTING = ["EXECUTION_CLAIMED", "EMERGENCY_BACKUP_RUNNING", "EMERGENCY_BACKUP_VERIFIED", "RESTORING", "POST_CHECKS"];

const STAGE_LABEL: Record<string, string> = {
  EXECUTION_CLAIMED: "Authorized and claimed — re-checking preconditions and target backup integrity…",
  EMERGENCY_BACKUP_RUNNING: "Creating and verifying the mandatory emergency backup (must be RECOVERABLE)…",
  EMERGENCY_BACKUP_VERIFIED: "Emergency backup is recoverable — starting the restore transaction…",
  RESTORING: "Loading the backup into an isolated staging schema, validating, and swapping in one transaction…",
  POST_CHECKS: "Restore committed — running post-restore health checks…",
};

function stepForStatus(status: string): Step {
  if (status === "PENDING_CODE") return "ENTER_CODE";
  if (status === "CODE_VERIFIED") return "READY";
  if (EXECUTING.includes(status)) return "EXECUTING";
  return "RESULT";
}

export default function RestoreWizard({ backup, initialRequest, currentAdminEmail, onClose }: Props) {
  const [request, setRequest] = useState<RestoreRequestDTO | null>(initialRequest);
  const [step, setStep] = useState<Step>(initialRequest ? stepForStatus(initialRequest.status) : "PREVIEW");
  const [confirmText, setConfirmText] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<RestoreLogEntry[]>([]);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const busyRef = useRef(false);

  const stopPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  };

  const poll = useCallback(async (id: string) => {
    const r = await getRestoreStatusAction(id);
    if (!r.success) return;
    setRequest(r.data.request);
    setLog(r.data.log);
    const next = stepForStatus(r.data.request.status);
    setStep(next);
    if (next !== "EXECUTING") stopPolling();
  }, []);

  useEffect(() => {
    if (step === "EXECUTING" && request && !pollRef.current) {
      pollRef.current = setInterval(() => void poll(request.id), 3000);
      void poll(request.id);
    }
    return undefined;
  }, [step, request, poll]);

  useEffect(() => () => stopPolling(), []);

  /** Single-flight guard: a second click while a call is in flight does nothing (the server is atomic too). */
  async function guarded(fn: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const requestCode = () =>
    guarded(async () => {
      if (!backup) return;
      const r = await requestRestoreAction(backup.id);
      if (!r.success) {
        setError(r.error);
        return;
      }
      setRequest(r.request);
      setStep("ENTER_CODE");
    });

  const resend = () =>
    guarded(async () => {
      if (!request) return;
      const r = await resendRestoreCodeAction(request.id);
      if (!r.success) setError(r.error);
      else setRequest(r.request);
    });

  const verify = () =>
    guarded(async () => {
      if (!request) return;
      const r = await verifyRestoreCodeAction(request.id, code);
      if (!r.success) {
        setError(r.error);
        if (r.reason === "TOO_MANY_ATTEMPTS" || r.reason === "EXPIRED" || r.reason === "WRONG_STATE") await poll(request.id);
        return;
      }
      setRequest(r.request);
      setStep("READY");
    });

  const begin = () =>
    guarded(async () => {
      if (!request) return;
      const r = await beginRestoreAction(request.id);
      if (!r.success) {
        setError(r.error);
        await poll(request.id);
        return;
      }
      setRequest(r.request);
      setStep("EXECUTING");
    });

  const abort = () =>
    guarded(async () => {
      if (request) {
        const r = await abortRestoreAction(request.id);
        if (!r.success) {
          setError(r.error);
          return;
        }
      }
      onClose();
    });

  const canClose = step !== "EXECUTING";
  const status = request?.status ?? null;

  return (
    <Modal
      open
      size="lg"
      onClose={() => (canClose ? onClose() : undefined)}
      title={`Restore application database${backup ? ` — ${backup.backupId}` : ""}`}
      description="Destructive. Replaces every Bitoron application table with the selected backup."
    >
      <div className="flex flex-col gap-4">
        {error && <div className="rounded-lg border border-accent-500/30 bg-accent-500/5 px-3 py-2 text-sm text-accent-500">{error}</div>}

        {step === "PREVIEW" && backup && (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-gray-50 p-4 text-sm">
              <dt className="text-ink-500">Backup created</dt>
              <dd className="text-ink-800">{new Date(backup.createdAt).toLocaleString()} ({backup.type})</dd>
              <dt className="text-ink-500">Application commit</dt>
              <dd className="font-mono text-ink-800">{backup.gitCommit ?? "—"}</dd>
              <dt className="text-ink-500">Recovery state</dt>
              <dd className="text-ink-800">{backup.recoveryState}{backup.restoreTested ? " (restore-tested)" : ""}</dd>
              <dt className="text-ink-500">Schema version</dt>
              <dd className="text-ink-800">{backup.migrationCount} migrations · head {backup.migrationsHead}</dd>
              <dt className="text-ink-500">Contents</dt>
              <dd className="text-ink-800">{backup.tableCount} tables · {backup.totalRows} rows</dd>
              <dt className="text-ink-500">SHA-256</dt>
              <dd className="break-all font-mono text-xs text-ink-800">{backup.sha256}</dd>
              <dt className="text-ink-500">Offsite copy</dt>
              <dd className="text-ink-800">{backup.offsiteStatus}</dd>
            </dl>
            <div className="rounded-lg border border-gray-200 p-4 text-sm text-ink-700">
              <p className="font-semibold text-ink-900">What will happen</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>The target backup&apos;s SHA-256 and structure are re-verified at execution time.</li>
                <li>A fresh <strong>emergency backup</strong> is created and must verify as RECOVERABLE — otherwise nothing is restored.</li>
                <li>All tables in the application schema (<code>public</code>) are replaced with this backup, in <strong>one PostgreSQL transaction</strong>. Any failure rolls back completely.</li>
                <li>Kept as they are: backup/restore bookkeeping. Never touched: Supabase auth, storage, realtime.</li>
                <li>Sessions are not restored — <strong>everyone, including you, must sign in again</strong>.</li>
                <li>Data written after the emergency backup is taken will be lost.</li>
              </ul>
            </div>
            {backup.restoreBlockers.length > 0 && (
              <div className="rounded-lg border border-accent-500/30 bg-accent-500/5 p-3 text-sm text-accent-500">
                <p className="font-semibold">This backup cannot be restored right now:</p>
                <ul className="list-disc pl-5">{backup.restoreBlockers.map((b) => <li key={b}>{b}</li>)}</ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>Cancel</Button>
              <Button variant="dark" onClick={() => setStep("CONFIRM")} disabled={backup.restoreBlockers.length > 0}>
                Continue
              </Button>
            </div>
          </>
        )}

        {step === "CONFIRM" && (
          <>
            <div className="flex gap-2 rounded-lg border border-accent-500/30 bg-accent-500/5 p-4 text-sm text-accent-500">
              <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <p>
                This replaces the production application database. A {RESTORE_CODE_LENGTH}-digit authorization code will be emailed to your verified account
                address <strong>{currentAdminEmail || ""}</strong>. It is valid for {RESTORE_CODE_TTL_MINUTES} minutes, once, and only in this browser session.
                The other administrators are notified that a restore was requested. You must have signed in recently.
              </p>
            </div>
            <label className="text-sm text-ink-700">
              Type <span className="font-mono font-semibold">{CONFIRM_PHRASE}</span> to continue:
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-500"
                autoComplete="off"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setStep("PREVIEW")} disabled={busy}>Back</Button>
              <Button variant="dark" onClick={requestCode} loading={busy} disabled={confirmText !== CONFIRM_PHRASE || busy}>
                Send authorization code
              </Button>
            </div>
          </>
        )}

        {step === "ENTER_CODE" && request && (
          <>
            <p className="text-sm text-ink-600">
              Paste or type the {RESTORE_CODE_LENGTH}-digit code sent to {currentAdminEmail || "your email"}. Attempts left:{" "}
              {Math.max(0, RESTORE_CODE_MAX_ATTEMPTS - request.codeAttempts)} of {RESTORE_CODE_MAX_ATTEMPTS}. Code expires{" "}
              {request.codeExpiresAt ? new Date(request.codeExpiresAt).toLocaleTimeString() : "soon"}.
            </p>
            <input
              type="text"
              inputMode="numeric"
              value={code}
              // Strip spaces/dashes BEFORE limiting the length, so a pasted "1234 5678" keeps all digits.
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, RESTORE_CODE_LENGTH))}
              placeholder={"0".repeat(RESTORE_CODE_LENGTH)}
              aria-label="Authorization code"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] focus-visible:outline-2 focus-visible:outline-primary-500"
              autoComplete="one-time-code"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={abort} disabled={busy}>Cancel restore</Button>
              <Button variant="secondary" onClick={resend} disabled={busy || request.codeSendCount >= RESTORE_CODE_MAX_SENDS}>Resend code</Button>
              <Button onClick={verify} loading={busy} disabled={code.length !== RESTORE_CODE_LENGTH || busy}>Verify code</Button>
            </div>
          </>
        )}

        {step === "READY" && request && (
          <>
            <div className="flex items-center gap-2 rounded-lg border border-success-500/30 bg-success-500/5 px-3 py-2 text-sm text-success-600">
              <CheckCircle2 className="size-4" aria-hidden="true" /> Authorization confirmed. Begin before{" "}
              {request.authorizedUntil ? new Date(request.authorizedUntil).toLocaleTimeString() : "the window closes"}.
            </div>
            <p className="text-sm text-ink-600">
              The restore runs on the server and continues if you close this dialog. You can come back to this page to follow it.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={abort} disabled={busy}>Cancel restore</Button>
              <Button variant="dark" onClick={begin} loading={busy} disabled={busy}>Begin restore</Button>
            </div>
          </>
        )}

        {step === "EXECUTING" && (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <Loader2 className="size-8 animate-spin text-primary-600" aria-hidden="true" />
            <p className="text-sm font-medium text-ink-800">{STAGE_LABEL[status ?? ""] ?? "Working…"}</p>
            <p className="text-xs text-ink-500">Do not start another restore. This view updates automatically.</p>
          </div>
        )}

        {step === "RESULT" && request && (
          <>
            <div className={`flex items-center gap-2 ${status === "COMPLETED" ? "text-success-600" : "text-accent-500"}`}>
              {status === "COMPLETED" ? (
                <CheckCircle2 className="size-6" aria-hidden="true" />
              ) : status === "UNKNOWN_RECOVERY_REQUIRED" ? (
                <HelpCircle className="size-6" aria-hidden="true" />
              ) : (
                <XCircle className="size-6" aria-hidden="true" />
              )}
              <p className="text-base font-semibold">
                {status === "COMPLETED"
                  ? "Restore completed and every health check passed."
                  : status === "RESTORED_HEALTH_CHECK_FAILED"
                    ? "Restore COMMITTED, but health checks failed — investigate now."
                    : status === "UNKNOWN_RECOVERY_REQUIRED"
                      ? "Outcome requires manual review."
                      : status === "EXPIRED"
                        ? "This request expired."
                        : status === "ABORTED"
                          ? "This request was cancelled."
                          : "Restore did not run or was rolled back — application data unchanged."}
              </p>
            </div>
            {request.failureReason && <p className="text-sm text-ink-600">{request.failureReason}</p>}
            {request.emergencyBackupId && <p className="text-xs text-ink-500">Emergency backup record: {request.emergencyBackupId}</p>}
            {Array.isArray(request.healthChecks) && (
              <ul className="flex flex-col gap-1 rounded-lg border border-gray-100 p-3 text-xs">
                {(request.healthChecks as Array<{ check: string; status: string; details: string }>).map((c) => (
                  <li key={c.check} className="flex items-center justify-between gap-2">
                    <span className="text-ink-600">{c.check}</span>
                    <span className={c.status === "PASS" ? "font-medium text-success-600" : "font-medium text-accent-500"}>{c.status}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end">
              <Button variant="secondary" onClick={onClose}>Close</Button>
            </div>
          </>
        )}

        {log.length > 0 && (
          <details className="rounded-lg border border-gray-100 p-3 text-xs text-ink-600">
            <summary className="cursor-pointer font-semibold">External restore log ({log.length} events)</summary>
            <ol className="mt-2 space-y-0.5">
              {log.map((e, i) => (
                <li key={`${e.timestamp}-${i}`}>
                  <span className="font-mono text-ink-400">{new Date(e.timestamp).toLocaleTimeString()}</span> {e.event}
                  {e.failureReason ? ` — ${e.failureReason}` : ""}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </Modal>
  );
}
