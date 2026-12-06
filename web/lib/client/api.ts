"use client";

// Fetch JSON from our API, refetching whenever the live stream reports a change. Keeps showing the
// previous data while a refetch is in flight, so screens never flash back to a loading state.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRevision } from "./live";

export class ApiError extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

export async function api<T = unknown>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(url, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, (data as { error?: string }).error ?? `request failed (${r.status})`);
  return data as T;
}

export function useApi<T>(url: string | null, opts: { live?: boolean } = {}) {
  const rev = useRevision();
  const live = opts.live !== false;
  const [state, setState] = useState<{ data: T | null; error: ApiError | null; url: string | null }>({ data: null, error: null, url: null });
  const seq = useRef(0);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    if (!url) return;
    const my = ++seq.current;
    api<T>(url)
      .then((data) => my === seq.current && setState({ data, error: null, url }))
      .catch((error: ApiError) => my === seq.current && setState((s) => ({ data: s.url === url ? s.data : null, error, url })));
  }, [url, live ? rev : 0, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: !fresh || (!state.data && !state.error), reload };
}
