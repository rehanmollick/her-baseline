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
