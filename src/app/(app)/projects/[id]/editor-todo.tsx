"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { setNoteFixed } from "../../actions";
import { RetryButton } from "./retry-button";

export type Note = { id: string; time: string | null; body: string; by: string; fixed: boolean };
export type Cut = { id: string; title: string; version: number; sentBack: string; notes: Note[] };
type Upload = { videoId: string; versionId: string; title: string; progress_pct: number };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const spring = { type: "spring", stiffness: 260, damping: 22 } as const;
const rise = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: spring } };
const stagger = { show: { transition: { staggerChildren: 0.07 } } };

const steps = [
  ["Upload", "Drop new videos in a batch"],
  ["Track + get notes", "See status; Telegram pings you"],
  ["Fix notes", "Watch, reply, mark fixed"],
  ["Upload new version", "Back to the reviewer"],
];

// A number that slides out and the new one slides in when it changes.
function Ticker({ value }: { value: number }) {
  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: "-100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={spring}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function EditorTodo({
  projectId,
  firstName,
  cuts,
  processing,
  failed,
  waiting,
  approved,
}: {
  projectId: string;
  firstName: string;
  cuts: Cut[];
  processing: Upload[];
  failed: Upload[];
  waiting: { id: string; title: string }[];
  approved: number;
}) {
  const watch = (videoId: string) => `/projects/${projectId}/videos/${videoId}`;
  const [fixed, setFixed] = useOptimistic(
    Object.fromEntries(cuts.flatMap((c) => c.notes.map((n) => [n.id, n.fixed]))),
    (s, [id, v]: [string, boolean]) => ({ ...s, [id]: v }),
  );
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  const toggle = (id: string, v: boolean) => {
    setError(undefined);
    startTransition(async () => {
      setFixed([id, v]);
      const res = await setNoteFixed(projectId, id, v);
      if (res.error) setError(res.error);
    });
  };

  const open = cuts.flatMap((c) => c.notes).filter((n) => !fixed[n.id]).length;
  const stats = [
    { label: "Notes to fix", value: open, tag: "Changes asked", card: "bg-white", pill: "bg-[#FFE8D6] text-[#9A3F00]", rotate: -3 },
    { label: "Waiting on review", value: waiting.length, tag: "In review", card: "bg-white", pill: "bg-[#E6EEFD] text-brand-ink", rotate: 2 },
    { label: "Approved", value: approved, tag: "Approved", card: "bg-lime", pill: "bg-ink text-lime", rotate: -1 },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <motion.ol
        aria-label="How it works"
        variants={stagger}
        initial="hidden"
        animate="show"
        className="flex flex-wrap items-stretch gap-2 rounded-[28px] bg-white p-2.5"
      >
        {steps.map(([title, hint], i) => (
          <motion.li key={title} variants={rise} className="flex min-h-14 flex-[1_1_220px] items-center gap-3 rounded-[20px] bg-field px-3.5 py-2">
            <span aria-hidden className="flex size-8 flex-none items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">
              {i + 1}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-bold">{title}</span>
              <span className="text-xs text-muted">{hint}</span>
            </span>
          </motion.li>
        ))}
      </motion.ol>

      <section className="relative flex flex-wrap items-center gap-7 overflow-hidden rounded-[36px] bg-brand px-8 py-10 text-white sm:px-11">
        <svg width="480" height="300" viewBox="0 0 480 300" fill="none" aria-hidden className="absolute -right-16 -bottom-28">
          <motion.path
            d="M20 240 C 130 110, 240 320, 350 150 S 480 60, 520 110"
            stroke="#C5F23A"
            strokeWidth="52"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          />
        </svg>
        <div className="relative flex flex-[1_1_420px] flex-col gap-3.5">
          {firstName && <p className="text-[15px] text-[#EAF1FF]">Hi {firstName}</p>}
          <AnimatePresence mode="wait" initial={false}>
            <motion.h1
              key={open === 0 ? "done" : "todo"}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="text-5xl leading-[1.04] font-extrabold tracking-[-0.035em]"
            >
              {open === 0 ? (cuts.length ? "All notes fixed. Upload your new versions" : "Nothing sent back to you") : `${plural(open, "note")} to fix across ${plural(cuts.length, "cut")}`}
            </motion.h1>
          </AnimatePresence>
          <p className="max-w-[460px] leading-normal text-[#EAF1FF]">
            Tick off each note as you fix it, then upload the new version. Open notes carry over so reviewers can check them.
          </p>
        </div>
        <motion.div variants={stagger} initial="hidden" animate="show" className="relative flex flex-[1_1_460px] flex-wrap justify-center gap-3.5">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              variants={{ hidden: { opacity: 0, y: 40, rotate: 0 }, show: { opacity: 1, y: i === 1 ? 14 : 0, rotate: s.rotate, transition: spring } }}
              whileHover={{ rotate: 0, y: -6, transition: spring }}
              className={`flex w-[170px] flex-col gap-2.5 rounded-3xl p-5 text-ink shadow-[0_18px_40px_rgba(10,30,80,0.18)] ${s.card}`}
            >
              <span className="text-sm font-semibold">{s.label}</span>
              <span className="text-[46px] leading-none font-extrabold tracking-[-0.04em]">
                <Ticker value={s.value} />
              </span>
              <Badge className={`h-auto px-2.5 py-1 font-semibold ${s.pill}`}>{s.tag}</Badge>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <section className="flex min-w-0 flex-[999_1_640px] flex-col gap-4">
          <h2 className="text-[32px] font-extrabold tracking-[-0.03em]">Sent back to you</h2>
          {cuts.length === 0 && <p className="rounded-[28px] bg-white p-6 text-muted">No notes waiting. When a reviewer asks for changes, the video shows up here.</p>}
          <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-4">
            {cuts.map((c) => {
              const done = c.notes.filter((n) => fixed[n.id]).length;
              const all = done === c.notes.length;
              return (
                <motion.article key={c.id} variants={rise} layout className="flex flex-col gap-3 rounded-[28px] bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <h3 className="text-xl font-bold tracking-tight">
                        {c.title} <span className="text-base font-semibold text-muted">· v{c.version}</span>
                      </h3>
                      {c.sentBack && <span className="text-[13px] text-muted">{c.sentBack}</span>}
                    </div>
                    <motion.span key={String(all)} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={spring}>
                      <Badge className={`h-auto px-2.5 py-1.5 font-bold ${all ? "bg-lime text-ink" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
                        {all ? `Ready for v${c.version + 1}` : `${done} of ${c.notes.length} fixed`}
                      </Badge>
                    </motion.span>
                  </div>
                  <ul className="flex flex-col gap-1.5">
                    {c.notes.map((n) => (
                      <motion.li
                        key={n.id}
                        animate={{ backgroundColor: fixed[n.id] ? "#F2FBDF" : "#F4F6FA" }}
                        className="rounded-2xl"
                      >
                        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-2">
                          <motion.span animate={{ scale: fixed[n.id] ? [1, 1.3, 1] : 1 }} transition={{ duration: 0.3 }} className="flex">
                            <Checkbox
                              checked={fixed[n.id]}
                              onCheckedChange={(v) => toggle(n.id, v)}
                              className="size-[22px] rounded-[7px] border-2 border-input bg-white data-checked:border-lime data-checked:bg-lime data-checked:text-ink"
                            />
                          </motion.span>
                          {n.time && (
                            <Badge className="h-auto bg-[#E6EEFD] px-2 py-1 font-bold text-brand-ink tabular-nums">{n.time}</Badge>
                          )}
                          <span className={`min-w-0 flex-1 text-sm transition-colors ${fixed[n.id] ? "text-muted line-through" : ""}`}>{n.body}</span>
                          <span className="text-xs text-muted">{n.by}</span>
                        </label>
                      </motion.li>
                    ))}
                  </ul>
                  <Link
                    href={watch(c.id)}
                    className="flex min-h-11 items-center self-end rounded-full bg-field px-4.5 text-sm font-semibold hover:bg-[#E6EEFD]"
                  >
                    Watch video with notes
                  </Link>
                </motion.article>
              );
            })}
          </motion.div>
        </section>

        <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.15 }} className="flex flex-[1_1_340px] flex-col gap-4">
          <div className="flex flex-col gap-3.5 rounded-[28px] bg-white p-5">
            <h2 className="text-xl font-bold">Your uploads</h2>
            {processing.map((u) => (
              <Progress key={u.versionId} value={u.progress_pct} aria-label={`${u.title} processing`} className="gap-1.5 [&_[data-slot=progress-indicator]]:duration-700">
                <span className="flex w-full justify-between text-sm">
                  <Link href={watch(u.videoId)} className="font-semibold hover:text-brand-ink">
                    {u.title}
                  </Link>
                  <span className="text-muted tabular-nums">{u.progress_pct}%</span>
                </span>
              </Progress>
            ))}
            {failed.map((u) => (
              <div key={u.versionId} className="flex items-center gap-2.5 rounded-[18px] bg-[#FFF4EC] p-3">
                <span className="flex-1 text-[13px] leading-snug">
                  <strong>{u.title}</strong> failed to process.
                </span>
                <RetryButton projectId={projectId} versionId={u.versionId} />
              </div>
            ))}
            {waiting.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <span className="text-[13px] font-semibold text-muted">Waiting on review</span>
                {waiting.map((w) => (
                  <Link key={w.id} href={watch(w.id)} className="flex justify-between gap-2 text-sm hover:text-brand-ink">
                    {w.title}
                    <Badge className="h-auto bg-[#E6EEFD] px-2 py-1 font-semibold text-brand-ink">In review</Badge>
                  </Link>
                ))}
              </div>
            )}
            {processing.length + failed.length + waiting.length === 0 && <p className="text-sm text-muted">Nothing uploading or waiting on review.</p>}
          </div>
          <div className="flex flex-col gap-2.5 rounded-[28px] bg-ink p-5 text-white">
            <span className="text-[13px] font-bold text-lime">What you can do as an Editor</span>
            <span className="text-sm leading-relaxed text-[#E7EAF0]">
              Create batches, upload videos and new versions, reply to notes and mark them fixed. Approving is up to reviewers.
            </span>
          </div>
        </motion.aside>
      </div>
    </MotionConfig>
  );
}
