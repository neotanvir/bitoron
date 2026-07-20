interface ProductDescriptionProps {
  description: string;
}

export default function ProductDescription({ description }: ProductDescriptionProps) {
  return (
    <section aria-labelledby="description-heading" className="flex flex-col gap-3">
      <h2 id="description-heading" className="text-lg font-bold text-ink-900">
        Description
      </h2>
      <p className="text-sm leading-relaxed text-ink-600">{description}</p>
    </section>
  );
}
