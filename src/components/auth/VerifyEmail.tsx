"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, MailCheck, XCircle } from "lucide-react";
import Button from "@/components/ui/Button";
import { useAuth } from "@/components/auth/AuthProvider";

interface VerifyEmailProps {
  token?: string;
}

type VerifyStatus = "pending" | "verifying" | "success" | "error";

export default function VerifyEmail({ token }: VerifyEmailProps) {
  const { verifyEmail } = useAuth();
  const [status, setStatus] = useState<VerifyStatus>(token ? "verifying" : "pending");
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyEmail(token).then((result) => {
      if (active) setStatus(result.ok ? "success" : "error");
    });
    return () => {
      active = false;
    };
  }, [token, verifyEmail]);

  if (status === "verifying") {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <Loader2 className="size-8 animate-spin text-primary-600" aria-hidden="true" />
        <p className="text-sm text-ink-600">Verifying your email…</p>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-success-500/10 text-success-600">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink-600">
          Your email has been verified. Thanks for confirming your account!
        </p>
        <Button href="/">Continue to Bitoron</Button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-accent-500/10 text-accent-500">
          <XCircle className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink-600">
          We couldn&apos;t verify this link. It may have expired.
        </p>
        <Link
          href="/login"
          className="text-sm font-semibold text-primary-600 hover:text-primary-700"
        >
          Back to login
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-50 text-primary-600">
        <MailCheck className="size-6" aria-hidden="true" />
      </span>
      <p className="text-sm text-ink-600">
        We&apos;ve sent a verification link to your email. Open it to confirm your account.
      </p>
      {resent ? (
        <p className="text-sm font-medium text-success-600">Verification email sent.</p>
      ) : (
        <Button type="button" variant="outline" onClick={() => setResent(true)}>
          Resend verification email
        </Button>
      )}
      <Link href="/" className="text-sm font-semibold text-ink-500 hover:text-primary-600">
        Back to home
      </Link>
    </div>
  );
}
