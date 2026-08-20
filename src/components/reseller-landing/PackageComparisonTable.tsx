import Container from "@/components/ui/Container";
import { Check, X } from "lucide-react";
import { formatTaka } from "@/lib/format";
import { getMembershipPricingConfig } from "@/lib/reseller/membershipPricing";

interface FeatureRow {
  name: string;
  starter: boolean | string;
  premium: boolean | string;
}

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

export default async function PackageComparisonTable() {
  const pricing = await getMembershipPricingConfig();

  const comparisonData: FeatureRow[] = [
    {
      name: "Annual Price",
      starter: `${formatTaka(pricing.starter.price)}/yr`,
      premium: `${formatTaka(pricing.premium.price)}/yr`,
    },
    { name: "Full Product Catalog Access", starter: true, premium: true },
    { name: "Profit & Wallet Earnings", starter: true, premium: true },
    { name: "Instant Balance Withdrawals", starter: true, premium: true },
    { name: "Basic Marketing Materials", starter: true, premium: true },
    { name: "Personal Brand Name on Shipping", starter: false, premium: true },
    { name: "Custom Logo on Marketing Assets", starter: false, premium: true },
    { name: "Premium HD Video & Story Banners", starter: false, premium: true },
    { name: "Priority Support & Account Manager", starter: false, premium: true },
    { name: "Advanced Sales Analytics", starter: false, premium: true },
    { name: "Exclusive Campaign Pricing", starter: false, premium: true },
  ];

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
            Detailed feature matrix comparing both membership packages.
          </p>
        </div>

        <div className="mt-12 overflow-x-auto rounded-3xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[480px] text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/80">
                <th className="py-4 px-6 text-sm font-bold text-ink-900 w-2/5">Feature</th>
                <th className="py-4 px-6 text-center text-sm font-bold text-ink-900">Starter</th>
                <th className="py-4 px-6 text-center text-sm font-bold text-primary-600 bg-primary-50/50">
                  Premium ★
                </th>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Container>
    </section>
  );
}
