import type { ProductDetailContent } from "@/lib/productDetail";

/**
 * Storefront-only presentation layer for the product detail page.
 *
 * Each entry is keyed by product slug (the product id) and carries the
 * detail-page content that is NOT part of the catalog seed: variants, FAQs,
 * delivery copy, and the reseller toolkit. Content is authored explicitly —
 * variants are real names per product, never inferred from tone or category —
 * so this file is a 1:1 swap for future CMS data: replace the record (and
 * `getContent`) with a CMS fetch and nothing downstream changes.
 *
 * Products without an authored entry resolve to `defaultContent`, which gives
 * honest, neutral copy (a single "Standard" variant, generic FAQs, default
 * delivery messaging) so every product renders a complete page.
 */

/** Shared default delivery messaging. */
const DEFAULT_DELIVERY = {
  estimate: "Nationwide, 2–5 business days",
  cashOnDelivery: true,
  lowStockThreshold: 10,
} as const;

/** Generic FAQs that apply to any product. */
const DEFAULT_FAQS = [
  {
    id: "delivery",
    question: "How long does delivery take?",
    answer:
      "Orders are delivered nationwide within 2–5 business days. You will receive a tracking update once your order ships.",
  },
  {
    id: "cod",
    question: "Is Cash on Delivery available?",
    answer:
      "Yes. Cash on Delivery is available across Bangladesh. Pay in cash when the product arrives at your door.",
  },
  {
    id: "returns",
    question: "What is the return policy?",
    answer:
      "If the product is damaged or different from what you ordered, contact support within 48 hours of delivery for a replacement or refund.",
  },
  {
    id: "authentic",
    question: "Are the products authentic?",
    answer:
      "Every product is quality-checked before dispatch. Bitoron sources directly from trusted suppliers.",
  },
] as const;

