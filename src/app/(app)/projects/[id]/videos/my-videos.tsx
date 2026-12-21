"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteVideo } from "../../../actions";
import { RetryButton } from "../retry-button";
import { Thumb } from "../thumb";

export type VideoItem = {
  id: string;
  title: string;
  version: number;
  versionId: string;
  meta: string;
  kind: "changes" | "failed" | "stalled" | "processing" | "review" | "approved";
  detail: string;
  pct?: number;
  open?: number;
};
export type Event = { tone: "notes" | "approved" | "failed"; title: string; detail: string; videoId: string };

const orange = "bg-[#FFE8D6] text-[#9A3F00]";
const look: Record<VideoItem["kind"], [string, string]> = {
  changes: ["Changes asked", orange],
  failed: ["Failed to process", orange],
  stalled: ["Upload didn’t finish", orange],
  processing: ["Processing", "bg-[#F1F1F4] text-[#4A4F5C]"],
  review: ["In review", "bg-[#E6EEFD] text-brand-ink"],
  approved: ["Approved", "bg-[#E4F9B5] text-[#3A5A00]"],
};
const tabs = [
  ["all", "All", () => true],
  ["you", "Needs you", (v: VideoItem) => v.kind === "changes" || v.kind === "failed" || v.kind === "stalled"],
  ["review", "In review", (v: VideoItem) => v.kind === "review" || v.kind === "processing"],
  ["approved", "Approved", (v: VideoItem) => v.kind === "approved"],
] as const;
const legend = [
  ["Uploading", "bg-[#F1F1F4] text-[#4A4F5C]"],
  ["Processing", "bg-[#F1F1F4] text-[#4A4F5C]"],
  ["In review", "bg-[#E6EEFD] text-brand-ink"],
  ["Changes asked: your turn", orange],
];
const pill = "rounded-full px-3 py-1 text-sm font-bold";

