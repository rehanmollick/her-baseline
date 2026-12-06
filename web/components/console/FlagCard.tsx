"use client";

// One flag on a patient's chart: what it is, who has it, the three moves (acknowledge, called,
// resolve), notes, and the engine's work behind it.

import { useState } from "react";
import { api } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";
import { fmtShortDate, fmtTime } from "@/lib/format";
import type { CheckinView, FlagView } from "@/lib/client/types";
import type { Night } from "@/lib/types";
import { flagKindWord, FlagStatus, flagTone } from "./ui";
import { Why } from "./Why";

const CLIN = [
  { id: "jlee", name: "Jordan Lee" },
  { id: "srivera", name: "Sam Rivera" },
  { id: "apatel", name: "Asha Patel" },
];

export function FlagCard({
  flag,
  night,
  checkin,
  threshold,
  highlight,
  onChange,
  routing,
}: {
  flag: FlagView;
  night: Night | null;
  checkin: CheckinView | null;
  threshold?: number;
  highlight?: boolean;
  onChange: () => void;
  routing?: Record<string, unknown> | null;
}) {
  const [why, setWhy] = useState(flag.kind !== "watch" || Boolean(highlight));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    const ok = await api(`/api/flags/${flag.id}`, { body }).then(
      () => true,
      (e: Error) => (
        toast(`Not saved: ${e.message}`, { tone: "alert" }),
        false
      ),
    );
    setBusy(false);
    onChange();
    return ok;
  };
  const open = flag.status !== "resolved";
  return (
    <section
      className={`rounded-[18px] bg-white ring-1 ${highlight ? "ring-2 ring-[#8c2c64]" : "ring-[#5d2d4c]/[0.06]"}`}
      data-testid={`flag-card-${flag.id}`}
      data-kind={flag.kind}
      data-status={flag.status}
    >
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 pt-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: open ? flagTone(flag) : "#afa5bd" }}
            />
            <span
              className="whitespace-nowrap text-[0.8rem] font-semibold uppercase tracking-[0.06em]"
              style={{ color: flagTone(flag) }}
            >
              {flagKindWord(flag)}
            </span>
            <FlagStatus s={flag.status} />
            {flag.overdue ? (
              <span
                className="rounded-md bg-[#f6dfe2] px-1.5 py-0.5 text-[0.68rem] font-bold uppercase tracking-wide text-[#a53b43]"
                data-testid="overdue"
              >
                No answer yet: reach out
              </span>
            ) : null}
          </div>
          <div
            className="mt-1.5 text-[1.15rem] font-semibold leading-snug"
            data-testid="flag-title"
          >
            {flag.reason}
          </div>
          <div className="tnum mt-0.5 text-[0.8rem] text-muted">
            Opened {fmtShortDate(flag.openedAt)} {fmtTime(flag.openedAt)}
            {flag.updatedAt !== flag.openedAt
              ? ` · updated ${fmtShortDate(flag.updatedAt)} ${fmtTime(flag.updatedAt)}`
              : ""}
            {flag.resolution ? ` · ${flag.resolution}` : ""}
          </div>
        </div>
        {open ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={flag.assignee ?? ""}
              onChange={(e) =>
                act({ action: "assign", to: e.target.value || null })
              }
              className="h-9 cursor-pointer rounded-full bg-white px-3 text-[0.85rem] ring-1 ring-[#5d2d4c]/[0.1]"
              aria-label="Assign"
              data-testid="assign"
            >
              <option value="">Unassigned</option>
              {CLIN.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {flag.status === "new" ? (
              <button
                type="button"
                disabled={busy}
                className="btn btn-primary h-9"
                onClick={() => act({ action: "acknowledge" })}
                data-testid="ack"
              >
                Acknowledge
              </button>
            ) : null}
            {flag.status !== "called" ? (
              <button
                type="button"
                disabled={busy}
                className="btn h-9"
                onClick={() => act({ action: "called" })}
                data-testid="called"
              >
                Reached her
              </button>
            ) : null}
            {flag.status !== "called" ? (
              // tried, didn't reach her: on the record, and it stays in front of the team
              <button
                type="button"
                disabled={busy}
                className="btn h-9"
                onClick={async () => {
                  if (flag.status === "new") await act({ action: "acknowledge" });
                  await act({ action: "note", text: "Called: no answer" });
                }}
                data-testid="no-answer"
              >
                No answer
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              className="btn h-9"
              onClick={() =>
                act({ action: "resolve", note: note.trim() || undefined })
              }
              data-testid="resolve"
            >
              Resolve
            </button>
          </div>
        ) : null}
      </div>
      <div className="px-5 pb-4">
        <button
          type="button"
          onClick={() => setWhy(!why)}
          className="mt-3 cursor-pointer text-[0.85rem] font-semibold text-[#8c2c64]"
          aria-expanded={why}
          data-testid="why-toggle"
        >
          {why ? "Hide why" : "Why?"}
        </button>
        {why ? (
          <div className="mt-2 border-t border-[#5d2d4c]/[0.05] pt-3">
            <Why
              flag={flag}
              night={night}
              checkin={checkin}
              threshold={threshold}
              routing={routing}
            />
          </div>
        ) : null}
        {flag.notes.length ? (
          <ul
            className="mt-3 space-y-1.5 border-t border-[#5d2d4c]/[0.05] pt-3"
            data-testid="notes"
          >
            {flag.notes.map((n) => (
              <li key={n.id} className="text-[0.88rem]">
                <span className="font-semibold">
                  {n.authorName ?? n.author}
                </span>{" "}
                <span className="tnum text-muted">{fmtTime(n.t)}</span>
                <div className="text-ink-2">{n.text}</div>
              </li>
            ))}
          </ul>
        ) : null}
        {/* a closed flag keeps its notes, without inviting more */}
        {open ? (
          <form
            className="mt-3 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!note.trim()) return;
              if (await act({ action: "note", text: note.trim() })) setNote(""); // a failed save keeps what she typed
            }}
          >
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note"
              className="h-9 min-w-0 flex-1 rounded-full bg-[#fcedf6] px-4 text-[0.88rem] outline-none focus:ring-2 focus:ring-[#8c2c64]"
              data-testid="note-input"
            />
            <button
              type="submit"
              className="btn h-9"
              disabled={!note.trim() || busy}
              data-testid="note-add"
            >
              Add
            </button>
            {flag.kind !== "watch" ? (
              // the plan, to her as well: a note stays with the team, this reaches her app
              <button
                type="button"
                className="btn h-9"
                disabled={!note.trim() || busy}
                data-testid="note-send-her"
                onClick={async () => {
                  const text = note.trim();
                  if (!text) return;
                  const sent = await api(`/api/patients/${flag.patient}/messages`, { body: { text } }).then(
                    () => true,
                    (e: Error) => (toast(`Not sent: ${e.message}`, { tone: "alert" }), false),
                  );
                  if (!sent) return;
                  setNote(""); // she has it: a retry must never send it twice
                  await act({ action: "note", text: `Sent to her: ${text}` });
                }}
              >
                Add and send to her
              </button>
            ) : null}
          </form>
        ) : null}
      </div>
    </section>
  );
}
