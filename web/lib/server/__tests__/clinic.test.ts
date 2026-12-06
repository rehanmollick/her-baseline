// The care line a clinic types on the System page: ordinary ways of writing a number are accepted.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb } = await import("../db");
const { careLine, setCareLine } = await import("../clinic");

afterAll(() => closeDb());

describe("setCareLine", () => {
  it.each(["(512) 555-0142", "512-555-0142", "+1 512 555 0142", "512.555.0142", "911"])("accepts %s", (n) => {
    setCareLine(n);
    expect(careLine()).toBe(n);
  });

  it.each(["call us", "12", "+1 (512) 555-0142 ext 9", "<script>"])("refuses %s", (n) => {
    expect(() => setCareLine(n)).toThrow("not a phone number");
  });

  it("clears with an empty string", () => {
    setCareLine("");
    expect(careLine()).toBeNull();
  });
});
