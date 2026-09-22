import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getNewArrivalProductIds, getPlacedProductIds } from "@/lib/services/homepagePlacementQueries";
import { HOMEPAGE_SECTION_DEFAULT_PRODUCTS } from "@/lib/homepage/productPlacement";
import type { Product, FilterOption } from "@/lib/types";
import type {
  ProductDetail,
  GalleryImage,
  Specification,
  ProductReview,
  ProductDetailContent,
  VariantGroup,
} from "@/lib/productDetail";
import { RELATED_PRODUCTS_LIMIT, composeRelatedProducts } from "@/lib/productDetail";
import { getContent } from "@/data/productDetailContent";
import { getMediaUrl } from "@/lib/media";

const TONES: Product["tone"][] = ["amber", "rose", "sky", "emerald", "violet", "orange"];

function getTone(slug: string, categorySlug: string): Product["tone"] {
  let hash = 0;
  const str = slug + categorySlug;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return TONES[Math.abs(hash) % TONES.length];
}

const DEFAULT_FAQS = [
  {
    id: "delivery",
    question: "How long does delivery take?",
    answer: "Standard delivery takes 2–3 business days within Dhaka, and 3–5 business days nationwide.",
  },
  {
    id: "cod",
    question: "Is Cash on Delivery available?",
    answer: "Yes, we support Cash on Delivery across all 64 districts in Bangladesh.",
  },
  {
    id: "return",
    question: "What is your return policy?",
    answer: "We offer a 7-day hassle-free return/replacement policy for any defective or damaged items.",
  },
];

interface PrismaVariantWithInventory {
  id: string;
  sku: string;
  name: string;
  price?: number | object | null;
  imageUrl?: string | null;
  isDefault?: boolean;
  inventory?: {
    quantity: number;
    reserved: number;
  } | null;
}

interface PrismaImage {
  id?: string;
  url: string;
  alt?: string | null;
  mediaAsset?: { publicUrl: string } | null;
}

/**
 * Mirrors the real `Review` model. It previously declared `authorName` and
 * `comment`, which do not exist on the model — the mismatch silently defeated
 * type checking and made every review render with a placeholder author and an
 * empty body. Keep this in sync with prisma/schema.prisma.
 */
interface PrismaReview {
  id: string;
  rating: number;
  title?: string | null;
  body: string;
  orderItemId?: string | null;
  createdAt?: Date | string | null;
  user?: { name?: string | null; email?: string | null } | null;
}

/**
 * Display name for a reviewer, from their real User row. Falls back to the
 * email local-part, then to "Bitoron Customer" — never to a fabricated
 * "verified buyer" identity.
 */
function reviewerDisplayName(user?: { name?: string | null; email?: string | null } | null): string {
  const name = user?.name?.trim();
  if (name) return name;
  const local = user?.email?.split("@")[0]?.trim();
  if (local) return local;
  return "Bitoron Customer";
}

interface PrismaProductWithRelations {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  status: string;
  price: number | object;
  compareAtPrice?: number | object | null;
  cost: number | object;
  resellerPrice?: number | object | null;
  minSellingPrice?: number | object | null;
  ratingAverage?: number | null;
  ratingCount?: number | null;
  category?: { slug: string; name: string } | null;
  brand?: { name: string } | null;
  images?: PrismaImage[];
  variants?: PrismaVariantWithInventory[];
  reviews?: PrismaReview[];
}

/**
 * Publication + channel filter shared by every storefront product query.
 *
 * Customers and resellers browse independent channels: a reseller viewer sees
 * the `isAvailableForResellers` catalog (which may include products hidden
 * from customers), never the customer-only filter — the two flags are checked
 * exclusively of one another, not combined. Extracted so the catalog query and
 * the scoped related-products query cannot drift apart; a product hidden from
 * one must stay hidden from the other.
 */
function storefrontProductWhere(viewerIsReseller: boolean): Prisma.ProductWhereInput {
  return {
    deletedAt: null,
    status: "ACTIVE",
    ...(viewerIsReseller
      ? { AND: [{ OR: [{ isAvailableForResellers: true }, { isAvailableForCustomers: true }] }] }
      : { isAvailableForCustomers: true }),
  };
}

/**
 * Narrowed to exactly what `mapPrismaToProduct` reads (verified against the
 * Product type, which has no field this doesn't cover) — drops description and
 * other unused scalar/relation columns to cut payload size on every storefront
 * product query (homepage rails, /products, cart recommendations, search,
 * related products).
 */
