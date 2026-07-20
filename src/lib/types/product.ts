export interface Product {
  id: string;
  name: string;
  brand: string;
  categorySlug: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  profit: number;
  rating: number;
  reviewCount: number;
  soldCount: number;
  inStock: boolean;
  tone: "amber" | "rose" | "sky" | "emerald" | "violet" | "orange";
}
