// GET /api/patients/:id/export: every night with its signals and the engine's verdict, for a spreadsheet.
import type { NextRequest } from "next/server";
import { handle, HttpError, need } from "@/lib/server/api";
import { db } from "@/lib/server/db";

const COLS = ["date", "hours", "asleep_hours", "hr", "hrv", "resp", "temp", "spo2", "pulse_drift", "level", "grade", "score", "confidence", "moved", "rule", "headline"];

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => {
    need(req, "clinician");
    const rows = db().prepare("SELECT input, result FROM nights WHERE patient_id = ? ORDER BY date").all(id) as { input: string; result: string | null }[];
    if (!rows.length) throw new HttpError(404, "no nights");
    const lines = [COLS.join(",")];
    for (const r of rows) {
      const n = JSON.parse(r.input);
      const x = r.result ? JSON.parse(r.result) : {};
      lines.push(
        [n.date, n.hours, n.asleep_hours, n.hr, n.hrv, n.resp, n.temp, n.spo2, n.pulse_drift, x.level, x.grade, x.score, x.confidence?.value, (x.moved ?? []).join(" "), x.rule, x.headline].map(cell).join(","),
      );
    }
    return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${id}-nights.csv"`, "Cache-Control": "no-store" } });
  });
}
