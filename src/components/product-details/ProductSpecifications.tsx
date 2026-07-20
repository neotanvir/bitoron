import type { Specification } from "@/lib/productDetail";

interface ProductSpecificationsProps {
  specifications: Specification[];
}

export default function ProductSpecifications({ specifications }: ProductSpecificationsProps) {
  return (
    <section aria-labelledby="specifications-heading" className="flex flex-col gap-3">
      <h2 id="specifications-heading" className="text-lg font-bold text-ink-900">
        Specifications
      </h2>

      <dl className="overflow-hidden rounded-2xl border border-gray-100">
        {specifications.map((spec, index) => (
          <div
            key={spec.label}
            className={`flex gap-4 px-4 py-3 text-sm ${
              index % 2 === 0 ? "bg-white" : "bg-gray-50"
            }`}
          >
            <dt className="w-2/5 shrink-0 font-medium text-ink-500">{spec.label}</dt>
            <dd className="font-medium text-ink-900">{spec.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
