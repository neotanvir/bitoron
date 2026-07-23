import { getHighlightSegments } from "@/lib/search";

interface HighlightedTextProps {
  text: string;
  query: string;
  className?: string;
}

/**
 * Renders `text` with the spans matching `query` wrapped in `<mark>`. Pure and
 * presentational — used by the search suggestions dropdown.
 */
export default function HighlightedText({ text, query, className }: HighlightedTextProps) {
  const segments = getHighlightSegments(text, query);

  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.highlighted ? (
          <mark
            key={index}
            className="rounded-sm bg-primary-100 font-semibold text-inherit"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
