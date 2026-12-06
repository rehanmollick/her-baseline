// Runs once when the server starts:
// - the first-start seed, in the background, so nobody waits for it;
// - the sweep that hands unanswered check-ins to the care team and nudges her when her band
//   has gone silent (every 5 minutes);
// - the scheduled Sensor Bio sync: every HB_SYNC_HOURS hours (default 6; 0 turns it off),
//   every real band is pulled and ingested.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { selfOrigin } = await import("./lib/server/api");
  const hours = Number(process.env.HB_SYNC_HOURS ?? 6);
  // first start: seed in the background once the server is listening (the simulator posts to it),
  // so the first person to open either app does not wait for it
  const { ensureSeeded } = await import("./lib/server/seed");
  // say how it went in the server log (no data, no secrets); a failure (e.g. a cold Python worker) retries once
  const seedOnce = (attempt: number) => {
    const t0 = Date.now();
    ensureSeeded(selfOrigin())
      .then(() => console.log(`[seed] ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`))
      .catch((e: Error) => {
        console.error(`[seed] attempt ${attempt} failed: ${e.message}`);
        if (attempt < 2) setTimeout(() => seedOnce(attempt + 1), 15_000).unref?.();
      });
  };
  setTimeout(() => seedOnce(1), 3000).unref?.();
  // unanswered check-ins become the care team's to chase (every 5 minutes)
  const { sweepOverdue, sweepSilent } = await import("./lib/server/care");
  setInterval(() => {
    // each on its own: one failing never skips the other
    for (const sweep of [sweepOverdue, sweepSilent]) {
      try {
        sweep();
      } catch (e) {
        console.error(`[sweep] ${sweep.name} failed: ${(e as Error).message}`);
      }
    }
  }, 5 * 60_000).unref?.();
  if (!hours) return;
  const { syncAll } = await import("./lib/server/sync");
  const { isSeeded } = await import("./lib/server/seed");
  // when the next scheduled pull is due, for the System page
  const g = globalThis as unknown as { __hbNextSync?: number };
  g.__hbNextSync = Date.now() + hours * 3600_000;
  setInterval(() => {
    g.__hbNextSync = Date.now() + hours * 3600_000;
    if (isSeeded()) void syncAll(selfOrigin(), "schedule");
  }, hours * 3600_000).unref?.();
}
