"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { careWords, Header, latestCare, nightLabel, ScreenSkeleton, SendError, SettingsLink } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { BigButton, Chevron, PhoneIcon } from "@/components/app/screens";
import { callWhy, modeOf, openCheckin, ORB_LABEL, ORB_SUB, ORB_TONE } from "@/components/app/state";
import { CareTeamCard, CuffIcon, LastNightCard, MessageSheet, MoodCard, NightSheet, RowButton, WeekStrip } from "@/components/her/Daily";
import { Orb } from "@/components/her/Orb";
import { greeting } from "@/components/mother/copy";
import { api } from "@/lib/client/api";
import { fmtShortDate, fmtTime, localDateKey } from "@/lib/format";
import type { Night } from "@/lib/types";
import { useNow } from "@/lib/client/now";

export default function Today() {
  const { me, reload } = useMe();
  const router = useRouter();
  const now = useNow();
  const [sheet, setSheet] = useState<null | { k: "night"; n: Night } | { k: "message" }>(null);
  const [failed, setFailed] = useState(false);
  if (!me || !now) return <ScreenSkeleton />;
  const mode = modeOf(me, now);
  const ck = openCheckin(me);
  const nights = me.nights;
  const last = nights[nights.length - 1] ?? null;
  const week = nights.slice(-7);
  const ring = week.map((n): "in" | "out" | "none" => (n.result?.level >= 2 ? "out" : n.result?.grade === "unscored" ? "none" : "in"));
  const today = localDateKey(now);
  const mood = me.events.find((e) => e.type === "mood" && localDateKey(e.t) === today)?.data?.value as number | undefined;
  const care = latestCare(me.events);
  const lastMsg = me.events.find((e) => e.type === "message");
  const name = me.patient.kind === "sim" ? me.patient.name : null;
  const routed = me.flags.find((f) => f.kind === "routed" && f.status === "new");
  // no data is not "on your baseline": say we are waiting, and what to check
  const silent = me.patient.kind === "real" && mode === "baseline" && !!last && now - last.t > 36 * 3600_000;
  const urgent = mode === "now" || mode === "emergency" || mode === "today";
  const why = routed && urgent ? callWhy(me, routed) : null;
  return (
    <main data-testid="today" data-mode={mode}>
      <Header eyebrow={fmtShortDate(now)} title={`${greeting(now).replace(". It's late", "")}${name ? `, ${name}` : ""}`} right={<SettingsLink />} />
      <div className="mt-4 flex flex-col items-center px-6">
        {/* on a short screen the orb gives way so her status is above the fold */}
        <div className="[@media(max-height:640px)]:-my-5 [@media(max-height:640px)]:scale-[0.72]">
          <Orb tone={silent ? "waiting" : ORB_TONE[mode]} size={150} nights={ring} />
        </div>
        <div className="font-title mt-3 text-center text-[30px] leading-tight text-ink" data-testid="orb-label">
          {silent ? "Waiting for your band" : ORB_LABEL[mode]}
        </div>
        <div className="mt-1 text-center text-[15px] text-muted" data-testid="orb-sub">
          {silent && last
            ? `Nothing since the ${nightLabel(last.date).replace("Night", "night")}. Is it charged and on your wrist?`
            : why
              ? `${why} ${ORB_SUB[mode]}`
              : mode === "baseline" && last
                ? // say what the latest night was, and when, rather than a generic "last night"
                  `${last.result?.grade === "unscored" ? "Still learning your normal" : (last.result?.level ?? 0) >= 1 ? "A small change" : "Looked like you"} on the ${nightLabel(last.date).replace("Night", "night")}. Nothing for you to do.`
                : ORB_SUB[mode]}
        </div>
      </div>
      <div className="mt-5 space-y-3 px-5">
        {ck ? (
          <Link href={`/app/checkin/${ck.id}`} data-testid="checkin-start" className="hb-rise flex w-full items-center gap-4 rounded-[24px] bg-white p-4 text-left no-underline shadow-[0_10px_30px_-14px_rgba(45,29,44,0.25)] ring-1 ring-[#5d2d4c]/5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#f5e6d2] text-[#a86f2e]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 7v5l3 2" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold text-ink">{ck.status === "waiting" ? "Next: blood pressure" : ck.kind === "hypertensive" ? "Blood pressure check" : "Quick check-in"}</span>
              <span className="block text-[14px] text-muted">{ck.status === "waiting" ? `Reading ${ck.readings.length + 1} of 2` : `Sent ${fmtTime(ck.sentAt)} · about 2 minutes`}</span>
            </span>
            <Chevron />
          </Link>
        ) : null}
        {!me.reachable && !urgent ? (
          // the whole loop depends on reaching her: say so where she looks
          <Link href="/app/settings" data-testid="not-reachable" className="hb-rise flex items-center gap-3 rounded-[24px] bg-[#f8ecd6] p-4 text-[#7a5418] no-underline">
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold">Turn on notifications</span>
              <span className="block text-[14px]">So a check-in reaches you when your band notices a change.</span>
            </span>
            <Chevron />
          </Link>
        ) : null}
        {routed ? (
          <div className="hb-rise rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/5">
            <BigButton tone={routed.urgency === "same_day" ? "ink" : "rose"} onClick={() => (routed.urgency === "emergency" ? window.location.assign("tel:911") : router.push(routed.urgency === "now" ? "/app/care?call=now" : "/app/care?call=1"))} testid="call-care">
              <PhoneIcon /> {routed.urgency === "emergency" ? "Call 911" : "Call your care team"}
            </BigButton>
          </div>
        ) : null}
        {care ? (
          <div className="hb-rise flex items-start gap-3 rounded-[24px] bg-[#f6e1ee] p-4" data-testid="care-message">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#8c2c64] text-white">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8.5 6.5 12 13 4.5" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-[#5d2d4c]">{care.type === "care_message" ? String(care.data?.text ?? "") : careWords[care.type]}</span>
              <span className="tnum block text-[13px] text-[#8c2c64]/80">
                {care.actorName ? `${care.actorName} · ` : ""}
                {fmtShortDate(care.t)} {fmtTime(care.t)}
              </span>
            </span>
          </div>
        ) : null}
        {/* while a call is needed, a calm night summary would only contradict it */}
        {last && !urgent ? <LastNightCard unit={me.units} night={last} now={now} onOpen={() => setSheet({ k: "night", n: last })} /> : null}
        <MoodCard
          today={mood ?? null}
          onPick={async (v) => {
            await api("/api/me/mood", { body: { value: v } }).then(reload, () => setFailed(true));
          }}
        />
        {mode !== "checkin" ? <RowButton icon={<CuffIcon />} title="Log a blood pressure reading" sub="Anytime. Your care team sees it." onClick={() => router.push("/app/log")} testid="log-bp" /> : null}
        {week.length ? <WeekStrip nights={week} onOpen={(n) => setSheet({ k: "night", n })} /> : null}
        <CareTeamCard hasLine={Boolean(me.careLine)} onMessage={() => setSheet({ k: "message" })} onCall={() => router.push("/app/care?call=1")} lastMessage={lastMsg ? { t: lastMsg.t, type: "her_message", text: String(lastMsg.data?.text ?? "") } : null} />
      </div>
      {failed ? <SendError onClose={() => setFailed(false)} /> : null}
      {sheet?.k === "night" ? <NightSheet night={sheet.n} onClose={() => setSheet(null)} /> : null}
      {sheet?.k === "message" ? (
        <MessageSheet
          onSend={(m) => api("/api/me/messages", { body: { text: m } }).then(reload)}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </main>
  );
}
