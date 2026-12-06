// The app icon at any size (192, 512 for the manifest; 180 for iOS): a green tile with her wave.
import { ImageResponse } from "next/og";

export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const n = Math.min(1024, Math.max(32, Number((await ctx.params).size) || 512));
  return new ImageResponse(
    (
      <div style={{ width: n, height: n, display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(circle at 30% 25%, #dfeae3, #6e9b84)" }}>
        <svg width={n * 0.6} height={n * 0.6} viewBox="0 0 28 28">
          <path d="M5 17c4 0 4.5-7 9-7s5 7 9 7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: n, height: n },
  );
}
