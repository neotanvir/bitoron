import WidgetCard from "@/components/admin/WidgetCard";


interface RecentCustomersWidgetProps {
  customers: {
    id: string;
    name: string;
    email: string;
  }[];
}

function initials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

export default function RecentCustomersWidget({ customers }: RecentCustomersWidgetProps) {
  return (
    // /admin/customers doesn't exist as a route — the real admin user list
    // lives at /admin/users (src/app/admin/users/page.tsx).
    <WidgetCard title="Recent Customers" action={{ label: "View all", href: "/admin/users" }}>
      <ul className="flex flex-col gap-3">
        {customers.map((customer) => (
          <li key={customer.id} className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-600">
              {initials(customer.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-900">{customer.name}</p>
              <p className="truncate text-xs text-ink-400">{customer.email}</p>
            </div>
          </li>
        ))}
      </ul>
    </WidgetCard>
  );
}
