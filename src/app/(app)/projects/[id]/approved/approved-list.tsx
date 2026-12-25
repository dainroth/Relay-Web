"use client";

import Link from "next/link";
import { useState } from "react";
import { Thumb } from "../thumb";

export type Row = { id: string; title: string; batch: string; version: number; by: string; when: string; thisWeek: boolean };

export function ApprovedList({ projectId, projectName, q, rows }: { projectId: string; projectName: string; q: string; rows: Row[] }) {
  const [week, setWeek] = useState(false);
  const [copied, setCopied] = useState<string>();
  const shown = rows.filter((r) => !week || r.thisWeek);
  const href = (r: Row) => `/projects/${projectId}/videos/${r.id}`;

  const copy = async (r: Row) => {
    // The link opens the video in Relay, so only project members can watch it.
    await navigator.clipboard.writeText(location.origin + href(r));
    setCopied(r.id);
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-5xl font-extrabold tracking-[-0.035em] sm:text-6xl">Approved</h1>
          <p className="text-lg text-[#3D4555]">Everything signed off in {projectName}. These are ready to post.</p>
        </div>
        <div role="group" aria-label="Filter approved videos" className="flex gap-1 rounded-full bg-white p-1.5">
          {(
            [
              [false, `All ${rows.length}`],
              [true, "This week"],
            ] as const
          ).map(([w, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={week === w}
              onClick={() => setWeek(w)}
              className={`min-h-11 rounded-full px-5 text-[15px] font-bold ${week === w ? "bg-ink text-white" : "hover:bg-field"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section aria-label="Approved videos" className="rounded-[32px] bg-white px-4 py-2 sm:px-7">
        {shown.length === 0 && (
          <p className="py-6 text-muted">{rows.length ? "Nothing approved this week yet." : "Nothing approved yet. Videos land here once a reviewer approves them."}</p>
        )}
        <ul>
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-[#ECEEF3] py-4 last:border-0">
              <Thumb id={r.id} className="h-18 w-28 rounded-2xl" />
              <span className="flex min-w-[180px] flex-1 flex-col gap-1">
                <span className="text-lg font-extrabold">{r.title}</span>
                <span className="text-[15px] text-muted">
                  {r.batch} · v{r.version}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="rounded-full bg-ink px-3 py-1.5 text-sm font-bold text-lime">Approved</span>
                <span className="w-44 text-[15px] leading-snug text-muted">
                  by <strong className="text-ink">{r.by}</strong> · {r.when}
                </span>
              </span>
              <span className="flex gap-2">
                <Link href={href(r) + q} className="flex min-h-12 items-center rounded-full bg-field px-5 font-bold hover:bg-[#E6EEFD]">
                  Watch <span className="sr-only">{r.title}</span>
                </Link>
                <button type="button" onClick={() => copy(r)} className="min-h-12 min-w-30 rounded-full bg-ink px-5 font-bold text-white">
                  <span aria-live="polite">{copied === r.id ? "Copied" : "Copy link"}</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-center text-[15px] text-muted">Approved videos stay here. If something needs another change after approval, ask the editor to upload a new version.</p>
    </>
  );
}
