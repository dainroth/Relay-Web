"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { plural } from "@/lib/format";
import { setNoteFixed } from "../../actions";
import { RetryButton } from "./retry-button";
import { Thumb } from "./thumb";

export type Note = { id: string; time: string | null; body: string; by: string; fixed: boolean };
export type Cut = { id: string; title: string; version: number; sentBack: string; notes: Note[] };
type Upload = { videoId: string; versionId: string; title: string; progress_pct: number };

const spring = { type: "spring", stiffness: 260, damping: 22 } as const;
const rise = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: spring } };
const stagger = { show: { transition: { staggerChildren: 0.07 } } };
const HOWTO_KEY = "relay:editor-howto-dismissed";

const steps = [
  { title: "You upload videos", hint: "A few cuts at once. We call that a batch.", tile: "bg-brand text-white", icon: "M12 15V4M7 9l5-5 5 5M5 20h14" },
  { title: "Reviewers leave notes", hint: "Telegram pings you when notes come in.", tile: "bg-[#E6EEFD] text-brand", icon: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" },
  { title: "You fix and upload again", hint: "Tick each note, upload v2. Until it’s Approved.", tile: "bg-lime text-ink", icon: "M5 12l5 5 9-10" },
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

// "How it works" strip; hidden for good once dismissed on this device.
const onStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

function HowItWorks() {
  // Hidden on the server and until the browser says it wasn't dismissed.
  const stored = useSyncExternalStore(onStorage, () => localStorage.getItem(HOWTO_KEY), () => "1");
  const [dismissed, setDismissed] = useState(false);
  if (stored === "1" || dismissed) return null;

  return (
    <section aria-label="How it works" className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[28px] bg-white px-6 py-5">
      <h2 className="text-[15px] font-extrabold">How it works</h2>
      <ol className="flex flex-[1_1_640px] flex-wrap items-center gap-x-4 gap-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-[1_1_220px] items-center gap-3">
            <span className={`relative flex size-12 flex-none items-center justify-center rounded-2xl ${s.tile}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={s.icon} />
              </svg>
              <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-ink text-[11px] font-extrabold text-white">{i + 1}</span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-bold">{s.title}</span>
              <span className="text-[13px] text-muted">{s.hint}</span>
            </span>
            {i < steps.length - 1 && (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9DBBF7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="ml-auto hidden flex-none lg:block">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(HOWTO_KEY, "1");
          setDismissed(true);
        }}
        className="min-h-11 rounded-full bg-field px-5 text-sm font-bold hover:bg-[#E6EEFD]"
      >
        Got it
      </button>
    </section>
  );
}

export function EditorTodo({
  projectId,
  firstName,
  cuts,
  processing,
  failed,
  waiting,
  approvedThisWeek,
}: {
  projectId: string;
  firstName: string;
  cuts: Cut[];
  processing: Upload[];
  failed: Upload[];
  waiting: { id: string; title: string }[];
  approvedThisWeek: number;
}) {
  const as = useSearchParams().get("as"); // an admin previewing this screen keeps ?as=editor
  const q = as ? `?as=${as}` : "";
  const watch = (videoId: string) => `/projects/${projectId}/videos/${videoId}${q}`;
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
    { label: "Notes to fix", value: open, tag: "Changes asked", card: "bg-white", pill: "bg-[#FFE8D6] text-[#9A3F00]", rotate: -3, place: "" },
    { label: "Waiting on review", value: waiting.length, tag: "In review", card: "bg-white", pill: "bg-[#E6EEFD] text-brand-ink", rotate: 2, place: "sm:mt-5" },
    { label: "Approved this week", value: approvedThisWeek, tag: "Approved", card: "bg-lime", pill: "bg-ink text-lime", rotate: -1, place: "sm:col-start-1 sm:ml-[45%]" },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <HowItWorks />

      <section className="relative flex flex-wrap items-center gap-8 overflow-hidden rounded-[36px] bg-brand px-8 py-12 text-white sm:px-14">
        <svg width="520" height="320" viewBox="0 0 480 300" fill="none" aria-hidden className="absolute -right-24 -bottom-24">
          <motion.path
            d="M20 300 C 130 230, 240 330, 350 170 S 480 40, 520 60"
            stroke="#C5F23A"
            strokeWidth="56"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          />
        </svg>
        <div className="relative flex flex-[1_1_440px] flex-col gap-4">
          {firstName && <p className="text-[15px] text-[#EAF1FF]">Hi {firstName}</p>}
          <AnimatePresence mode="wait" initial={false}>
            <motion.h1
              key={open === 0 ? "done" : "todo"}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="text-5xl leading-[1.04] font-extrabold tracking-[-0.035em] sm:text-[58px]"
            >
              {open === 0 ? (cuts.length ? "All notes fixed. Upload your new versions" : "Nothing sent back to you") : `${plural(open, "note")} to fix across ${plural(cuts.length, "cut")}`}
            </motion.h1>
          </AnimatePresence>
          <p className="max-w-[460px] text-[17px] leading-normal text-[#EAF1FF]">
            Tick off each note as you fix it, then upload the new version. Open notes carry over so reviewers can check them.
          </p>
        </div>
        <motion.div variants={stagger} initial="hidden" animate="show" className="relative grid flex-[1_1_440px] grid-cols-1 gap-4 sm:grid-cols-2">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              variants={{ hidden: { opacity: 0, y: 40, rotate: 0 }, show: { opacity: 1, y: 0, rotate: s.rotate, transition: spring } }}
              whileHover={{ rotate: 0, y: -6, transition: spring }}
              className={`flex w-full max-w-[210px] flex-col gap-3 rounded-3xl p-5 text-ink shadow-[0_18px_40px_rgba(10,30,80,0.18)] ${s.card} ${s.place} ${i === 2 ? "sm:col-span-2" : ""}`}
            >
              <span className="text-[15px] font-semibold">{s.label}</span>
              <span className="text-5xl leading-none font-extrabold tracking-[-0.04em]">
                <Ticker value={s.value} />
              </span>
              <Badge className={`h-auto self-start px-2.5 py-1 font-semibold ${s.pill}`}>{s.tag}</Badge>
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
                <motion.article key={c.id} variants={rise} layout className="flex gap-5 rounded-[30px] bg-white p-4 sm:p-5">
                  <Thumb id={c.id} version={c.version} wave className="hidden aspect-video w-[210px] self-start rounded-[22px] md:flex lg:w-[260px]" />
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <h3 className="text-xl font-bold tracking-tight">{c.title}</h3>
                        {c.sentBack && <span className="text-sm text-muted">{c.sentBack}</span>}
                      </div>
                      <motion.span key={String(all)} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={spring}>
                        <Badge className={`h-auto px-2.5 py-1.5 font-bold ${all ? "bg-lime text-ink" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
                          {all ? `Ready for v${c.version + 1}` : `${done} of ${c.notes.length} fixed`}
                        </Badge>
                      </motion.span>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {c.notes.map((n) => (
                        <motion.li key={n.id} animate={{ backgroundColor: fixed[n.id] ? "#F2FBDF" : "#F4F6FA" }} className="rounded-2xl">
                          <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                            <motion.span animate={{ scale: fixed[n.id] ? [1, 1.3, 1] : 1 }} transition={{ duration: 0.3 }} className="flex">
                              <Checkbox
                                checked={fixed[n.id]}
                                onCheckedChange={(v) => toggle(n.id, v)}
                                className="size-[22px] rounded-[7px] border-2 border-input bg-white data-checked:border-lime data-checked:bg-lime data-checked:text-ink"
                              />
                            </motion.span>
                            {n.time && <Badge className="h-auto bg-[#E6EEFD] px-2 py-1 font-bold text-brand-ink tabular-nums">{n.time}</Badge>}
                            <span className={`min-w-0 flex-1 text-[15px] transition-colors ${fixed[n.id] ? "text-muted line-through" : ""}`}>{n.body}</span>
                            <span className="text-xs text-muted">{n.by}</span>
                          </label>
                        </motion.li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap justify-end gap-2.5">
                      <Link href={watch(c.id)} className="flex min-h-12 items-center rounded-full bg-field px-5 text-[15px] font-semibold hover:bg-[#E6EEFD]">
                        Watch video with notes
                      </Link>
                      <Link
                        href={`/projects/${projectId}/videos/${c.id}/upload${q}`}
                        className="flex min-h-12 items-center gap-2 rounded-full bg-brand px-5 text-[15px] font-bold text-white hover:bg-brand-ink"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M12 15V4M7 9l5-5 5 5M5 20h14" />
                        </svg>
                        Upload v{c.version + 1}
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
        </section>

        <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.15 }} className="flex flex-[1_1_340px] flex-col gap-4 lg:mt-[68px]">
          <div className="flex flex-col gap-3.5 rounded-[28px] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold tracking-tight">My videos</h2>
              <Link href={`/projects/${projectId}/videos${q}`} className="flex min-h-10 items-center rounded-full bg-field px-4 text-sm font-bold text-brand hover:bg-[#E6EEFD]">
                See all
              </Link>
            </div>
            {processing.map((u) => (
              <div key={u.versionId} className="flex flex-col gap-1.5">
                <Progress value={u.progress_pct} aria-label={`${u.title} processing`} className="gap-1.5 [&_[data-slot=progress-indicator]]:duration-700">
                  <span className="flex w-full justify-between text-[15px]">
                    <Link href={watch(u.videoId)} className="font-semibold hover:text-brand-ink">
                      {u.title}
                    </Link>
                    <span className="text-muted tabular-nums">{u.progress_pct}%</span>
                  </span>
                </Progress>
                <span className="text-[13px] text-muted">Processing. Reviewers can watch it once it’s ready.</span>
              </div>
            ))}
            {failed.map((u) => (
              <div key={u.versionId} className="flex items-center gap-3 rounded-[20px] bg-[#FFF4EC] p-3.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9A3F00" strokeWidth="2.2" strokeLinecap="round" aria-hidden className="flex-none">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16h.01" />
                </svg>
                <span className="flex-1 text-sm leading-snug">
                  <strong>{u.title}</strong> failed to process.
                </span>
                <RetryButton projectId={projectId} versionId={u.versionId} />
              </div>
            ))}
            {waiting.length > 0 && (
              <div className={`flex flex-col gap-2.5 ${processing.length + failed.length ? "border-t border-border pt-3.5" : ""}`}>
                <span className="text-sm font-semibold text-muted">Waiting on review</span>
                {waiting.map((w) => (
                  <Link key={w.id} href={watch(w.id)} className="flex items-center justify-between gap-2 text-[15px] hover:text-brand-ink">
                    {w.title}
                    <Badge className="h-auto bg-[#E6EEFD] px-2.5 py-1 font-semibold text-brand-ink">In review</Badge>
                  </Link>
                ))}
              </div>
            )}
            {processing.length + failed.length + waiting.length === 0 && <p className="text-sm text-muted">Nothing processing or waiting on review.</p>}
          </div>
          <div className="flex flex-col gap-2.5 rounded-[28px] bg-ink p-5 text-white">
            <span className="text-sm font-bold text-lime">What you can do as an Editor</span>
            <span className="text-[15px] leading-relaxed text-[#E7EAF0]">
              Create batches, upload videos and new versions, reply to notes and mark them fixed. Approving is up to reviewers.
            </span>
          </div>
        </motion.aside>
      </div>
    </MotionConfig>
  );
}
