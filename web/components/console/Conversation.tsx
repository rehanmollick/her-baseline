"use client";

// Messages between her and the care team, newest last, with a reply box.

import { useState } from "react";
import { api } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";
import { fmtShortDate, fmtTime } from "@/lib/format";
import type { EventView } from "@/lib/client/types";

export function Conversation({ patientId, events, onSent, reachable = true }: { patientId: string; events: EventView[]; onSent: () => void; reachable?: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const msgs = events.filter((e) => e.type === "message" || e.type === "care_message").slice(0, 20).reverse();
  return (
    <section id="conversation" className="scroll-mt-6 rounded-[18px] bg-white p-5 ring-1 ring-[#5d2d4c]/[0.06]" data-testid="conversation">
      <div className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">Messages</div>
      {msgs.length ? (
        <ul className="mt-3 space-y-2">
          {msgs.map((m) => {
            const hers = m.type === "message";
            return (
              <li key={m.id} className={`flex ${hers ? "justify-start" : "justify-end"}`} data-testid={`msg-${m.type}`}>
                <div className={`max-w-[70%] rounded-2xl px-3.5 py-2 text-[0.9rem] ${hers ? "bg-[#fcedf6] text-ink" : "bg-[#8c2c64] text-white"}`}>
                  {String(m.data?.text ?? "")}
                  <div className={`tnum mt-0.5 text-[0.7rem] ${hers ? "text-muted" : "text-white/70"}`}>
                    {hers ? "Her" : (m.actorName ?? m.actor)} · {fmtShortDate(m.t)} {fmtTime(m.t)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[0.88rem] text-muted">No messages yet.</p>
      )}
      {!reachable ? (
        <p className="mt-3 text-[0.82rem] text-[#7a5418]" data-testid="reply-unreachable">
          Her phone isn&apos;t set up for notifications: she&apos;ll see a reply only when she opens the app. Call her if it can&apos;t wait.
        </p>
      ) : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setBusy(true);
          const ok = await api(`/api/patients/${patientId}/messages`, { body: { text: text.trim() } }).then(
            () => true,
            (err: Error) => (toast(`Not sent: ${err.message}`, { tone: "alert" }), false),
          );
          setBusy(false);
          if (ok) setText("");
          onSent();
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write to her" className="h-10 min-w-0 flex-1 rounded-full bg-[#fcedf6] px-4 text-[0.9rem] outline-none focus:ring-2 focus:ring-[#8c2c64]" data-testid="reply-input" />
        <button type="submit" className="btn btn-primary h-10" disabled={!text.trim() || busy} data-testid="reply-send">
          Send
        </button>
      </form>
    </section>
  );
}
