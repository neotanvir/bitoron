import type { ReactNode } from "react";
import Container from "@/components/ui/Container";
import Breadcrumb, { type BreadcrumbItem } from "@/components/ui/Breadcrumb";

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: BreadcrumbItem[];
  children?: ReactNode;
}

/** Shared header for static content pages: breadcrumb, title, and lead text. */
export default function PageHeader({ title, description, breadcrumb, children }: PageHeaderProps) {
  return (
    <div className="border-b border-gray-100 bg-gray-50/60 py-8 sm:py-10">
      <Container className="flex flex-col gap-4">
        {breadcrumb && <Breadcrumb items={breadcrumb} />}
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">{title}</h1>
          {description && <p className="mt-2 text-sm text-ink-500 sm:text-base">{description}</p>}
        </div>
        {children}
      </Container>
    </div>
  );
}
