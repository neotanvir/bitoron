import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Bitoron-Version", value: "v0.4.0" },
          { key: "X-Bitoron-Commit", value: "bc5cb72" },
        ],
      },
    ];
  },
};

export default nextConfig;
