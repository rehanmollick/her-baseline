import { describe, expect, it } from "vitest";
import { fmtTemp, fmtTempDelta } from "../format";

describe("temperatures in her unit", () => {
  it("converts stored °C", () => {
    expect(fmtTemp(38, "F")).toBe("100.4 °F");
    expect(fmtTemp(38, "C")).toBe("38.0 °C");
  });
  it("converts a change, which scales but does not shift", () => {
    expect(fmtTempDelta(0.5, "F")).toBe("+0.9°");
    expect(fmtTempDelta(-0.5, "C")).toBe("−0.5°");
  });
});

import { dateKeyToMs, fmtTime, getTzOffsetMin, localDateKey } from "../format";

describe("Central time, with daylight saving", () => {
  it("is -360 in winter and -300 in summer", () => {
    expect(getTzOffsetMin(Date.UTC(2026, 11, 6, 12))).toBe(-360);
    expect(getTzOffsetMin(Date.UTC(2026, 6, 6, 12))).toBe(-300);
  });
  it("shows summer times at the right hour", () => {
    expect(fmtTime(Date.UTC(2026, 6, 6, 13, 30))).toBe("8:30 AM"); // 13:30 UTC is 8:30 CDT
    expect(fmtTime(Date.UTC(2026, 11, 6, 13, 30))).toBe("7:30 AM"); // and 7:30 CST
  });
  it("finds local midnight on both sides of the switch, and on the switch day", () => {
    for (const key of ["2026-07-06", "2026-12-06", "2026-03-08", "2026-11-01"]) {
      const t = dateKeyToMs(key);
      expect(localDateKey(t)).toBe(key);
      expect(localDateKey(t - 1)).not.toBe(key);
    }
  });
});
