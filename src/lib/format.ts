const takaFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatTaka(amount: number): string {
  return `৳ ${takaFormatter.format(amount)}`;
}
