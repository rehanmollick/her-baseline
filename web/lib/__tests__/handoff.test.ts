import { describe, expect, it } from "vitest";
import { forHer, SYMPTOM_WORDS } from "@/components/mother/copy";

// The hand-off page says her words in the third person. No first person may survive, for any symptom.
describe("hand-off script", () => {
  it("turns every symptom phrase into the third person", () => {
    for (const [key, words] of Object.entries(SYMPTOM_WORDS)) {
      const said = forHer(`I am 8 days after giving birth. My band flagged a change and I have ${words}. My pulse was 112.`);
      expect(said, key).not.toMatch(/\b(I|my|My|me|am)\b/);
      expect(said, key).toMatch(/^She is 8 days after giving birth\. Her band flagged a change and she has /);
      // no bare verb left behind by the pronoun swap ("she stand")
      expect(said, key).not.toMatch(/\bshe (stand|feel|have|am|lie|wake|cough)\b/);
    }
  });
  it("keeps numbers and readings untouched", () => {
    expect(forHer("My blood pressure readings were 152/96 and 164/108.")).toBe("Her blood pressure readings were 152/96 and 164/108.");
    expect(forHer("My band and my check-in suggest I should be checked.")).toBe("Her band and her check-in suggest she should be checked.");
  });
});