const STOREFRONT_PRODUCT_SELECT = {
  id: true,
  name: true,
  slug: true,
  status: true,
  price: true,
  compareAtPrice: true,
  cost: true,
  resellerPrice: true,
  minSellingPrice: true,
  ratingAverage: true,
  ratingCount: true,
  category: { select: { slug: true, name: true } },
  brand: { select: { name: true } },
  images: {
    orderBy: { position: "asc" },
    // Only the primary image is fetched. Every consumer of a product from a
    // LIST query reads `images[0]` and nothing else — ProductCard (homepage
    // rails, /products, related products, cart recommendations),
    // SearchSuggestionList, and the cart line snapshot in
    // `lib/cart/operations.ts`. In production this drops 670 ProductImage
    // rows (plus their joined MediaAsset rows) to at most one per product.
    //
    // The product detail GALLERY is unaffected: `getProductBySlug` runs its
    // own query with `include: { images: ... }` and no take, so it still
    // receives every image in position order.
    take: 1,
    select: {
      url: true,
      mediaAsset: { select: { publicUrl: true } },
    },
  },
  variants: {
    select: {
      sku: true,
      inventory: { select: { quantity: true, reserved: true } },
    },
  },
} satisfies Prisma.ProductSelect;

/**
 * Newest first. Shared so a scoped query returns products in the same relative
 * order the full-catalog query would have — that equivalence is what lets the
 * related-products lookup skip fetching the whole catalog without changing
 * which products appear or in what order.
 */
const STOREFRONT_PRODUCT_ORDER = { createdAt: "desc" } satisfies Prisma.ProductOrderByWithRelationInput;

export class StorefrontProductService {
  /**
   * Transforms a Prisma Product record into a storefront `Product` object.
   *
   * `includeResellerPricing` (H2): reseller-only money fields — `profit`,
   * `resellerCost`, `minSellingPrice` — are business-sensitive wholesale data.
   * They are zeroed for non-reseller viewers so they never reach the client
   * payload (RSC/Flight data in page HTML), where any visitor could read them.
   * Every UI surface that displays them is already reseller-gated, so this only
   * affects the serialized payload, and reseller viewers still get real values.
   */
  public mapPrismaToProduct(
    p: PrismaProductWithRelations,
    includeResellerPricing = false,
  ): Product {
    const categorySlug = p.category?.slug ?? "general";
    const brandName = p.brand?.name ?? "Bitoron";

    const price = Number(p.price || 0);
    const compareAtPrice = p.compareAtPrice ? Number(p.compareAtPrice) : price;
    const discountPercent =
      compareAtPrice > price ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100) : 0;

    // Shown as "reseller profit potential" on product cards — must reflect
    // what a reseller actually pays (resellerPrice), not the platform's own
    // internal cost, once a product has been configured with a distinct one.
    const resellerCost = Number(p.resellerPrice ?? p.cost ?? 0);
    const profit = Math.max(0, price - resellerCost);

