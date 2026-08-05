import Container from "@/components/ui/Container";
import { Check, X } from "lucide-react";

interface FeatureRow {
  name: string;
  starter: boolean | string;
  premium: boolean | string;
  businessPro: boolean | string;
}

const comparisonData: FeatureRow[] = [
  { name: "Annual Price", starter: "৳999/yr", premium: "৳1,999/yr", businessPro: "৳2,999/yr" },
  { name: "Full Product Catalog Access", starter: true, premium: true, businessPro: true },
  { name: "Profit & Wallet Earnings", starter: true, premium: true, businessPro: true },
  { name: "Instant Balance Withdrawals", starter: true, premium: true, businessPro: true },
  { name: "Basic Marketing Materials", starter: true, premium: true, businessPro: true },
  { name: "Personal Brand Name on Shipping", starter: false, premium: true, businessPro: true },
  { name: "Custom Logo on Marketing Assets", starter: false, premium: true, businessPro: true },
  { name: "Premium HD Video & Story Banners", starter: false, premium: true, businessPro: true },
  { name: "Priority Support & Account Manager", starter: false, premium: true, businessPro: true },
  { name: "Dedicated Custom Website / Storefront", starter: false, premium: false, businessPro: true },
  { name: "Advanced Sales Analytics", starter: false, premium: "Basic", businessPro: "Full Suite" },
  { name: "Team Sub-Accounts Support", starter: false, premium: false, businessPro: true },
];

function RenderValue({ val }: { val: boolean | string }) {
  if (typeof val === "boolean") {
    return val ? (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-success-500/10 text-success-600">
        <Check className="size-4" aria-hidden="true" />
      </span>
    ) : (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-gray-100 text-ink-300">
        <X className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return <span className="text-xs font-bold text-ink-900">{val}</span>;
}

export default function PackageComparisonTable() {
  return (
    <section className="py-16 sm:py-20 bg-white" aria-labelledby="comparison-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Side-By-Side Breakdown
          </span>
          <h2
            id="comparison-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Package Comparison Table
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Detailed feature matrix comparing all three membership packages.
          </p>
        </div>

        <div className="mt-12 overflow-x-auto rounded-3xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/80">
                <th className="py-4 px-6 text-sm font-bold text-ink-900 w-2/5">Feature</th>
                <th className="py-4 px-6 text-center text-sm font-bold text-ink-900">Starter</th>
                <th className="py-4 px-6 text-center text-sm font-bold text-primary-600 bg-primary-50/50">
                  Premium ★
                </th>
                <th className="py-4 px-6 text-center text-sm font-bold text-ink-900">Business Pro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {comparisonData.map((row) => (
                <tr key={row.name} className="hover:bg-gray-50/50 transition-colors">
                  <td className="py-4 px-6 font-medium text-ink-800">{row.name}</td>
                  <td className="py-4 px-6 text-center">
                    <RenderValue val={row.starter} />
                  </td>
                  <td className="py-4 px-6 text-center bg-primary-50/20">
                    <RenderValue val={row.premium} />
                  </td>
                  <td className="py-4 px-6 text-center">
                    <RenderValue val={row.businessPro} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Container>
    </section>
  );
}
