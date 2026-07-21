/** Derives a URL-safe slug from a product name, e.g. "T900 Ultra Watch" → "t900-ultra-watch". */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
