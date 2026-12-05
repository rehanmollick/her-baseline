import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countNights } from "../derive";
import { poissonInterval95 } from "../stats";
import type { Patient, SensitivitySweep } from "../types";

const ART = join(__dirname, "..", "..", "public", "artifacts");

describe("poissonInterval95", () => {
  it("matches the exact (Garwood) table", () => {
    const [lo0, hi0] = poissonInterval95(0);
    expect(lo0).toBe(0);
    expect(hi0).toBeCloseTo(3.689, 2);
    const [lo3, hi3] = poissonInterval95(3);
    expect(lo3).toBeCloseTo(0.619, 2);
    expect(hi3).toBeCloseTo(8.767, 2);
    const [lo24, hi24] = poissonInterval95(24);
    expect(lo24).toBeCloseTo(15.377, 1);
    expect(hi24).toBeCloseTo(35.71, 1);
  });
});

describe("the dial at the shipped setting", () => {
  it("reproduces the nightly results of the real bands", () => {
    const sweep = JSON.parse(readFileSync(join(ART, "sensitivity.json"), "utf8")) as SensitivitySweep;
    const real: Patient[] = readdirSync(join(ART, "patients"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(join(ART, "patients", f), "utf8")) as Patient)
      .filter((p) => p.source === "real");
    const c = countNights(real);
    const row = sweep.rows.find((r) => r.shipped);
    expect(row).toBeTruthy();
    expect({ nights: row!.real.nights, watch: row!.real.watch, checkin: row!.real.checkin }).toEqual({ nights: c.nights, watch: c.watch, checkin: c.checkin });
  });
});
