// Runs once when the server starts: the scheduled Sensor Bio sync.
// Every HB_SYNC_HOURS hours (default 6; 0 turns it off), every real band is pulled and ingested.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const hours = Number(process.env.HB_SYNC_HOURS ?? 6);
  // unanswered check-ins become the care team's to chase (every 5 minutes)
  const { sweepOverdue } = await import("./lib/server/care");
  setInterval(() => {
    try {
      sweepOverdue();
    } catch {
      /* the next sweep tries again */
    }
  }, 5 * 60_000).unref?.();
  if (!hours) return;
  const { selfOrigin } = await import("./lib/server/api");
  const { syncAll } = await import("./lib/server/sync");
  const { isSeeded } = await import("./lib/server/seed");
  setInterval(() => {
    if (isSeeded()) void syncAll(selfOrigin(), "schedule");
  }, hours * 3600_000).unref?.();
}
