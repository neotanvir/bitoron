import { Megaphone, Phone, ChevronDown } from "lucide-react";
import Container from "@/components/ui/Container";

export default function AnnouncementBar() {
  return (
    <div className="border-b border-primary-100 bg-primary-50 text-ink-700">
      <Container className="flex h-9 items-center justify-between gap-4 text-xs">
        <p className="flex min-w-0 items-center gap-1.5 truncate">
          <Megaphone className="size-3.5 shrink-0 text-primary-600" aria-hidden="true" />
          <span className="truncate">
            Start Your Online Business Without Inventory. Join 10,000+
            Resellers Nationwide!
          </span>
        </p>
        <div className="hidden shrink-0 items-center gap-4 sm:flex">
          <a
            href="tel:01894XXXXXXX"
            className="flex items-center gap-1.5 hover:text-primary-600"
          >
            <Phone className="size-3.5" aria-hidden="true" />
            Helpline: 01894-XXXXXXX
          </a>
          <button
            type="button"
            className="flex items-center gap-1 hover:text-primary-600"
          >
            English
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </Container>
    </div>
  );
}
