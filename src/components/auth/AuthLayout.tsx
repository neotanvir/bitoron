import Link from "next/link";
import type { ReactNode } from "react";
import Container from "@/components/ui/Container";

interface AuthLayoutProps {
  children: ReactNode;
}

/** Centered, narrow layout wrapper for the auth pages. */
export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="py-10 sm:py-16">
      <Container className="flex flex-col items-center">
        <Link
          href="/"
          className="mb-6 text-xl font-extrabold tracking-tight text-primary-600"
        >
          Bitoron<span className="text-ink-900">.bd</span>
        </Link>
        <div className="w-full max-w-md">{children}</div>
      </Container>
    </div>
  );
}
