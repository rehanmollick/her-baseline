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
  setTimeout(() => void ensureSeeded(selfOrigin()).catch(() => undefined), 3000).unref?.();
  // unanswered check-ins become the care team's to chase (every 5 minutes)
  const { sweepOverdue, sweepSilent } = await import("./lib/server/care");
  setInterval(() => {
    try {
      sweepOverdue();
      sweepSilent();
    } catch {
      /* the next sweep tries again */
    }
  }, 5 * 60_000).unref?.();
  if (!hours) return;
  const { syncAll } = await import("./lib/server/sync");
  const { isSeeded } = await import("./lib/server/seed");
  setInterval(() => {
    if (isSeeded()) void syncAll(selfOrigin(), "schedule");
  }, hours * 3600_000).unref?.();
}
