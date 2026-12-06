"use client";

/** Her daily orb: a soft, breathing sphere. Its color is the one thing she needs to read. */

export type OrbTone = "baseline" | "checkin" | "today" | "now" | "care" | "waiting";

const TONES: Record<OrbTone, { a: string; b: string; c: string; glow: string }> = {
  baseline: { a: "#dfeae3", b: "#7fcaa7", c: "#2f8f69", glow: "rgba(110,155,132,0.35)" },
  checkin: { a: "#f5e6d2", b: "#e8b47e", c: "#a86f2e", glow: "rgba(185,129,58,0.35)" },
  today: { a: "#f8ecd6", b: "#dcae5f", c: "#d9892a", glow: "rgba(201,150,63,0.38)" },
  now: { a: "#f6dfe2", b: "#d98990", c: "#d3343a", glow: "rgba(207,50,56,0.42)" },
  care: { a: "#f6e1ee", b: "#a9a3f2", c: "#8c2c64", glow: "rgba(140,44,100,0.35)" },
  // no data: neither well nor unwell
  waiting: { a: "#f5e4ef", b: "#c9c7c1", c: "#8d8b85", glow: "rgba(120,118,112,0.25)" },
};

export function Orb({ tone, size = 220, nights = [] }: { tone: OrbTone; size?: number; nights?: ("in" | "out" | "none")[] }) {
  const c = TONES[tone];
  const ring = size + 34;
  const r = ring / 2 - 3;
  const dots = nights.slice(-7);
  return (
    <div className="relative grid place-items-center" style={{ width: ring, height: ring }} data-orb={tone}>
      {/* seven nights around the orb: filled when she slept on her baseline */}
      <svg width={ring} height={ring} className="absolute inset-0" aria-hidden>
        <circle cx={ring / 2} cy={ring / 2} r={r} fill="none" stroke="rgba(45,29,44,0.06)" strokeWidth="1.5" />
        {dots.map((d, i) => {
          const a = (-90 + (i - (dots.length - 1) / 2) * 13) * (Math.PI / 180);
          const x = ring / 2 + r * Math.cos(a);
          const y = ring / 2 + r * Math.sin(a);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === dots.length - 1 ? 4.2 : 3.2}
              fill={d === "in" ? "#6e9b84" : d === "out" ? "#b9813a" : "#afa5bd"}
              style={{ transition: "fill 700ms var(--ease)" }}
            />
          );
        })}
      </svg>
      <div
        className="hb-breathe relative rounded-full"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 34% 28%, ${c.a} 0%, ${c.b} 48%, ${c.c} 100%)`,
          boxShadow: `0 30px 60px -18px ${c.glow}, inset 0 -18px 40px rgba(0,0,0,0.08), inset 0 10px 30px rgba(255,255,255,0.5)`,
          transition: "background 900ms var(--ease), box-shadow 900ms var(--ease)",
        }}
      >
        <div
          className="absolute rounded-full"
          style={{ left: "18%", top: "12%", width: "38%", height: "26%", background: "radial-gradient(closest-side, rgba(255,255,255,0.75), rgba(255,255,255,0))", filter: "blur(2px)" }}
        />
      </div>
    </div>
  );
}
