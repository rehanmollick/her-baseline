import { describe, expect, it } from "vitest";
import { herReason } from "../words";

describe("herReason", () => {
  it("says the care team's reason in her words", () => {
    expect(herReason("Heart rate and HRV off her usual")).toBe("Heart rate and heart rate variability off your usual");
    expect(herReason("Pulse shape drifted on 2 nights")).toMatch(/^The shape of your pulse changed on 2 nights/);
    expect(herReason("Heart rate up 22 bpm over 4 h, pulse 30% weaker")).toBe("Heart rate up 22 bpm over 4 h, pulse 30% weaker");
    expect(herReason(null)).toBeNull();
  });
});
