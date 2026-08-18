/**
 * Generates a standard Prisma-compatible CUID string (25 characters starting with 'c').
 * Used for pre-allocating entity IDs before creation (e.g. pre-allocating `productId`
 * for product image folder creation under `bitoron/products/{productId}`).
 */
export function generateCuid(): string {
  const timestamp = Date.now().toString(36);
  const randomPart1 = Math.random().toString(36).substring(2, 10);
  const randomPart2 = Math.random().toString(36).substring(2, 10);
  const randomPart3 = Math.random().toString(36).substring(2, 8);
  const raw = `c${timestamp}${randomPart1}${randomPart2}${randomPart3}`;
  return raw.substring(0, 25);
}
