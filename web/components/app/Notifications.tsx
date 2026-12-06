"use client";

// Turn on notifications for this phone (Web Push through the service worker), or, where the browser
// cannot do push, a private ntfy topic. Then send a test.

import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";

function b64ToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "checking" | "unsupported" | "denied" | "off" | "on";

/** iPhone and iPad get Web Push only in an app added to the Home Screen. */
function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;
  return ios && !standalone;
}

export function Notifications({ ntfyTopic, onTopic }: { ntfyTopic: string | null; onTopic: (t: string | null) => void }) {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    (async () => {
      setIos(isIosBrowser());
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);
  const enable = async () => {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const { publicKey } = await api<{ publicKey: string }>("/api/me/push");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) as BufferSource });
      await api("/api/me/push", { body: sub.toJSON() });
      setState("on");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't turn on notifications. Try again.");
    }
  };
  const disable = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await api("/api/me/push", { method: "DELETE", body: { endpoint: sub.endpoint } });
      await sub.unsubscribe();
    }
    setState("off");
  };
  const test = async () => {
    setMsg("Sending…");
    try {
      const r = await api<{ last: { via: string; ok: boolean } | null }>("/api/me/push/test", { body: {} });
      setMsg(r.last?.ok ? `Sent by ${r.last.via === "webpush" ? "push" : "ntfy"}.` : "Nothing to send to yet. Turn something on above.");
    } catch {
      setMsg("Couldn't send. Check your connection and try again.");
    }
  };
  return (
    <div className="divide-y divide-[#5d2d4c]/[0.05] rounded-[22px] bg-white ring-1 ring-[#5d2d4c]/[0.05]" data-testid="notifications" data-state={state}>
      {state !== "on" && state !== "checking" && !ntfyTopic ? (
        // check-ins only work if they reach her: say so plainly when nothing does yet
        <div className="rounded-t-[22px] bg-[#f8ecd6] px-4 py-3 text-[14px] font-medium text-[#7a5418]" data-testid="no-delivery">
          Nothing reaches this phone yet, so you could miss a check-in. Turn on one of the options below.
        </div>
      ) : null}
      <div className="flex items-center gap-4 px-4 py-3.5">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium">Push to this phone</span>
          <span className="block text-[13px] text-muted">
            {state === "on" ? "On. Check-ins and messages arrive here." : state === "denied" ? "Blocked in your browser settings." : state === "unsupported" ? (ios ? "On iPhone, tap Share, then Add to Home Screen, and open it from there." : "This browser can't receive push. Use ntfy below.") : "Off"}
          </span>
        </span>
        {state === "off" ? (
          <button type="button" onClick={enable} className="h-9 cursor-pointer rounded-full bg-ink px-4 text-[14px] font-semibold text-white" data-testid="push-enable">
            Turn on
          </button>
        ) : state === "on" ? (
          <button type="button" onClick={disable} className="h-9 cursor-pointer rounded-full bg-[#5d2d4c]/[0.05] px-4 text-[14px] font-semibold" data-testid="push-disable">
            Turn off
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-4 px-4 py-3.5">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium">Or use the ntfy app</span>
          <span className="block break-all text-[13px] text-muted">{ntfyTopic ? `Subscribe to “${ntfyTopic}” in the ntfy app.` : "For phones without web push."}</span>
        </span>
        <button
          type="button"
          onClick={() => onTopic(ntfyTopic ? null : `herbaseline-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("")}`)}
          className="h-9 cursor-pointer rounded-full bg-[#5d2d4c]/[0.05] px-4 text-[14px] font-semibold"
          data-testid="ntfy-toggle"
        >
          {ntfyTopic ? "Stop" : "Set up"}
        </button>
      </div>
      <div className="flex items-center justify-between px-4 py-3">
        <button type="button" onClick={test} className="cursor-pointer text-[14px] font-semibold text-[#8c2c64]" data-testid="push-test">
          Send a test notification
        </button>
        {msg ? <span className="text-[13px] text-muted" data-testid="push-msg">{msg}</span> : null}
      </div>
    </div>
  );
}
