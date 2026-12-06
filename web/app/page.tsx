import Link from "next/link";

// Two apps share this server: hers, on her phone, and the care team's console.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-[760px] flex-col justify-center px-6 py-16" data-testid="home">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "radial-gradient(circle at 30% 25%, #dfeae3, #6e9b84)" }}>
          <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden>
            <path d="M5 17c4 0 4.5-7 9-7s5 7 9 7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </span>
        <span className="font-title text-[2rem] leading-none">Her Baseline</span>
      </div>
      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <Link href="/app" className="rounded-[22px] bg-white p-6 no-underline ring-1 ring-[#5d2d4c]/[0.06] hover:ring-[#5d2d4c]/15" data-testid="open-app">
          <div className="text-[1.1rem] font-semibold text-ink">Her app</div>
          <div className="mt-1 text-[0.92rem] text-muted">For the mother. Install it to the home screen.</div>
        </Link>
        <Link href="/care" className="rounded-[22px] bg-ink p-6 text-white no-underline" data-testid="open-care">
          <div className="text-[1.1rem] font-semibold">Care console</div>
          <div className="mt-1 text-[0.92rem] text-white/60">For the postpartum care team.</div>
        </Link>
      </div>
    </main>
  );
}
