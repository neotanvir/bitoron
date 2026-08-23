// Mocks Next.js "server-only" package when running standalone node test scripts
try {
  const resolved = require.resolve("server-only");
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: {},
  };
} catch {
  // Ignore if server-only is not present
}
