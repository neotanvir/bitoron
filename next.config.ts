import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Bitoron-Version", value: "v0.3.0" },
          { key: "X-Bitoron-Commit", value: "6f784a8" },
        ],
      },
    ];
  },
};

export default nextConfig;
