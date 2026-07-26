import Link from "next/link";
import { ArrowLeft, Home, Search } from "lucide-react";
import Container from "@/components/ui/Container";

export default function NotFound() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center py-16">
      <Container className="max-w-md text-center">
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-primary-50 text-primary-600 shadow-sm">
          <Search className="size-10" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm text-ink-500">
          The page or product you are looking for might have been moved, renamed, or is temporarily unavailable.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <Home className="size-4" aria-hidden="true" />
            Back to Home
          </Link>
          <Link
            href="/products"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-6 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Browse Catalog
          </Link>
        </div>
      </Container>
    </div>
  );
}
