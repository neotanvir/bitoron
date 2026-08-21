import type { NextConfig } from "next";
import { getAppVersion, getBuildCommit } from "./src/lib/buildInfo";

const appVersion = getAppVersion();
const buildCommit = getBuildCommit();

const nextConfig: NextConfig = {
  output: "standalone",
  skipTrailingSlashRedirect: true,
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
