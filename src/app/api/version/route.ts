import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  const version = process.env.BITORON_APP_VERSION ?? "unknown";
  const commit = process.env.BITORON_BUILD_COMMIT ?? "unknown";

  return NextResponse.json(
    {
      status: "online",
      application: "Bitoron.bd",
      version,
      commit,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? "production",
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        "X-Bitoron-Version": version,
        "X-Bitoron-Commit": commit,
      },
    },
  );
}
