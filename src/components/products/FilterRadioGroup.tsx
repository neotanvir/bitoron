"use client";

interface FilterRadioOption {
  id: string;
  label: string;
}

interface FilterRadioGroupProps {
  legend: string;
  name: string;
  options: FilterRadioOption[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  clearLabel?: string;
}

export default function FilterRadioGroup({
  legend,
  name,
  options,
  selectedId,
  onSelect,
  clearLabel = "Clear filter",
}: FilterRadioGroupProps) {
  return (
    <fieldset className="border-t border-gray-100 py-5 first:border-t-0 first:pt-0">
      <legend className="mb-3 text-sm font-semibold text-ink-900">{legend}</legend>
      <div className="flex flex-col gap-2.5">
        {options.map((option) => (
          <label key={option.id} className="flex items-center gap-2 text-sm text-ink-700">
            <input
              type="radio"
              name={name}
              checked={selectedId === option.id}
              onChange={() => onSelect(option.id)}
              className="size-4 border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
            {option.label}
          </label>
        ))}
        {selectedId !== null && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="self-start text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            {clearLabel}
          </button>
        )}
      </div>
    </fieldset>
  );
}
