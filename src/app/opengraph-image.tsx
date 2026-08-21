import { ImageResponse } from "next/og";

export const alt = "Bitoron.bd — Grow, Sell & Earn Without Inventory";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 104, fontWeight: 800 }}>
          <span style={{ color: "#14181f" }}>BITORON</span>
          <span style={{ color: "#d9600f" }}>.BD</span>
        </div>
        <div style={{ marginTop: 20, fontSize: 34, color: "#4b5563", display: "flex" }}>
          Grow • Sell • Earn — Zero-Investment Reselling
        </div>
        <div
          style={{
            marginTop: 44,
            padding: "14px 36px",
            borderRadius: 999,
            background: "#d9600f",
            color: "#ffffff",
            fontSize: 26,
            fontWeight: 600,
            display: "flex",
          }}
        >
          Bangladesh&apos;s Reseller Marketplace
        </div>
      </div>
    ),
    { ...size },
  );
}
