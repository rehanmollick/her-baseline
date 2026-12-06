"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { careWords, Header, ScreenSkeleton, SendError } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { Calling } from "@/components/app/screens";
import { CareTeamCard, MessageSheet } from "@/components/her/Daily";
import { api } from "@/lib/client/api";
import { fmtShortDate, fmtTime } from "@/lib/format";

export default function Care() {
  const { me, reload } = useMe();
  const [sheet, setSheet] = useState(false);
  const [failed, setFailed] = useState(false);
  // ?call=1 (or ?call=now from an urgent result) opens the call screen; read the same way on server and client
  const params = useSearchParams();
  const asked = params.get("call");
  const [dismissed, setDismissed] = useState(false);
  const [opened, setOpened] = useState(false);
  const calling = opened || (asked !== null && !dismissed);
  if (calling)
    return (
      <Calling
        who="care"
        urgent={asked === "now"}
        number={me?.careLine}
        onEnd={() => {
          setOpened(false);
          setDismissed(true);
        }}
      />
    );
  if (!me) return <ScreenSkeleton />;
  const thread = me.events.filter((e) => e.type === "message" || e.type === "care_message" || (["acknowledged", "called", "resolved"].includes(e.type) && e.actor !== "engine" && e.actor !== "rules"));
  const lastMsg = me.events.find((e) => e.type === "message");
  return (
    <main data-testid="care-tab">
      <Header eyebrow="Your nurses and midwives" title="Care team" />
      <div className="mt-5 space-y-3 px-5">
        <CareTeamCard hasLine={Boolean(me.careLine)} onMessage={() => setSheet(true)} onCall={() => setOpened(true)} lastMessage={lastMsg ? { t: lastMsg.t, type: "her_message", text: String(lastMsg.data?.text ?? "") } : null} />
        <div className="pt-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Messages</div>
        {thread.length ? null : <p className="text-[15px] text-muted">Nothing yet. Messages between you and your care team, and anything they do about your check-ins, show here.</p>}
        <ul className="space-y-2">
          {thread.map((e) => {
            const mine = e.type === "message";
            return (
              <li key={e.id} className={`flex ${mine ? "justify-end" : "justify-start"}`} data-testid={`thread-${e.type}`}>
                <div className={`max-w-[80%] rounded-[20px] px-4 py-2.5 ${mine ? "bg-ink text-white" : "bg-[#eeedfb] text-[#2e2a86]"}`}>
                  <div className="text-[15px]">{mine || e.type === "care_message" ? String(e.data?.text ?? "") : careWords[e.type]}</div>
                  <div className={`tnum mt-0.5 text-[11px] ${mine ? "text-white/55" : "text-[#5b54d6]/70"}`}>
                    {!mine && e.actorName ? `${e.actorName} · ` : ""}
                    {fmtShortDate(e.t)} {fmtTime(e.t)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {failed ? <SendError onClose={() => setFailed(false)} /> : null}
      {sheet ? (
        <MessageSheet
          onSend={(m) => api("/api/me/messages", { body: { text: m } }).then(reload)}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </main>
  );
}
