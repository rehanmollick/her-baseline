import type { ReactNode } from "react";

/** Shell for the reading pages (how it works, sources, limitations, ...). */
export function DocPage({
  eyebrow,
  title,
  lead,
  children,
  wide = false,
}: {
  eyebrow?: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <main className={`mx-auto px-3 pb-14 pt-6 sm:px-6 sm:pt-9 ${wide ? "max-w-[1500px]" : "max-w-[1120px]"}`}>
      {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
      <h1 className="page-title mt-1">{title}</h1>
      {lead ? <p className="mt-3 max-w-[70ch] text-[1.12rem] text-ink-2">{lead}</p> : null}
      <div className="mt-7 flex flex-col gap-5">{children}</div>
    </main>
  );
}

export function Section({ title, children, sub }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="section-title">{title}</h2>
      {sub ? <p className="mt-1 max-w-[80ch] text-[0.92rem] text-muted">{sub}</p> : null}
      <div className="prose-hb mt-3">{children}</div>
    </section>
  );
}
