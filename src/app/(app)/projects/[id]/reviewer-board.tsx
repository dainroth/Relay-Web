"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { plural } from "@/lib/format";
import { Rise, Stagger, Swoosh, spring } from "../../motion";
import { HowItWorks, type Step } from "./how-it-works";

type Status = "pending" | "revisions" | "approved" | "processing";
export type Batch = { id: string; title: string; editor: string; when: string; isNew: boolean; videos: { id: string; status: Status }[]; openId?: string };

const dot: Record<Status, string> = { pending: "bg-[#B9CCF5]", revisions: "bg-[#F59E5B]", approved: "bg-[#8CC21A]", processing: "bg-[#E1E4EA]" };
const words: Record<Status, (n: number) => string> = {
  pending: (n) => `${n} in review`,
  revisions: (n) => `${plural(n, "video needs", "videos need")} changes`,
  approved: (n) => `${n} approved`,
  processing: (n) => `${n} processing`,
};
const thumbs = [
  ["bg-[#CFE0FF]", "#2F6FEB"],
  ["bg-[#E9FBB8]", "#8CC21A"],
  ["bg-[#FFE0CC]", "#F59E5B"],
  ["bg-[#E5DEFF]", "#7C5CE0"],
];
const filters = [
  ["all", "All"],
  ["pending", "In review"],
  ["revisions", "Changes asked"],
  ["approved", "Approved"],
] as const;
type Filter = (typeof filters)[number][0];