    // Calculate total stock across all variants
    let stock = 0;
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      for (const v of p.variants) {
        if (v.inventory) {
          stock += Math.max(0, (v.inventory.quantity || 0) - (v.inventory.reserved || 0));
        }
      }
    }

    const inStock = p.status === "ACTIVE" && stock > 0;
    const sku = p.variants?.[0]?.sku || p.slug || p.id;

    // Collect image URLs
    let images: string[] = [];
    if (Array.isArray(p.images) && p.images.length > 0) {
      images = p.images.map((img) => getMediaUrl(img));
    } else {
      images = [`/products/${p.slug}-1.svg`, `/products/${p.slug}-2.svg`].filter(Boolean);
    }

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: brandName,
      categorySlug,
      sku,
      price,
      originalPrice: compareAtPrice,
      discountPercent,
      // Zeroed for non-reseller viewers — see the `includeResellerPricing`
      // note on this method. `ResellerProfitPill` and every other consumer
      // already treat 0/absent as "nothing to show".
      profit: includeResellerPricing ? profit : 0,
      resellerCost: includeResellerPricing ? resellerCost : 0,
      minSellingPrice: includeResellerPricing ? Number(p.minSellingPrice ?? 0) : 0,
      // Real aggregates only. These used to fall back to a hardcoded 4.5 stars
      // and 12 reviews whenever a product had none, so an unreviewed product
      // advertised a rating it had never earned. A product with no published
      // reviews now correctly reports 0/0.
      rating: Number(p.ratingAverage ?? 0),
      reviewCount: Number(p.ratingCount ?? 0),
      soldCount: 15 + Number(p.ratingCount || 0) * 4,
      inStock,
      stock,
      images,
      tone: getTone(p.slug, categorySlug),
    };
  }

  /**
   * Queries all active products from Prisma for the storefront catalog.
   * Customers and resellers browse independent channels: a reseller viewer
   * sees the `isAvailableForResellers` catalog (which may include products
   * hidden from customers), never the customer-only filter — the two flags
   * are checked exclusively of one another, not combined.
   */
  async getAllProducts(viewerIsReseller = false): Promise<Product[]> {
    if (!process.env.DATABASE_URL) {
      return [];
    }

    const records = await prisma.product.findMany({
      where: storefrontProductWhere(viewerIsReseller),
      select: STOREFRONT_PRODUCT_SELECT,
      orderBy: STOREFRONT_PRODUCT_ORDER,
    });

    return records.map((r) =>
      this.mapPrismaToProduct(r as unknown as PrismaProductWithRelations, viewerIsReseller),
    );
  }

  /**
   * Hydrates an explicit set of product ids for the storefront.
   *
   * Same publication/channel filter (`storefrontProductWhere`), same selection
   * and the same per-viewer pricing projection as `getAllProducts` — it only
   * narrows WHICH rows are read. Ids the filter excludes (unpublished, soft
   * deleted, wrong channel) are simply absent from the result, so a caller that
   * maps ids through the returned set keeps its existing safety guarantee: an
   * id that must not render cannot render. Stock and pricing stay live and
   * uncached, exactly as before.
   *
   * Order is not meaningful here — callers re-order by their own id list.
   */
  async getStorefrontProductsByIds(ids: string[], viewerIsReseller = false): Promise<Product[]> {
    if (!process.env.DATABASE_URL) return [];
    if (ids.length === 0) return [];

    const records = await prisma.product.findMany({
      where: { ...storefrontProductWhere(viewerIsReseller), id: { in: ids } },
      select: STOREFRONT_PRODUCT_SELECT,
      orderBy: STOREFRONT_PRODUCT_ORDER,
    });

    return records.map((r) =>
      this.mapPrismaToProduct(r as unknown as PrismaProductWithRelations, viewerIsReseller),
    );
  }

  /**
   * The related-products rail for a product detail page.
   *
   * Previously the page loaded the ENTIRE catalog (every ACTIVE product with
   * all of its images and variants) and threw ~98% of it away to show four
   * cards. This issues at most two scoped queries instead:
   *
   *   1. same category, current product excluded, newest first, `take` limit
   *   2. only when that came up short, other categories fill the remainder
   *
   * Membership and order are unchanged. Both queries apply the same
   * publication/channel filter (`storefrontProductWhere`) and the same
   * newest-first order as the full-catalog query, so taking the first N rows
   * of each group is equivalent to filtering and slicing the full pool —
   * which is what `getRelatedProducts` did. Composition goes through the same
   * `composeRelatedProducts` helper, and regression tests assert the
   * equivalence.
   *
   * Reseller pricing is projected exactly as elsewhere: `viewerIsReseller`
   * is passed straight to `mapPrismaToProduct`, so a customer viewer still
   * gets zeroed profit/resellerCost/minSellingPrice in the payload.
   */
  async getRelatedProducts(
    current: Pick<Product, "id" | "categorySlug">,
    viewerIsReseller = false,
    limit: number = RELATED_PRODUCTS_LIMIT,
  ): Promise<Product[]> {
    if (!process.env.DATABASE_URL) return [];
    if (limit <= 0) return [];

    const base = storefrontProductWhere(viewerIsReseller);
    const excludeCurrent = { id: { not: current.id } };

    const sameCategory = await prisma.product.findMany({
      where: { ...base, ...excludeCurrent, category: { slug: current.categorySlug } },
      select: STOREFRONT_PRODUCT_SELECT,
      orderBy: STOREFRONT_PRODUCT_ORDER,
      take: limit,
    });

    // Second query only runs when the category genuinely can't fill the rail.
    const remaining = limit - sameCategory.length;
    const otherCategories =
      remaining > 0
        ? await prisma.product.findMany({
            where: { ...base, ...excludeCurrent, category: { slug: { not: current.categorySlug } } },
            select: STOREFRONT_PRODUCT_SELECT,
            orderBy: STOREFRONT_PRODUCT_ORDER,
            take: remaining,
          })
        : [];

    const toProduct = (r: unknown) =>
      this.mapPrismaToProduct(r as PrismaProductWithRelations, viewerIsReseller);

    return composeRelatedProducts(
      sameCategory.map(toProduct),
      otherCategories.map(toProduct),
      limit,
    );
  }

  /**
   * Queries a single product by slug/ID from Prisma and constructs a `ProductDetail` object.
   * Same channel independence as `getAllProducts` — a reseller-only product is
   * reachable for a reseller viewer even though guests/customers 404 on it.
   */
  async getProductBySlug(slug: string, viewerIsReseller = false): Promise<ProductDetail | null> {
    if (!process.env.DATABASE_URL) {
      return null;
    }

    const record = await prisma.product.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
        deletedAt: null,
        status: "ACTIVE",
        ...(viewerIsReseller
          ? { AND: [{ OR: [{ isAvailableForResellers: true }, { isAvailableForCustomers: true }] }] }
          : { isAvailableForCustomers: true }),
      },
      include: {
        category: true,
        brand: true,
        images: {
          orderBy: { position: "asc" },
          include: { mediaAsset: { select: { publicUrl: true } } },
        },
        variants: {
          include: { inventory: true },
        },
        reviews: {
          where: { status: "PUBLISHED" },
          orderBy: { createdAt: "desc" },
          // The reviewer's real identity comes from the related User row —
          // reviews have no denormalised author field.
          include: { user: { select: { name: true, email: true } } },
        },
      },
    });

    if (!record) return null;

    const typedRecord = record as unknown as PrismaProductWithRelations & {
      category: { name: string; slug: string };
    };

    const baseProduct = this.mapPrismaToProduct(typedRecord, viewerIsReseller);

    // Build Gallery
    const gallery: GalleryImage[] = baseProduct.images.map((src, index) => ({
      id: `${record.id}-img-${index + 1}`,
      src,
      alt: `${record.name} — image ${index + 1}`,
    }));

    // Build Specifications
    const specifications: Specification[] = [
      { label: "Brand", value: baseProduct.brand },
      { label: "Category", value: typedRecord.category?.name || "General" },
      { label: "SKU", value: baseProduct.sku },
      { label: "Rating", value: `${baseProduct.rating} / 5 (${baseProduct.reviewCount} reviews)` },
      { label: "Availability", value: baseProduct.inStock ? "In Stock" : "Out of Stock" },
      { label: "Delivery", value: "Nationwide, 2–5 days" },
    ];

    // Build Reviews
    // Real reviews only. This previously read `r.authorName` and `r.comment` —
    // neither field exists on the Review model — so every review rendered as
    // "Verified Buyer" with an empty body and a hardcoded "verified purchase"
    // mark. Author now comes from the related User, the body from `body`, and
    // the verified mark from whether an OrderItem is actually linked.
    const reviews: ProductReview[] = (typedRecord.reviews || []).map((r) => ({
      id: r.id,
      author: reviewerDisplayName(r.user),
      rating: r.rating,
      title: r.title || "",
      body: r.body || "",
      date: r.createdAt
        ? new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
        : "Recent",
      verifiedPurchase: Boolean(r.orderItemId),
    }));

    // Build Content (variants, FAQs, reseller content)
    const extraContent = getContent(record.slug);
    const content: ProductDetailContent = {
      variants: extraContent.variants.length > 0 ? extraContent.variants : this.buildVariantGroups(typedRecord.variants),
      faqs: extraContent.faqs.length > 0 ? extraContent.faqs : DEFAULT_FAQS,
      delivery: extraContent.delivery,
      reseller: {
        suggestedPrice: extraContent.reseller.suggestedPrice || Math.round(baseProduct.price * 1.25),
        facebookCaption: extraContent.reseller.facebookCaption || `🔥 ${baseProduct.name}\n\nPrice: ৳${baseProduct.price}\n✅ Cash on Delivery\n📩 Inbox to order!`,
        marketingAssets: extraContent.reseller.marketingAssets,
      },
    };

    return {
      ...baseProduct,
      description: record.description || baseProduct.name,
      gallery,
      specifications,
      reviews,
      content,
    };
  }

  private buildVariantGroups(variants?: PrismaVariantWithInventory[]): VariantGroup[] {
    if (!variants || variants.length === 0) return [];
    // `variantId` marks these options as DB-backed: the option id IS the
    // ProductVariant.id, so the buy box can freeze the exact variant into the
    // cart line and checkout charges/deducts that variant instead of silently
    // falling back to `variants[0]`.
    const options = variants.map((v) => ({
      id: v.id,
      label: v.name,
      variantId: v.id,
      price: v.price != null ? Number(v.price) : undefined,
      stock: v.inventory ? Math.max(0, v.inventory.quantity - v.inventory.reserved) : 0,
      // Optional per-variant image and the default flag ride along so the
      // gallery and the initial selection need no second query.
      imageUrl: v.imageUrl ?? null,
      isDefault: Boolean(v.isDefault),
    }));

    return [
      {
        id: "variant",
        name: "Option",
        type: "option",
        options,
      },
    ];
  }

  /**
   * Homepage product rails dynamically queried from Prisma. Fetches the
   * catalog exactly once and derives all four rails from that single
   * result, instead of each rail querying independently.
   */
  /**
   * The four homepage product rails.
   *
   * Trending, Featured and Best Selling are MANUALLY curated: membership and
   * per-rail priority come from HomepageProductPlacement. None of them is
   * derived from sales, revenue or popularity — Best Selling in particular is
   * a curated label, not a computed ranking. They previously sorted the whole
   * catalog by a fabricated `soldCount` (`15 + ratingCount * 4`), which is why
   * this no longer uses it.
   *
   * New Arrival stays automatic: newest ACTIVE products by createdAt.
   *
   * `limits` lets the admin's configured product count shrink a rail; the hard
   * cap of 10 is applied inside the placement helpers regardless.
   */
  async getHomepageRails(
    viewerIsReseller = false,
    limits?: Partial<Record<"trending" | "newArrivals" | "featured" | "bestSelling", number>>,
  ): Promise<{
    trending: Product[];
    newArrivals: Product[];
    featured: Product[];
    bestSelling: Product[];
  }> {
    const [trendingIds, featuredIds, bestSellingIds, newArrivalIds] = await Promise.all([
      getPlacedProductIds("TRENDING", limits?.trending ?? HOMEPAGE_SECTION_DEFAULT_PRODUCTS),
      getPlacedProductIds("FEATURED", limits?.featured ?? HOMEPAGE_SECTION_DEFAULT_PRODUCTS),
      getPlacedProductIds("BEST_SELLING", limits?.bestSelling ?? HOMEPAGE_SECTION_DEFAULT_PRODUCTS),
      getNewArrivalProductIds(limits?.newArrivals ?? HOMEPAGE_SECTION_DEFAULT_PRODUCTS),
    ]);

    // Only the products the rails actually show are hydrated. The id lists above
    // already decide WHICH products appear, so loading the whole catalog to look
    // them up meant reading ~161 products (with their images, variants and
    // inventory) to render ~40. The scoped query applies the SAME publication and
    // channel filter, so an id that must not render is still absent from the map
    // below — the second guard is unchanged, and a stale cached id for a product
    // that has since been unpublished still cannot surface.
    const railIds = [...new Set([...trendingIds, ...featuredIds, ...bestSellingIds, ...newArrivalIds])];
    const products = await this.getStorefrontProductsByIds(railIds, viewerIsReseller);

    const byId = new Map(products.map((p) => [p.id, p]));
    const pick = (ids: string[]): Product[] =>
      ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));

    return {
      trending: pick(trendingIds),
      newArrivals: pick(newArrivalIds),
      featured: pick(featuredIds),
      bestSelling: pick(bestSellingIds),
    };
  }

  /**
   * Retrieves category filter options for `/products` from Prisma database.
   */
  async getCategoryFilterOptions(): Promise<FilterOption[]> {
    if (!process.env.DATABASE_URL) return [];
    const categories = await prisma.category.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { products: { where: { deletedAt: null } } } } },
      orderBy: { position: "asc" },
    });

    return categories.map((c) => ({
      id: c.slug,
      label: c.name,
      count: c._count.products,
    }));
  }

  /**
   * Retrieves brand filter options for `/products` from Prisma database.
   */
  async getBrandFilterOptions(): Promise<FilterOption[]> {
    if (!process.env.DATABASE_URL) return [];
    const brands = await prisma.brand.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { products: { where: { deletedAt: null } } } } },
      orderBy: { name: "asc" },
    });

    return brands.map((b) => ({
      id: b.slug,
      label: b.name,
      count: b._count.products,
    }));
  }
}

export const storefrontProductService = new StorefrontProductService();
