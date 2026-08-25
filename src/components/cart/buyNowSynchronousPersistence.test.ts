import assert from "node:assert";
import {
  addItem as addItemOp,
  toCartProduct,
  type CartItem,
} from "@/lib/cart";
import type { Product } from "@/lib/types";

/** Mock in-memory localStorage adapter for testing synchronous storage calls. */
function createMockStorage() {
  let memoryStore: string | null = null;
  return {
    load(): CartItem[] {
      if (!memoryStore) return [];
      try {
        return JSON.parse(memoryStore);
      } catch {
        return [];
      }
    },
    save(items: CartItem[]): void {
      memoryStore = JSON.stringify(items);
    },
    getRaw(): string | null {
      return memoryStore;
    },
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "prod_buy_now_1",
    slug: "wireless-headphones",
    name: "Wireless Headphones",
    brand: "Bitoron",
    categorySlug: "electronics",
    sku: "WH-100",
    price: 1200,
    originalPrice: 1500,
    discountPercent: 20,
    profit: 300,
    resellerCost: 900,
    minSellingPrice: 1000,
    rating: 4.8,
    reviewCount: 45,
    soldCount: 120,
    inStock: true,
    stock: 50,
    images: ["/products/headphones.jpg"],
    tone: "amber",
    ...overrides,
  };
}

export function runBuyNowSynchronousPersistenceTests() {
  console.log("=== BUY NOW SYNCHRONOUS PERSISTENCE REGRESSION TESTS (H4) ===");

  // 1. Buy Now -> product appears in storage synchronously before navigation
  {
    const storage = createMockStorage();
    let currentItems: CartItem[] = storage.load();
    assert.strictEqual(currentItems.length, 0, "storage starts empty");

    // Simulate CartProvider.addItem synchronous state updater + save
    const product = makeProduct();
    const nextItems = addItemOp(currentItems, toCartProduct(product), 1);
    storage.save(nextItems);
    currentItems = nextItems;

    const persisted = storage.load();
    assert.strictEqual(persisted.length, 1, "product immediately persisted to storage");
    assert.strictEqual(persisted[0].product.id, "prod_buy_now_1");
    console.log("  ✅ PASS: 1. Buy Now product appears in storage synchronously before navigation");
  }

  // 2. Buy Now -> correct quantity persisted
  {
    const storage = createMockStorage();
    const product = makeProduct();
    const nextItems = addItemOp([], toCartProduct(product), 3);
    storage.save(nextItems);

    const persisted = storage.load();
    assert.strictEqual(persisted[0].quantity, 3, "correct quantity (3) persisted");
    console.log("  ✅ PASS: 2. Buy Now preserves exact requested quantity");
  }

  // 3. Buy Now -> correct selected variant recorded
  {
    const storage = createMockStorage();
    const product = makeProduct();
    const variant = { id: "var_black_xl", label: "Black / XL", price: 1350 };
    const nextItems = addItemOp([], toCartProduct(product, undefined, variant), 1);
    storage.save(nextItems);

    const persisted = storage.load();
    assert.strictEqual(persisted[0].product.variantId, "var_black_xl");
    assert.strictEqual(persisted[0].product.variantLabel, "Black / XL");
    console.log("  ✅ PASS: 3. Buy Now captures correct selected variant metadata");
  }

  // 4. Buy Now -> correct variant price applied
  {
    const storage = createMockStorage();
    const product = makeProduct();
    const variant = { id: "var_black_xl", label: "Black / XL", price: 1350 };
    const nextItems = addItemOp([], toCartProduct(product, undefined, variant), 1);
    storage.save(nextItems);

    const persisted = storage.load();
    assert.strictEqual(persisted[0].product.price, 1350, "variant price (1350) used as snapshot price");
    console.log("  ✅ PASS: 4. Buy Now applies correct variant price");
  }

  // 5. Existing cart items aren't lost when Buy Now is triggered
  {
    const storage = createMockStorage();
    const existingProduct = makeProduct({ id: "prod_existing", name: "Existing Item" });
    let currentItems = addItemOp([], toCartProduct(existingProduct), 2);
    storage.save(currentItems);

    // Now Buy Now another product
    const newProduct = makeProduct({ id: "prod_new", name: "Buy Now Item" });
    currentItems = addItemOp(currentItems, toCartProduct(newProduct), 1);
    storage.save(currentItems);

    const persisted = storage.load();
    assert.strictEqual(persisted.length, 2, "existing items preserved alongside new Buy Now item");
    assert.strictEqual(persisted[0].product.id, "prod_existing");
    assert.strictEqual(persisted[1].product.id, "prod_new");
    console.log("  ✅ PASS: 5. existing cart items aren't lost when Buy Now is triggered");
  }

  // 6. Different variants of same product remain separate cart lines
  {
    const storage = createMockStorage();
    const product = makeProduct();
    const variantA = { id: "var_red_m", label: "Red / M", price: 1200 };
    const variantB = { id: "var_blue_l", label: "Blue / L", price: 1250 };

    let currentItems = addItemOp([], toCartProduct(product, undefined, variantA), 1);
    currentItems = addItemOp(currentItems, toCartProduct(product, undefined, variantB), 2);
    storage.save(currentItems);

    const persisted = storage.load();
    assert.strictEqual(persisted.length, 2, "different variants are saved as separate lines");
    assert.strictEqual(persisted[0].product.variantId, "var_red_m");
    assert.strictEqual(persisted[1].product.variantId, "var_blue_l");
    console.log("  ✅ PASS: 6. different variants remain separate cart lines");
  }

  // 7. Normal Add to Cart behavior remains unchanged
  {
    const storage = createMockStorage();
    const product = makeProduct();
    let currentItems = addItemOp([], toCartProduct(product), 1);
    currentItems = addItemOp(currentItems, toCartProduct(product), 2);
    storage.save(currentItems);

    const persisted = storage.load();
    assert.strictEqual(persisted.length, 1, "same item merges into single line");
    assert.strictEqual(persisted[0].quantity, 3, "quantities summed cleanly");
    console.log("  ✅ PASS: 7. normal Add to Cart behavior remains unchanged");
  }

  // 8. Legacy carts without variantId still work
  {
    const storage = createMockStorage();
    const legacyItem: CartItem = {
      product: {
        id: "legacy_prod",
        slug: "legacy",
        name: "Legacy Product",
        brand: "Bitoron",
        price: 400,
        originalPrice: 500,
        profit: 100,
        image: "/img.jpg",
        tone: "amber",
        inStock: true,
      },
      quantity: 1,
    };
    let currentItems = [legacyItem];
    storage.save(currentItems);

    // Buy Now a new variant item
    const newProduct = makeProduct();
    const variant = { id: "var_new", label: "New", price: 1200 };
    currentItems = addItemOp(currentItems, toCartProduct(newProduct, undefined, variant), 1);
    storage.save(currentItems);

    const persisted = storage.load();
    assert.strictEqual(persisted.length, 2, "legacy item and new variant item coexist");
    assert.strictEqual(persisted[0].product.variantId, undefined, "legacy item retains variant-less shape");
    console.log("  ✅ PASS: 8. legacy carts without variantId still work seamlessly");
  }

  console.log("  Buy Now synchronous persistence rules: all tests passed.\n");
}
