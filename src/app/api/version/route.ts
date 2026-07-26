import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      status: "online",
      application: "Bitoron.bd",
      version: "v0.3.0",
      commit: "6f784a8",
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? "production",
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        "X-Bitoron-Version": "v0.3.0",
        "X-Bitoron-Commit": "6f784a8",
      },
    },
  );
}
