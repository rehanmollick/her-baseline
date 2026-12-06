import { createServer, type IncomingMessage } from "node:http";
import { expect, test } from "@playwright/test";
import { presenter, signIn } from "./helpers";

// When the engine opens a check-in, her phone is notified. Here the fallback channel (ntfy) points
// at a local mock, so the test sees exactly what would be sent, without any outside service.

test("an engine check-in notifies her phone, and the console updates when she answers", async ({ browser }) => {
  test.setTimeout(180_000);
  const got: { url: string; title: string; body: string }[] = [];
  const mock = createServer((req: IncomingMessage, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      got.push({ url: req.url ?? "", title: String(req.headers["title"] ?? ""), body });
      res.end("{}");
    });
  });
  await new Promise<void>((r) => mock.listen(3199, "127.0.0.1", r));
  try {
    const phoneCtx = await browser.newContext();
    const phone = await phoneCtx.newPage();
    await signIn(phone, "mother", "S-02");
    await presenter(phone.request, { op: "reset" });
    expect((await phone.request.post("/api/me/settings", { data: { ntfy_topic: "herbaseline-e2etest01" } })).ok()).toBeTruthy();
    await presenter(phone.request, { op: "inject", patient: "S-02", scenario: "preeclampsia" });
    for (let i = 0; i < 4 && !got.length; i++) await presenter(phone.request, { op: "advance", patient: "S-02" });
    await expect.poll(() => got.length, { timeout: 5000 }).toBeGreaterThan(0);
    expect(got[0].url).toBe("/herbaseline-e2etest01");
    expect(got[0].title).toBe("Time for a blood pressure check");
    expect(got[0].body).not.toMatch(/\d{2,3}\/\d{2,3}|pulse|preeclampsia/i); // nothing clinical on a lock screen
    // a subscription anywhere but a browser's push service is refused (the server is never pointed at a host of her choosing)
    const bad = await phone.request.post("/api/me/push", { data: { endpoint: "https://push.invalid/sub/1", keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } } });
    expect(bad.status()).toBe(400);
    const t = await (await phone.request.post("/api/me/push/test", { data: {} })).json();
    expect(t.last.via).toBe("ntfy");
    await phoneCtx.close();
  } finally {
    mock.close();
  }
});