/** Authored presentation content for selected products, keyed by slug. */
export const productDetailContent: Record<string, ProductDetailContent> = {
  "t900-ultra-smart-watch": {
    variants: [
      {
        id: "strap-color",
        name: "Strap Color",
        type: "color",
        options: [
          { id: "black", label: "Midnight Black", swatch: "black", stock: 18 },
          { id: "rose", label: "Rose Pink", swatch: "rose", stock: 9 },
          { id: "navy", label: "Ocean Blue", swatch: "sky", stock: 12 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "battery",
        question: "How long does the battery last?",
        answer:
          "Up to 5 days on a single charge with typical use, and around 2 days with the always-on display enabled.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 12,
      suggestedPrice: 1690,
      facebookCaption:
        "🔥 T900 Ultra Smart Watch — 1.92\" HD display, Bluetooth calling, and 5-day battery!\n\nMarket price ৳1800. Your price only ৳1,690. 💸\n\n✅ Cash on Delivery\n✅ 2–5 day delivery\n📩 Inbox to order now!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Front view", href: "/products/t900-ultra-smart-watch-1.svg" },
        { id: "img-2", kind: "image", label: "Wrist view", href: "/products/t900-ultra-smart-watch-2.svg" },
        { id: "vid-1", kind: "video", label: "Feature walkthrough" },
      ],
    },
  },

  "pro-wireless-earbuds": {
    variants: [
      {
        id: "color",
        name: "Color",
        type: "color",
        options: [
          { id: "white", label: "Pearl White", swatch: "amber", stock: 24 },
          { id: "black", label: "Carbon Black", swatch: "black", stock: 16 },
          { id: "blue", label: "Lagoon Blue", swatch: "sky", stock: 7 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "calls",
        question: "Are these good for phone calls?",
        answer:
          "Yes — they have Environmental Noise Cancellation (ENC) for clear voice on calls, even in noisy environments.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 12,
      suggestedPrice: 1100,
      facebookCaption:
        "🎧 Pro Wireless Earbuds — 13mm bass drivers, ENC calling, 24h total battery!\n\nOnly ৳1,100 (was ৳1,350). 🚀\n\n✅ Cash on Delivery\n✅ Nationwide delivery\n📩 Message to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Earbuds + case", href: "/products/pro-wireless-earbuds-1.svg" },
        { id: "img-2", kind: "image", label: "In-ear view", href: "/products/pro-wireless-earbuds-2.svg" },
        { id: "vid-1", kind: "video", label: "Sound demo" },
      ],
    },
  },

  "cotton-casual-shirt": {
    variants: [
      {
        id: "color",
        name: "Color",
        type: "color",
        options: [
          { id: "white", label: "Classic White", swatch: "amber", stock: 20 },
          { id: "sky", label: "Sky Blue", swatch: "sky", stock: 14 },
          { id: "olive", label: "Olive Green", swatch: "emerald", stock: 8 },
        ],
      },
      {
        id: "size",
        name: "Size",
        type: "size",
        options: [
          { id: "m", label: "M", stock: 10 },
          { id: "l", label: "L", stock: 12 },
          { id: "xl", label: "XL", stock: 6 },
          { id: "xxl", label: "XXL", stock: 4 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "wash",
        question: "How should I wash this shirt?",
        answer:
          "Machine wash cold with similar colors and hang to dry. Do not bleach. Warm iron if needed.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 15,
      suggestedPrice: 890,
      facebookCaption:
        "👔 Premium Cotton Casual Shirt — breathable, soft, and perfect for daily wear.\n\nOnly ৳890! 👌\n\nColors: White, Sky Blue, Olive\nSizes: M–XXL\n✅ Cash on Delivery\n📩 Inbox your size & color!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Front", href: "/products/cotton-casual-shirt-1.svg" },
        { id: "img-2", kind: "image", label: "Detail", href: "/products/cotton-casual-shirt-2.svg" },
      ],
    },
  },

  "urbanstep-running-shoes": {
    variants: [
      {
        id: "color",
        name: "Color",
        type: "color",
        options: [
          { id: "black", label: "Jet Black", swatch: "black", stock: 15 },
          { id: "red", label: "Racing Red", swatch: "rose", stock: 6 },
          { id: "grey", label: "Steel Grey", swatch: "grey", stock: 11 },
        ],
      },
      {
        id: "size",
        name: "Size (EU)",
        type: "size",
        options: [
          { id: "40", label: "40", stock: 5 },
          { id: "41", label: "41", stock: 8 },
          { id: "42", label: "42", stock: 9 },
          { id: "43", label: "43", stock: 7 },
          { id: "44", label: "44", stock: 4 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "sizing",
        question: "Do these run true to size?",
        answer:
          "Yes, UrbanStep shoes fit true to EU sizing. If you are between sizes, we recommend going half a size up.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 14,
      suggestedPrice: 1890,
      facebookCaption:
        "👟 UrbanStep Running Shoes — lightweight cushioning, breathable mesh, all-day comfort!\n\nOnly ৳1,890. 🏃\n\nSizes: 40–44\n✅ Cash on Delivery\n📩 Message your size to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Side profile", href: "/products/urbanstep-running-shoes-1.svg" },
        { id: "img-2", kind: "image", label: "Top view", href: "/products/urbanstep-running-shoes-2.svg" },
      ],
    },
  },

  "midnight-oud-perfume": {
    variants: [
      {
        id: "size",
        name: "Bottle Size",
        type: "option",
        options: [
          { id: "50ml", label: "50 ml", stock: 18 },
          { id: "100ml", label: "100 ml", stock: 9 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "longevity",
        question: "How long does the scent last?",
        answer:
          "Midnight Oud is a long-lasting eau de parfum — typically 6–8 hours on skin, longer on fabric.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 18,
      suggestedPrice: 1390,
      facebookCaption:
        "🖤 Midnight Oud Perfume — deep, warm, and long-lasting. The signature scent for evenings.\n\nOnly ৳1,390. ✨\n\nSizes: 50 ml / 100 ml\n✅ Cash on Delivery\n📩 Inbox to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Bottle", href: "/products/midnight-oud-perfume-1.svg" },
        { id: "img-2", kind: "image", label: "Box", href: "/products/midnight-oud-perfume-2.svg" },
      ],
    },
  },

  "electric-kettle-1-8l": {
    variants: [],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "warranty",
        question: "Is there a warranty?",
        answer: "Yes — this kettle comes with a 6-month replacement warranty against manufacturing defects.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 13,
      suggestedPrice: 1150,
      facebookCaption:
        "♨️ 1.8L Electric Kettle — boils water in minutes, auto shut-off, stainless steel body!\n\nOnly ৳1,150. ⚡\n\n✅ Cash on Delivery\n✅ 6-month warranty\n📩 Inbox to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Kettle", href: "/products/electric-kettle-1-8l-1.svg" },
        { id: "img-2", kind: "image", label: "In use", href: "/products/electric-kettle-1-8l-2.svg" },
      ],
    },
  },

  "genuine-leather-wallet": {
    variants: [
      {
        id: "color",
        name: "Color",
        type: "color",
        options: [
          { id: "brown", label: "Cognac Brown", swatch: "orange", stock: 22 },
          { id: "black", label: "Vintage Black", swatch: "black", stock: 17 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "material",
        question: "Is it real leather?",
        answer: "Yes — this wallet is made from genuine full-grain leather and ages beautifully over time.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 16,
      suggestedPrice: 790,
      facebookCaption:
        "👛 Genuine Leather Wallet — full-grain leather, RFID protection, slim design!\n\nOnly ৳790. 👌\n\nColors: Brown / Black\n✅ Cash on Delivery\n📩 Inbox your color!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Open view", href: "/products/genuine-leather-wallet-1.svg" },
        { id: "img-2", kind: "image", label: "Closed", href: "/products/genuine-leather-wallet-2.svg" },
      ],
    },
  },

  "voltix-20000mah-power-bank": {
    variants: [],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "devices",
        question: "Can it charge a laptop?",
        answer:
          "With its 22.5W fast-charging output it can charge most phones and tablets rapidly; laptops are supported if they accept USB-PD input up to 22.5W.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 12,
      suggestedPrice: 2190,
      facebookCaption:
        "🔋 Voltix 20,000mAh Power Bank — 22.5W fast charge, dual USB + Type-C!\n\nOnly ৳2,190. ⚡\n\n✅ Cash on Delivery\n📩 Inbox to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Power bank", href: "/products/voltix-20000mah-power-bank-1.svg" },
        { id: "img-2", kind: "image", label: "Ports", href: "/products/voltix-20000mah-power-bank-2.svg" },
      ],
    },
  },

  "herbal-glow-face-serum": {
    variants: [
      {
        id: "size",
        name: "Size",
        type: "option",
        options: [
          { id: "30ml", label: "30 ml", stock: 26 },
          { id: "50ml", label: "50 ml", stock: 13 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "skin-type",
        question: "Is it suitable for all skin types?",
        answer:
          "Yes — the formula is lightweight and non-greasy, suitable for normal, dry, oily, and combination skin.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 20,
      suggestedPrice: 690,
      facebookCaption:
        "✨ Herbal Glow Face Serum — Vitamin C + hyaluronic acid for radiant, hydrated skin!\n\nOnly ৳690. 🌿\n\nSizes: 30 ml / 50 ml\n✅ Cash on Delivery\n📩 Inbox to order!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Bottle", href: "/products/herbal-glow-face-serum-1.svg" },
        { id: "img-2", kind: "image", label: "Box", href: "/products/herbal-glow-face-serum-2.svg" },
      ],
    },
  },

  "baby-stroller-foldable": {
    variants: [
      {
        id: "color",
        name: "Color",
        type: "color",
        options: [
          { id: "grey", label: "Stone Grey", swatch: "grey", stock: 8 },
          { id: "navy", label: "Navy Blue", swatch: "sky", stock: 5 },
          { id: "red", label: "Cherry Red", swatch: "rose", stock: 3 },
        ],
      },
    ],
    faqs: [
      ...DEFAULT_FAQS,
      {
        id: "age",
        question: "What age group is this stroller for?",
        answer:
          "Suitable from 6 months up to approximately 3 years (up to 15 kg). It reclines for naps on the go.",
      },
    ],
    delivery: DEFAULT_DELIVERY,
    reseller: {
      commissionPercent: 12,
      suggestedPrice: 4490,
      facebookCaption:
        "👶 Foldable Baby Stroller — lightweight, reclining, one-hand fold!\n\nOnly ৳4,490. 🛒\n\nColors: Grey / Navy / Red\n✅ Cash on Delivery\n📩 Inbox your color!",
      marketingAssets: [
        { id: "img-1", kind: "image", label: "Stroller", href: "/products/baby-stroller-foldable-1.svg" },
        { id: "img-2", kind: "image", label: "Folded", href: "/products/baby-stroller-foldable-2.svg" },
      ],
    },
  },
};

/**
 * Honest, neutral fallback for any product without an authored entry. Provides
 * a complete page: a single default variant, generic FAQs, and standard
 * delivery messaging.
 */
export const defaultContent: ProductDetailContent = {
  variants: [
    {
      id: "standard",
      name: "Variant",
      type: "option",
      options: [{ id: "standard", label: "Standard" }],
    },
  ],
  faqs: [...DEFAULT_FAQS],
  delivery: { ...DEFAULT_DELIVERY },
  reseller: {
    commissionPercent: 12,
    suggestedPrice: 0,
    facebookCaption: "",
    marketingAssets: [],
  },
};

/**
 * Deterministic lookup of presentation content by product slug. Returns the
 * authored entry when present, otherwise the neutral default. This is the
 * single seam to replace with a CMS fetch later.
 */
export function getContent(slug: string): ProductDetailContent {
  return productDetailContent[slug] ?? defaultContent;
}
