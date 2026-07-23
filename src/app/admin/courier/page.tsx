import { Building2, MapPin, PackageCheck, Plug, Truck, Wallet } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import Badge from "@/components/admin/Badge";
import { COURIER_COMPANIES } from "@/lib/admin";

const FUTURE_SCOPE = [
  { icon: Building2, title: "Courier companies", description: "Add, edit, and enable delivery partners." },
  { icon: Plug, title: "API setup", description: "Connect courier APIs for automated booking." },
  { icon: Wallet, title: "Shipping charges", description: "Configure zone- and weight-based rates." },
  { icon: PackageCheck, title: "Tracking", description: "Sync parcel status and delivery updates." },
  { icon: MapPin, title: "Delivery zones", description: "Define coverage areas and per-zone pricing." },
];

export default function AdminCourierPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Courier"
        description="Manage delivery partners, shipping, and tracking."
        action={<Badge tone="amber">Coming soon</Badge>}
      />

      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
          <Truck className="size-6" aria-hidden="true" />
        </span>
        <h2 className="text-base font-bold text-ink-900">Courier management is on the way</h2>
        <p className="max-w-md text-sm text-ink-500">
          This module will let you connect courier partners, set shipping charges, and track
          deliveries. Orders can already select a courier from the list below.
        </p>
      </div>

      <section className="rounded-2xl border border-gray-100 bg-white p-5">
        <h3 className="text-sm font-bold text-ink-900">Available couriers</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {COURIER_COMPANIES.map((courier) => (
            <li
              key={courier.id}
              className="rounded-full border border-gray-200 px-3 py-1 text-sm text-ink-700"
            >
              {courier.name}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-5">
        <h3 className="text-sm font-bold text-ink-900">Planned features</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {FUTURE_SCOPE.map((item) => (
            <li key={item.title} className="flex items-start gap-3 rounded-xl bg-gray-50/70 p-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary-600">
                <item.icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-900">{item.title}</p>
                <p className="text-xs text-ink-500">{item.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