const steps: Step[] = [
  { title: "You get a Telegram ping", hint: "When an editor’s batch is ready for you.", tile: "bg-[#229ED9] text-white", icon: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" },
  { title: "Watch and leave notes", hint: "Pause anywhere, type what should change.", tile: "bg-[#E6EEFD] text-brand", icon: "M3 5h18v14H3zM10 9l5 3-5 3z" },
  { title: "Approve or ask for changes", hint: "One tap. The editor gets pinged either way.", tile: "bg-lime text-ink", icon: "M5 12l5 5 9-10" },
];

// A batch sits under the filter of its "loudest" state: anything to review wins, then changes asked, else approved.
const group = (b: Batch): Exclude<Filter, "all"> =>
  b.videos.some((v) => v.status === "pending") ? "pending" : b.videos.some((v) => v.status === "revisions") ? "revisions" : "approved";

export function ReviewerBoard({
  projectId,
  projectName,
  today,
  approvedThisWeek,
  batches,
}: {
  projectId: string;
  projectName: string;
  today: string;
  approvedThisWeek: number;
  batches: Batch[];
}) {
  const q = useSearchParams().get("as") === "reviewer" ? "?as=reviewer" : ""; // keeps an admin's preview on every link
  const [filter, setFilter] = useState<Filter>("all");
  const all = batches.flatMap((b) => b.videos);
  const count = (s: Status) => all.filter((v) => v.status === s).length;
  const toReview = count("pending");
  const fresh = batches.filter((b) => b.isNew).length;
  const first = batches.find((b) => b.videos.some((v) => v.status === "pending"))?.openId;
  const shown = batches.filter((b) => filter === "all" || group(b) === filter);

  const stats = [
    { label: "To review", value: toReview, tag: "In review", card: "bg-white", pill: "bg-[#E6EEFD] text-brand-ink", rotate: -4, y: 0 },
    { label: "With editors", value: count("revisions"), tag: "Changes asked", card: "bg-white", pill: "bg-[#FFE8D6] text-[#9A3F00]", rotate: 3, y: 18 },
    { label: "Approved this week", value: approvedThisWeek, tag: "Approved", card: "bg-lime", pill: "bg-ink text-lime", rotate: -2, y: 0 },
  ];

  const howItWorks = <HowItWorks steps={steps} storageKey="relay:reviewer-howto-dismissed" />;

  return (
    <>
      {toReview > 0 && howItWorks}

      {toReview === 0 ? (
        <section className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-[28px] bg-brand px-6 py-5 text-white">
          <div className="flex flex-[1_1_320px] flex-col gap-1">
            <h1 className="text-2xl font-extrabold tracking-[-0.02em]">Nothing to review right now</h1>
            <p className="text-sm text-[#EAF1FF]">New batches show up here, and you get a Telegram ping.</p>
          </div>
          <p className="flex flex-wrap gap-2 text-[13px] font-bold">
            <span className="rounded-full bg-white/20 px-3.5 py-2">{count("revisions")} with editors</span>
            <span className="rounded-full bg-lime px-3.5 py-2 text-ink">{approvedThisWeek} approved this week</span>
          </p>
        </section>
      ) : (
        <section className="relative flex flex-wrap items-center gap-8 overflow-hidden rounded-[36px] bg-brand p-8 text-white sm:p-12">
          <Swoosh className="absolute -right-16 -bottom-20" />
          <div className="relative flex flex-[1_1_420px] flex-col gap-5">
            <span className="self-start rounded-full bg-white/20 px-3.5 py-2 text-[13px] font-semibold">
              {projectName} · {today}
            </span>
            <h1 className="text-5xl leading-[1.02] font-extrabold tracking-[-0.035em] sm:text-[56px]">
              {plural(toReview, "video is", "videos are")} waiting on you
            </h1>
            <p className="max-w-[440px] text-[17px] leading-normal text-[#EAF1FF]">
              {fresh > 0 && `${plural(fresh, "new batch", "new batches")} landed in the last day. `}Watch them back-to-back and leave notes right on the timeline.
            </p>
            {first && (
              <Link
                href={`/projects/${projectId}/videos/${first}${q}`}
                className="flex min-h-13 items-center gap-3.5 self-start rounded-full bg-white py-1.5 pr-1.5 pl-5.5 text-[15px] font-semibold text-ink"
              >
                Start reviewing
                <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-brand">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </span>
              </Link>
            )}
          </div>
          <Stagger delay={0.15} className="relative flex flex-[1_1_520px] flex-wrap justify-center gap-4.5 pt-3">
            {stats.map((s) => (
              <Rise key={s.label}>
                <motion.div
                  initial={{ rotate: 0 }}
                  animate={{ rotate: s.rotate, y: s.y }}
                  whileHover={{ rotate: 0, y: s.y - 6 }}
                  transition={spring}
                  className={`relative flex w-[180px] flex-col gap-3.5 rounded-[26px] p-5.5 text-ink shadow-[0_18px_40px_rgba(10,30,80,0.18)] ${s.card}`}
                >
                  {/* paper clip, as in the design */}
                  <svg width="14" height="30" viewBox="0 0 14 30" fill="none" stroke="#A9B4C8" strokeWidth="2" strokeLinecap="round" aria-hidden className="absolute -top-2.5 right-6">
                    <path d="M4 10V5a3 3 0 0 1 6 0v18a5 5 0 0 1-10 0V9" />
                  </svg>
                  <span className="text-[15px] font-semibold">{s.label}</span>
                  <span className="text-[52px] leading-none font-extrabold tracking-[-0.04em]">{s.value}</span>
                  <Badge className={`h-auto px-2.5 py-1.5 font-semibold ${s.pill}`}>{s.tag}</Badge>
                </motion.div>
              </Rise>
            ))}
          </Stagger>
        </section>
      )}

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-[40px] font-extrabold tracking-[-0.03em]">Batches</h2>
          <div role="group" aria-label="Filter batches" className="flex flex-wrap gap-2">
            {filters.map(([f, label]) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`min-h-11 rounded-full px-4.5 text-sm font-semibold transition-colors ${filter === f ? "bg-ink text-white" : "bg-white hover:bg-[#E6EEFD]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 && (
          <p className="rounded-[28px] bg-white p-6 text-muted">{batches.length ? "No batches match this filter." : "No batches have been sent for review yet."}</p>
        )}

        <motion.div layout className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,380px),1fr))] gap-5">
          <AnimatePresence mode="popLayout">
            {shown.map((b) => {
              const [bg, swoosh] = thumbs[batches.indexOf(b) % thumbs.length];
              const summary = (["approved", "revisions", "pending", "processing"] as const)
                .map((s) => [s, b.videos.filter((v) => v.status === s).length] as const)
                .filter(([, n]) => n)
                .map(([s, n]) => words[s](n))
                .join(" · ");
              return (
                <motion.article
                  key={b.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={spring}
                  className="flex flex-col gap-4 rounded-[28px] bg-white p-3.5"
                >
                  <div className={`relative h-[200px] overflow-hidden rounded-[20px] ${bg}`}>
                    <svg width="100%" height="100%" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden className="absolute inset-0">
                      <path d="M-20 160 C 80 60, 160 220, 250 110 S 360 40, 400 80" stroke={swoosh} strokeWidth="34" strokeLinecap="round" />
                    </svg>
                    <span aria-hidden className="absolute top-1/2 left-1/2 flex size-14 -translate-1/2 items-center justify-center rounded-full bg-white shadow-[0_8px_20px_rgba(10,30,80,0.18)]">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#15171C">
                        <path d="M8 5l11 7-11 7z" />
                      </svg>
                    </span>
                    <div className="absolute top-3 left-3 flex gap-1.5">
                      <Badge className="h-auto bg-white px-2.5 py-1.5 font-semibold text-ink">{plural(b.videos.length, "video")}</Badge>
                      {b.isNew && <Badge className="h-auto bg-ink px-2.5 py-1.5 font-semibold text-lime">New</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5 px-1.5">
                    <h3 className="text-xl font-bold tracking-[-0.02em]">{b.title}</h3>
                    <div className="flex items-center gap-1.5" role="img" aria-label={summary}>
                      {b.videos.map((v) => (
                        <span key={v.id} className={`h-2 w-5.5 rounded-full ${dot[v.status]}`} />
                      ))}
                      <span className="ml-1 text-[13px] text-muted">{summary}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-[20px] bg-field py-2 pr-2 pl-3.5">
                    <span className="flex items-center gap-2 text-[13px] text-muted">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
                      </svg>
                      <span>
                        {b.editor} <span aria-hidden>·</span>
                        <span className="sr-only">sent it</span> {b.when}
                      </span>
                    </span>
                    {b.openId && (
                      <Link
                        href={`/projects/${projectId}/videos/${b.openId}${q}`}
                        className="flex min-h-11 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-ink"
                      >
                        Open <span className="sr-only">{b.title}</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M7 17L17 7M9 7h8v8" />
                        </svg>
                      </Link>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      </section>
      {toReview === 0 && howItWorks /* below, so Batches shows without scrolling */}
    </>
  );
}
