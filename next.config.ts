import type { NextConfig } from "next";
import { getAppVersion, getBuildCommit } from "./src/lib/buildInfo";

const appVersion = getAppVersion();
const buildCommit = getBuildCommit();

const nextConfig: NextConfig = {
  output: "standalone",
  skipTrailingSlashRedirect: true,
  // Compression is delegated to the LiteSpeed/HCDN layer. Next's own
  // compress:true streams the SSR response with per-write Z_SYNC_FLUSH, which
  // inflates gzip ~2.5x (86 KB vs 33.7 KB measured on the real homepage) —
  // and the proxy then re-compresses that damaged gzip stream to an even
  // larger ~120 KB Brotli for real browsers. Serving identity lets LiteSpeed
  // buffer and compress once (verified: it already compresses static assets
  // this way, e.g. 4878 B -> 1984 B br).
  compress: false,
  env: {
    BITORON_APP_VERSION: appVersion,
    BITORON_BUILD_COMMIT: buildCommit,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Bitoron-Version", value: appVersion },
          { key: "X-Bitoron-Commit", value: buildCommit },
        ],
      },
    ];
  },
};

export default nextConfig;
