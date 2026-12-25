"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { clock, initials, plural } from "@/lib/format";
import { addNote, decide, setNoteFixed } from "../../../../actions";
import { spring } from "../../../../motion";
import { Thumb } from "../../thumb";
import type { Playback } from "./page";

type NoteStatus = "open" | "fixed" | "resolved";
type VideoStatus = "pending" | "revisions" | "approved";
type Note = { id: string; ms: number | null; body: string; by: string; ago: string; status: NoteStatus; changedBy: string | null; replies: { id: string; body: string; by: string }[] };

const marker: Record<NoteStatus, string> = { open: "border-ink bg-lime", fixed: "border-brand bg-white", resolved: "border-white bg-[#C9CED8]" };
const chip: Record<VideoStatus, [string, string]> = {
  pending: ["In review", "bg-[#E6EEFD] text-brand-ink"],
  revisions: ["Changes asked", "bg-[#FFE8D6] text-[#9A3F00]"],
  approved: ["Approved", "bg-ink text-lime"],
};

export function Review({
  projectId,
  videoId,
  versionId,
  version,
  status,
  playback,
  notes,
  editor,
  doneHref,
  queue,
}: {
  projectId: string;
  videoId: string;
  versionId: string;
  version: number;
  status: VideoStatus;
  playback: Playback;
  notes: Note[];
  editor: string;
  doneHref: string;
  queue: { id: string; title: string; status: VideoStatus; href: string }[];
}) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const ask = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  const [sub, setSub] = useState(playback.subtitles[0]?.lang ?? "off");
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(0);
  const [active, setActive] = useState<string>();
  const [tab, setTab] = useState<"todo" | "all">("todo");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [posting, startPost] = useTransition();
  const [, startTransition] = useTransition();
  const [states, setState] = useOptimistic(Object.fromEntries(notes.map((n) => [n.id, n.status])), (s, [id, v]: [string, NoteStatus]) => ({ ...s, [id]: v }));
  const [decision, setDecision] = useOptimistic(status);

  const seek = (n: Note) => {
    setActive(n.id);
    if (n.ms === null || !video.current) return;
    video.current.currentTime = n.ms / 1000;
  };
  const run = (fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(undefined);
      const res = await fn();
      if (res.error) setError(res.error);
    });
  const resolve = (id: string, v: boolean) =>
    run(async () => {
      setState([id, v ? "resolved" : "open"]);
      return setNoteFixed(projectId, id, v);
    });
  const choose = (d: "approved" | "revisions", note?: string) =>
    run(async () => {
      setDecision(d);
      const res = await decide(projectId, videoId, versionId, d, note);
      // Last video in the batch decided: show the batch summary.
      if (!res.error && queue.every((v) => v.id === videoId || v.status !== "pending")) router.push(doneHref);
      return res;
    });
  const pickSub = (lang: string) => {
    setSub(lang);
    for (const t of Array.from(video.current?.textTracks ?? [])) t.mode = t.language === lang ? "showing" : "disabled";
  };
  const post = (e: React.FormEvent) => {
    e.preventDefault();
    const at = duration ? Math.round(now) : null;
    startPost(async () => {
      setError(undefined);
      const res = await addNote(projectId, versionId, draft, at);
      if (res.error) setError(res.error);
      else setDraft("");
    });
  };

  const open = notes.filter((n) => states[n.id] === "open").length;
  const fixed = notes.filter((n) => states[n.id] === "fixed").length;
  const visible = notes.filter((n) => tab === "all" || states[n.id] !== "resolved");
  const [label, chipClass] = chip[decision];

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-wrap items-start gap-5">
        <main className="flex min-w-0 flex-[999_1_320px] flex-col gap-4">
          <div className="flex flex-col gap-3.5 rounded-[32px] bg-white p-3.5">
            <div className="relative overflow-hidden rounded-[22px] bg-[#10131A]">
              <video
                ref={video}
                src={playback.proxyUrl}
                poster={playback.thumbUrl ?? undefined}
                // Subtitle files live on another origin, which browsers only load with CORS.
                crossOrigin={playback.subtitles.length ? "anonymous" : undefined}
                controls
                playsInline
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration * 1000)}
                onTimeUpdate={(e) => setNow(e.currentTarget.currentTime * 1000)}
                onError={() => setError("The video didn’t load. The link may have expired: refresh the page.")}
                className="aspect-video w-full"
              >
                {playback.subtitles.map((s, i) => (
                  <track key={s.lang} kind="subtitles" srcLang={s.lang} label={s.lang.toUpperCase()} src={s.url} default={i === 0} />
                ))}
              </video>
              <div className="absolute top-3.5 left-3.5 flex gap-2">
                <Badge className="h-auto bg-white/90 px-2.5 py-1.5 font-bold text-ink">v{version}</Badge>
                <Badge className="h-auto bg-black/55 px-2.5 py-1.5 font-semibold text-white">1080p review copy</Badge>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 px-1.5">
              <div className="relative h-8.5" role="group" aria-label="Notes on the timeline">
                <div className="absolute inset-x-0 top-3.5 h-1.5 rounded-full bg-[#E6EAF2]" />
                {duration > 0 && <div className="absolute top-3.5 left-0 h-1.5 rounded-full bg-brand" style={{ width: `${Math.min(100, (now / duration) * 100)}%` }} />}
                {duration > 0 &&
                  notes.map(
                    (n) =>
                      n.ms !== null && (
                        <motion.button
                          key={n.id}
                          type="button"
                          onClick={() => seek(n)}
                          aria-label={`Note at ${clock(n.ms)}, ${states[n.id]}`}
                          animate={{ scale: active === n.id ? 1.4 : 1 }}
                          transition={spring}
                          className={`absolute top-[9px] size-4 -translate-x-1/2 rounded-full border-[3px] shadow-[0_2px_6px_rgba(0,0,0,0.18)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${marker[states[n.id]]}`}
                          style={{ left: `${Math.min(100, (n.ms / duration) * 100)}%` }}
                        />
                      ),
                  )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div aria-hidden className="flex flex-wrap gap-4 text-xs text-muted">
                  {(["open", "fixed", "resolved"] as const).map((s) => (
                    <span key={s} className="flex items-center gap-1.5 capitalize">
                      <span className={`size-3 rounded-full border-2 ${marker[s]}`} />
                      {s}
                    </span>
                  ))}
                </div>
                {playback.subtitles.length > 0 && (
                  <div role="group" aria-label="Subtitles" className="flex gap-1 rounded-full bg-field p-1">
                    {[...playback.subtitles.map((s) => s.lang), "off"].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        aria-pressed={sub === lang}
                        onClick={() => pickSub(lang)}
                        className={`min-h-9 rounded-full px-3.5 text-[13px] font-bold ${sub === lang ? "bg-ink text-white" : ""}`}
                      >
                        {lang === "off" ? "Off" : lang.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 rounded-[28px] bg-white py-4 pr-4 pl-5.5">
            <div className="flex flex-[1_1_240px] flex-col gap-1">
              <span className="text-[13px] text-muted">Status</span>
              <span className="flex items-center gap-2.5">
                <motion.span key={decision} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={spring} className={`rounded-full px-3.5 py-1.5 text-[15px] font-bold ${chipClass}`}>
                  {label}
                </motion.span>
                <span className="text-sm text-muted">
                  {open} open · {fixed} fixed
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => ask.current?.showModal()}
              disabled={decision === "revisions"}
              className="min-h-12 rounded-full border-2 border-ink bg-white px-5.5 text-[15px] font-semibold disabled:opacity-50"
            >
              Request changes
            </button>
            <button
              type="button"
              onClick={() => choose("approved")}
              disabled={decision === "approved"}
              className="flex min-h-12 items-center gap-2 rounded-full bg-lime px-5.5 text-[15px] font-bold disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12l5 5 9-10" />
              </svg>
              Approve
            </button>
          </div>

          {queue.length > 1 && (
            <section aria-label="Batch queue" className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">Up next in this batch</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
                {queue.map((q, i) => (
                  <Link
                    key={q.id}
                    href={q.href}
                    aria-current={q.id === videoId ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-[20px] bg-white p-2.5 hover:bg-[#F7F9FD] ${q.id === videoId ? "ring-2 ring-brand ring-inset" : ""}`}
                  >
                    <Thumb id={q.id} className="h-12 w-18 rounded-xl" />
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="truncate text-sm font-bold">
                        {i + 1}. {q.title}
                      </span>
                      <span className={`self-start rounded-full px-2 py-1 text-xs font-semibold ${chip[q.id === videoId ? decision : q.status][1]}`}>
                        {chip[q.id === videoId ? decision : q.status][0]}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>

        <aside className="flex flex-[1_1_360px] flex-col gap-4 rounded-[32px] bg-white p-5">
          <div className="flex items-center justify-between gap-2.5">
            <h1 className="text-[22px] font-extrabold tracking-[-0.02em]">Notes</h1>
            <div role="group" aria-label="Filter notes" className="flex gap-1 rounded-full bg-field p-1">
              {(
                [
                  ["todo", `To check (${open + fixed})`],
                  ["all", `All (${notes.length})`],
                ] as const
              ).map(([t, text]) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                  className={`min-h-9 rounded-full px-3.5 text-[13px] font-bold ${tab === t ? "bg-ink text-white" : ""}`}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {fixed > 0 && (
            <p className="text-sm leading-normal text-muted">
              {editor} marks notes fixed as they work on v{version + 1}. Check each fixed note, then resolve it, or reopen it if it still needs work.
            </p>
          )}

          <form onSubmit={post} className="flex flex-col gap-2.5 rounded-[22px] bg-[#EEF3FB] p-3.5">
            <label htmlFor="note" className="flex items-center gap-2 text-[13px] font-semibold text-brand-ink">
              <span className="rounded-full bg-brand px-2.5 py-1 text-white tabular-nums">{clock(now)}</span>
              Note at current frame
            </label>
            <textarea
              id="note"
              required
              maxLength={4000}
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="What should change here?"
              className="field resize-none rounded-[14px] bg-white p-3 text-sm"
            />
            <button type="submit" disabled={posting} className="min-h-11 self-end rounded-full bg-brand px-4.5 text-sm font-semibold text-white disabled:opacity-60">
              {posting ? "Posting…" : "Post note"}
            </button>
          </form>

          {error && (
            <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
              {error}
            </p>
          )}

          {visible.length === 0 && (
            <p className="text-sm text-muted">{notes.length ? "Every note is resolved." : "No notes yet. Pause on a frame and write what should change."}</p>
          )}

          <div className="flex flex-col gap-2.5">
            <AnimatePresence initial={false}>
              {visible.map((n) => {
                const s = states[n.id];
                return (
                  <motion.article
                    key={n.id}
                    layout
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={spring}
                    className={`flex gap-2.5 rounded-[22px] p-3.5 ring-inset ${active === n.id ? "ring-2 ring-brand" : "ring-1 ring-border"}`}
                  >
                    <span aria-hidden className="flex size-8.5 flex-none items-center justify-center rounded-full bg-[#FFE0CC] text-xs font-bold text-[#9A3F00]">
                      {initials(n.by)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{n.by}</span>
                        {n.ms !== null ? (
                          <button
                            type="button"
                            onClick={() => seek(n)}
                            aria-label={`Jump to ${clock(n.ms)}`}
                            className="rounded-full bg-[#E6EEFD] px-2.5 py-1 text-xs font-bold text-brand-ink tabular-nums hover:bg-[#D3E1FC]"
                          >
                            {clock(n.ms)}
                          </button>
                        ) : (
                          <span className="rounded-full bg-[#F1F1F4] px-2.5 py-1 text-xs font-semibold text-[#4A4F5C]">General</span>
                        )}
                        <span className="text-xs text-muted">{n.ago}</span>
                      </div>
                      <p className={`text-sm leading-normal ${s === "resolved" ? "text-muted line-through" : ""}`}>{n.body}</p>
                      {n.replies.map((r) => (
                        <div key={r.id} className="flex gap-2 rounded-[14px] bg-field p-2.5">
                          <span aria-hidden className="flex size-6.5 flex-none items-center justify-center rounded-full bg-[#CFE0FF] text-[11px] font-bold text-brand-ink">
                            {initials(r.by)}
                          </span>
                          <span className="text-[13px] leading-snug">
                            <strong>{r.by}</strong> {r.body}
                          </span>
                        </div>
                      ))}
                      {s === "open" && <span className="self-start rounded-full bg-lime px-2.5 py-1 text-xs font-bold">Open</span>}
                      {s === "fixed" && (
                        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#EEF3FB] py-2 pr-2 pl-3">
                          <span className="flex-1 text-[13px] font-bold text-brand-ink">Fixed{n.changedBy && ` by ${n.changedBy}`}</span>
                          <button type="button" onClick={() => resolve(n.id, false)} className="min-h-9.5 rounded-full border-2 border-ink bg-white px-3.5 text-[13px] font-bold">
                            Reopen
                          </button>
                          <button type="button" onClick={() => resolve(n.id, true)} className="min-h-9.5 rounded-full bg-lime px-3.5 text-[13px] font-bold">
                            Resolve
                          </button>
                        </div>
                      )}
                      {s === "resolved" && (
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#F1F1F4] px-2.5 py-1 text-xs font-bold text-[#4A4F5C]">Resolved</span>
                          <button type="button" onClick={() => resolve(n.id, false)} className="min-h-9 px-1.5 text-[13px] font-bold text-brand-ink">
                            Reopen
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        </aside>
      </div>

      <dialog
        ref={ask}
        aria-labelledby="ask-title"
        // A click on the dimmed backdrop lands on the dialog itself: treat it as "Keep watching".
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[min(100%-2rem,640px)] rounded-[32px] bg-white p-0 text-ink backdrop:bg-ink/55"
      >
        <form
          method="dialog"
          onSubmit={() => {
            choose("revisions", message);
            setMessage("");
          }}
          className="flex flex-col gap-4 p-7 sm:p-9"
        >
          <p className="flex items-center gap-2 text-sm text-muted">
            {queue.find((v) => v.id === videoId)?.title} · v{version}
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${chip.revisions[1]}`}>{chip.revisions[0]}</span>
          </p>
          <h2 id="ask-title" className="text-[32px] leading-tight font-extrabold tracking-[-0.03em]">
            {open ? `Send ${plural(open, "open note")} to ${editor}?` : `Ask ${editor} for changes?`}
          </h2>
          <p className="leading-normal text-[#3D4555]">
            {editor} gets a Telegram ping. The video moves to <strong>Changes asked</strong> until they upload v{version + 1}.
          </p>
          {open > 0 && (
            <ul className="flex flex-col gap-2">
              {notes
                .filter((n) => states[n.id] === "open")
                .map((n) => (
                  <li key={n.id} className="flex items-start gap-3 rounded-[18px] bg-field px-3.5 py-3">
                    <span className="rounded-full bg-[#E6EEFD] px-2.5 py-1 text-xs font-bold text-brand-ink tabular-nums">{n.ms === null ? "General" : clock(n.ms)}</span>
                    <span className="text-[15px] leading-snug">{n.body}</span>
                  </li>
                ))}
            </ul>
          )}
          <label htmlFor="ask-message" className="text-sm font-semibold text-[#3D4555]">
            Message to {editor} {open > 0 && "(optional)"}
          </label>
          <textarea
            id="ask-message"
            rows={2}
            maxLength={2000}
            required={open === 0}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={open ? "e.g. Nearly there, just these" : "What should change?"}
            className="field resize-y rounded-[18px] bg-field p-3.5 text-[15px]"
          />
          <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
            <button type="button" onClick={() => ask.current?.close()} className="min-h-12 rounded-full bg-field px-5.5 text-[15px] font-semibold">
              Keep watching
            </button>
            <button type="submit" className="flex min-h-12 items-center gap-2 rounded-full bg-brand px-5.5 text-[15px] font-bold text-white hover:bg-brand-ink">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
              Send to {editor}
            </button>
          </div>
        </form>
      </dialog>
    </MotionConfig>
  );
}