export function MyVideos({ projectId, preview, videos, events }: { projectId: string; preview: boolean; videos: VideoItem[]; events: Event[] }) {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("all");
  const [confirm, setConfirm] = useState<string>();
  const [error, setError] = useState<string>();
  const [deleting, startDelete] = useTransition();
  const q = preview ? "?as=editor" : "";
  const href = (id: string) => `/projects/${projectId}/videos/${id}${q}`;
  const shown = videos.filter(tabs.find((t) => t[0] === tab)![2]);

  const remove = (v: VideoItem) =>
    startDelete(async () => {
      setError(undefined);
      const res = await deleteVideo(projectId, v.id);
      if (res.error) setError(res.error);
      else setConfirm(undefined);
    });

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-5xl leading-none font-extrabold tracking-[-0.035em] sm:text-[56px]">My videos</h1>
          <p className="text-[17px] text-[#3D4555]">Every video you’ve sent, and where it is in review.</p>
        </div>
        <div role="tablist" aria-label="Filter videos" className="flex flex-wrap gap-1 rounded-full bg-white p-1.5">
          {tabs.map(([key, label, test]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`min-h-11 rounded-full px-4 text-[15px] font-bold ${tab === key ? "bg-ink text-white" : "hover:bg-field"}`}
            >
              {label} · {videos.filter(test).length}
            </button>
          ))}
        </div>
      </div>

      <section aria-label="What each status means" className="flex flex-wrap items-center gap-2.5 rounded-[28px] bg-white px-6 py-4">
        <h2 className="mr-2 text-[15px] font-extrabold">What each status means</h2>
        {legend.map(([label, tone], i) => (
          <span key={label} className="flex items-center gap-2.5">
            <span className={`${pill} ${tone}`}>{label}</span>
            {i < legend.length - 1 && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7A8599" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 6l6 6-6 6" />
              </svg>
            )}
          </span>
        ))}
        <span className="text-[15px] text-muted">or</span>
        <span className={`${pill} ${look.approved[1]}`}>Approved</span>
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <ul className="flex min-w-0 flex-[999_1_640px] flex-col rounded-[30px] bg-white p-4 sm:p-5">
          {shown.length === 0 && (
            <li className="p-4 text-muted">
              {videos.length === 0 ? (
                <>
                  Nothing sent yet.{" "}
                  <Link href={`/projects/${projectId}/upload${q}`} className="font-semibold text-brand hover:text-brand-ink">
                    Upload your first videos
                  </Link>
                </>
              ) : (
                "No videos in this list."
              )}
            </li>
          )}
          <AnimatePresence initial={false}>
            {shown.map((v) => {
              const [label, tone] = look[v.kind];
              return (
                <motion.li key={v.id} layout exit={{ opacity: 0, height: 0 }} className="border-b border-[#ECEEF3] last:border-0">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-3.5">
                    <Link href={href(v.id)} className="flex min-w-0 flex-[1_1_300px] items-center gap-4 rounded-2xl">
                      <Thumb id={v.id} className="h-[60px] w-[100px] rounded-[18px]" />
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-lg font-bold">{v.title}</span>
                          <span className="flex-none rounded-full bg-field px-2 py-0.5 text-xs font-bold">v{v.version}</span>
                        </span>
                        <span className="truncate text-[15px] text-muted">{v.meta}</span>
                      </span>
                    </Link>
                    <div className="flex min-w-0 flex-[1_1_240px] flex-col items-start gap-1.5">
                      <span className={`${pill} ${tone}`}>{label}</span>
                      <span className="text-[15px] text-muted">{v.detail}</span>
                      {v.kind === "processing" && (
                        <div role="progressbar" aria-label={`${v.title} review copy`} aria-valuenow={v.pct} className="h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-[#ECEEF3]">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${v.pct ?? 0}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="ml-auto flex items-center gap-3">
                      {v.kind === "changes" ? (
                        <Link href={href(v.id)} className="flex min-h-12 items-center rounded-full bg-brand px-5 text-[15px] font-bold text-white hover:bg-brand-ink">
                          Fix {v.open === 1 ? "1 note" : `${v.open} notes`}
                        </Link>
                      ) : v.kind === "failed" ? (
                        <RetryButton projectId={projectId} versionId={v.versionId} />
                      ) : v.kind === "approved" ? (
                        <Link href={href(v.id)} className="flex min-h-12 items-center rounded-full bg-field px-5 text-[15px] font-bold hover:bg-[#E6EEFD]">
                          View
                        </Link>
                      ) : (
                        <span className="text-[15px] text-muted">Nothing to do yet</span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`More for ${v.title}`}
                          className="flex size-12 items-center justify-center rounded-full bg-field outline-none hover:bg-[#E6EEFD] focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                            <circle cx="5" cy="12" r="2" />
                            <circle cx="12" cy="12" r="2" />
                            <circle cx="19" cy="12" r="2" />
                          </svg>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={8} className="w-48 rounded-[18px] p-1.5">
                          <DropdownMenuItem render={<Link href={href(v.id)} />} className="min-h-10 rounded-xl px-3">
                            Open video
                          </DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onClick={() => setConfirm(v.id)} className="min-h-10 rounded-xl px-3 font-semibold">
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <AnimatePresence>
                    {confirm === v.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div role="alertdialog" aria-label={`Delete ${v.title}?`} className="mb-3.5 flex flex-wrap items-center gap-3 rounded-[22px] bg-[#FFEDEB] px-5 py-3.5">
                          <p className="flex-[1_1_280px] text-[17px]">
                            <strong>Delete {v.title}?</strong> Reviewers won’t see it anymore.
                          </p>
                          <button type="button" onClick={() => setConfirm(undefined)} className="min-h-12 rounded-full bg-white px-5 text-[15px] font-bold">
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => remove(v)}
                            className="min-h-12 rounded-full bg-[#B42318] px-5 text-[15px] font-bold text-white disabled:cursor-wait disabled:opacity-70"
                          >
                            {deleting ? "Deleting…" : "Delete"}
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>

        <aside className="flex flex-[1_1_340px] flex-col gap-5">
          <section className="flex flex-col gap-3.5 rounded-[30px] bg-white p-6">
            <h2 className="text-[28px] font-extrabold tracking-tight">How you’ll know</h2>
            <p className="text-[17px] leading-normal text-[#3D4555]">The Telegram bot pings you when something changes. Tap the ping to open the right page.</p>
            {events.length === 0 && <p className="text-sm text-muted">Nothing new yet.</p>}
            {events.map((e) => (
              <div key={`${e.videoId}-${e.tone}`} className={`flex items-center gap-3.5 rounded-[22px] p-4 ${e.tone === "failed" ? "bg-[#FFF4EC]" : "bg-field"}`}>
                <span
                  aria-hidden
                  className={`flex size-10 flex-none items-center justify-center rounded-full ${e.tone === "notes" ? "bg-brand text-white" : e.tone === "approved" ? "bg-lime text-ink" : "bg-[#F4A261] text-ink"}`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d={e.tone === "notes" ? "M21 3L3 10.5l7 2.5 2.5 7L21 3z" : e.tone === "approved" ? "M5 12l5 5 9-10" : "M12 7v6M12 17h.01"} />
                  </svg>
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[15px] font-bold">{e.title}</span>
                  {e.tone === "notes" ? (
                    <Link href={href(e.videoId)} className="text-[15px] font-bold text-brand hover:text-brand-ink">
                      {e.detail}
                    </Link>
                  ) : (
                    <span className="text-[15px] text-muted">{e.detail}</span>
                  )}
                </span>
              </div>
            ))}
          </section>
          <section className="flex flex-col gap-2.5 rounded-[30px] bg-ink p-6 text-white">
            <h2 className="text-[15px] font-bold text-lime">Your turn = orange</h2>
            <p className="text-[17px] leading-relaxed text-[#E7EAF0]">
              Anything marked “Changes asked” is waiting on you. Open it, fix the notes, then upload the new version.
            </p>
          </section>
        </aside>
      </div>
    </MotionConfig>
  );
}
