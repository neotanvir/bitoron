import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as vm from "node:vm";

/**
 * BEHAVIORAL security tests for public/sw.js (PWA Phase 3).
 *
 * The real worker file is executed inside a Node VM with mocked
 * `self`/`caches`/`fetch`, and its actual registered `fetch`/`activate`
 * listeners are driven with simulated events. This verifies the worker's
 * runtime behaviour — not just its source text — which matters because the
 * whole point of this worker is what it REFUSES to do.
 */
export async function runServiceWorkerBehaviorTests() {
  console.log("=== SERVICE WORKER BEHAVIOR TESTS ===");

  const swSource = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");

  // ---- tiny SW environment mock ----
  let fetchHandler: ((event: unknown) => void) | undefined;
  let activateHandler: ((event: unknown) => void) | undefined;
  const cacheStore = new Map<string, Map<string, Response>>();
  const fetchLog: string[] = [];
  let fetchImpl: (url: string) => Promise<Response> = async () => new Response("net");

  const makeCache = (name: string) => ({
    name,
    match: async (req: Request) => cacheStore.get(name)?.get(req.url) ?? undefined,
    put: async (req: Request, res: Response) => {
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      cacheStore.get(name)!.set(req.url, res);
    },
  });
  const cachesMock = {
    open: async (name: string) => makeCache(name),
    keys: async () => [...cacheStore.keys()],
    delete: async (name: string) => cacheStore.delete(name),
  };
  const registrationMock = { unregister: async () => true };

  const sandbox: Record<string, unknown> = {
    caches: cachesMock,
    fetch: (input: RequestInfo) => {
      const url = typeof input === "string" ? input : input.url;
      fetchLog.push(url);
      return fetchImpl(url);
    },
    Request,
    Response,
    URL,
    Promise,
    console,
    setTimeout,
    registration: registrationMock,
  };
  const selfMock: Record<string, unknown> = {
    location: { origin: "https://bitoron.bd" },
    registration: registrationMock,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      if (type === "fetch") fetchHandler = handler;
      if (type === "activate") activateHandler = handler;
    },
  };
  sandbox.self = selfMock;
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox);

  assert.ok(fetchHandler, "worker registered a fetch listener");
  assert.ok(activateHandler, "worker registered an activate listener");

  /** Drive one duck-typed request through the worker's fetch listener. */
  async function runRequest(
    url: string,
    init: { method?: string; mode?: string; headers?: Record<string, string> } = {},
  ): Promise<{ handled: boolean; response: Response | null }> {
    const request = {
      url,
      method: init.method ?? "GET",
      mode: init.mode ?? "no-cors",
      headers: {
        has: (name: string) => Boolean(init.headers && Object.keys(init.headers).some((k) => k.toLowerCase() === name.toLowerCase())),
      },
    };
    let resolveDone: (r: Response | null) => void = () => {};
    const done = new Promise<Response | null>((res) => { resolveDone = res; });
    let responded = false;
    fetchHandler!({
      request,
      respondWith: (r: Response | Promise<Response>) => {
        responded = true;
        Promise.resolve(r).then(resolveDone);
      },
      waitUntil: () => {},
    });
    const response = responded ? await done : null;
    return { handled: responded, response };
  }

  // 1. Non-GET (Server Actions) is never intercepted
  {
    fetchLog.length = 0;
    const { handled } = await runRequest("https://bitoron.bd/admin/products", { method: "POST" });
    assert.strictEqual(handled, false, "POST not intercepted");
    assert.strictEqual(fetchLog.length, 0, "no network call made by SW for POST");
    console.log("  ✅ PASS: 1. Server Action POST — never intercepted");
  }

  // 2. Navigation: network-only online; synthetic offline on failure; never cached
  {
    const online = await runRequest("https://bitoron.bd/products/argan-hair-oil", { mode: "navigate" });
    assert.ok(online.handled, "navigation handled by SW");
    assert.strictEqual(online.response!.status, 200, "online navigation passes through network");
    assert.strictEqual(cacheStore.size, 0, "no cache entries created for navigation");
    const prevFetch = fetchImpl;
    fetchImpl = async () => { throw new Error("offline"); };
    const offline = await runRequest("https://bitoron.bd/products/argan-hair-oil", { mode: "navigate" });
    assert.ok(offline.handled, "offline navigation responded");
    assert.strictEqual(offline.response!.status, 503, "offline page is 503");
    assert.ok(String(offline.response!.headers.get("Cache-Control")).includes("no-store"), "synthetic page is no-store");
    const body = await offline.response!.text();
    assert.ok(body.includes("You're offline"), "offline copy present");
    fetchImpl = prevFetch;
    console.log("  ✅ PASS: 2. navigations network-only + synthetic offline (no HTML cache)");
  }

  // 3. /api/* — never intercepted
  {
    const a = await runRequest("https://bitoron.bd/api/auth/get-session");
    assert.strictEqual(a.handled, false, "api untouched");
    const b = await runRequest("https://bitoron.bd/api/version");
    assert.strictEqual(b.handled, false);
    console.log("  ✅ PASS: 3. /api/* network-only");
  }

  // 4. Cross-origin — never intercepted
  {
    const { handled } = await runRequest("https://res.cloudinary.com/eumk1wwe/image/upload/w_640/x.jpg");
    assert.strictEqual(handled, false, "cross-origin untouched");
    console.log("  ✅ PASS: 4. cross-origin (Cloudinary) untouched");
  }

  // 5. RSC payloads — never intercepted
  {
    const { handled } = await runRequest("https://bitoron.bd/products?_rsc=abc");
    assert.strictEqual(handled, false, "_rsc untouched");
    const headed = await runRequest("https://bitoron.bd/products", { headers: { RSC: "1" } });
    assert.strictEqual(headed.handled, false, "RSC-header request untouched");
    console.log("  ✅ PASS: 5. RSC/prefetch payloads untouched");
  }

  // 6. Non-allowlisted same-origin GETs — untouched
  {
    for (const path of ["/_next/image?url=x", "/products/photo.webp", "/offline", "/banners/hero-default-desktop.svg"]) {
      const { handled } = await runRequest("https://bitoron.bd" + path);
      assert.strictEqual(handled, false, path + " untouched");
    }
    console.log("  ✅ PASS: 6. default-deny for all non-allowlisted paths (incl. /_next/image, /offline)");
  }

  // 7. Allowlisted /_next/static — cache-first, then cache hit without network
  {
    fetchLog.length = 0;
    fetchImpl = async () => new Response("console.log('hashed')", { status: 200 });
    const first = await runRequest("https://bitoron.bd/_next/static/chunks/app/page-abc123.js");
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(first.handled, "static asset handled");
    assert.strictEqual(fetchLog.length, 1, "first hit went to network");
    assert.ok(cacheStore.has("bitoron-static-v1"), "versioned cache created");
    fetchLog.length = 0;
    const second = await runRequest("https://bitoron.bd/_next/static/chunks/app/page-abc123.js");
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(second.handled, "second hit handled");
    assert.strictEqual(fetchLog.length, 0, "second hit served from cache (no network)");
    const body = await second.response!.text();
    assert.ok(body.includes("hashed"), "cached body correct");
    console.log("  ✅ PASS: 7. /_next/static cache-first (network once, then cache)");
  }

  // 8. Activate purges old cache versions, keeps current
  {
    cacheStore.set("bitoron-static-v0", new Map());
    cacheStore.set("unrelated-cache", new Map());
    let activateDone = false;
    activateHandler!({ waitUntil: (p: Promise<unknown>) => p.then(() => { activateDone = true; }) });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(activateDone, "activate completed");
    const keys = [...cacheStore.keys()];
    assert.ok(!keys.includes("bitoron-static-v0"), "old version purged");
    assert.ok(keys.includes("bitoron-static-v1"), "current kept");
    assert.ok(keys.includes("unrelated-cache"), "foreign caches not touched");
    console.log("  ✅ PASS: 8. activation purges only old bitoron-static-* versions");
  }

  // 9. Lifecycle + kill-switch source guards (comments stripped so the
  //    guards match executable code, not their own documentation)
  {
    const codeOnly = swSource
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    assert.ok(!/skipWaiting\s*\(/.test(codeOnly), "no skipWaiting call");
    assert.ok(!/clients\.claim/.test(codeOnly), "no clients.claim call");
    assert.ok(swSource.includes("NEXT_PUBLIC_ENABLE_SW"), "kill switch documented");
    assert.ok(swSource.includes("RETIRED = false"), "in-file retirement switch present, off");
    console.log("  ✅ PASS: 9. no skipWaiting/claim; kill switch + self-retire documented");
  }

  console.log("✅ ALL SERVICE WORKER BEHAVIOR TESTS PASSED!\n");
}

if (require.main === module) {
  runServiceWorkerBehaviorTests();
}
