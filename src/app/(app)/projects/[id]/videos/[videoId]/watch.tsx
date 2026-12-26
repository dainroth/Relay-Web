"use client";

import { MotionConfig, motion } from "framer-motion";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { clock } from "@/lib/format";
import { setNoteStatus } from "../../../../actions";
import { marker, StatusChip, type NoteStatus } from "../../note-status";
import type { Playback } from "./page";
import { Replies, type Reply } from "./replies";

type Note = { id: string; ms: number | null; body: string; by: string; status: NoteStatus; replies: Reply[] };

// A note counts as "now" for 3 s after its timestamp, long enough to read while it plays.
const isNow = (n: Note, t: number) => n.ms !== null && t >= n.ms && t < n.ms + 3000;

export function Watch({ projectId, versionId, version, playback: latestPlayback, notes }: { projectId: string; versionId: string; version: number; playback: Playback; notes: Note[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playback] = useState(latestPlayback); // every refresh signs new links; swapping them would restart the video
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const [states, setState] = useOptimistic(Object.fromEntries(notes.map((n) => [n.id, n.status])), (s, [id, v]: [string, NoteStatus]) => ({ ...s, [id]: v }));

  const seek = (ms: number) => {
    if (!video.current) return;
    video.current.currentTime = ms / 1000;
    void video.current.play().catch(() => {}); // autoplay can be refused; the seek still happened
  };
  const toggle = (id: string, v: NoteStatus) => {
    setError(undefined);
    startTransition(async () => {
      setState([id, v]);
      const res = await setNoteStatus(projectId, id, v);
      if (res.error) setError(res.error);
    });
  };

  const done = notes.filter((n) => states[n.id] !== "open").length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-wrap items-start gap-5">
        <main className="flex min-w-0 flex-[999_1_620px] flex-col gap-3 rounded-[32px] bg-white p-3.5">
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
            <Badge className="absolute top-3.5 left-3.5 h-auto bg-white/90 px-2.5 py-1.5 font-bold text-ink">v{version}</Badge>
          </div>

          {/* Note markers on the timeline: lime = open, ringed white = fixed, grey = resolved. */}
          <div className="relative mx-1.5 h-8" aria-label="Notes on the timeline" role="group">
            <div className="absolute inset-x-0 top-3 h-1.5 rounded-full bg-[#E6EAF2]" />
            {duration > 0 && <div className="absolute top-3 left-0 h-1.5 rounded-full bg-brand" style={{ width: `${Math.min(100, (now / duration) * 100)}%` }} />}
            {duration > 0 &&
              notes.map(
                (n) =>
                  n.ms !== null && (
                    <motion.button
                      key={n.id}
                      type="button"
                      onClick={() => seek(n.ms!)}
                      aria-label={`Jump to ${clock(n.ms)}: ${n.body}`}
                      animate={{ scale: isNow(n, now) ? 1.5 : 1 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      className={`absolute top-1.5 size-4 -translate-x-1/2 rounded-full border-[3px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${marker[states[n.id]]}`}
                      style={{ left: `${Math.min(100, (n.ms / duration) * 100)}%` }}
                    />
                  ),
              )}
          </div>
        </main>

        <aside className="flex flex-[1_1_380px] flex-col gap-3.5 rounded-[32px] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[22px] font-extrabold tracking-tight">Notes to fix</h1>
            {notes.length > 0 && (
              <Badge className={`h-auto px-2.5 py-1.5 font-bold ${done === notes.length ? "bg-lime text-ink" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
                {done} of {notes.length} done
              </Badge>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
              {error}
            </p>
          )}

          {notes.length === 0 && <p className="text-muted">No notes on this version yet. They show up here when a reviewer leaves one.</p>}

          {notes.map((n) => {
            const s = states[n.id];
            const f = s !== "open";
            const live = isNow(n, now);
            return (
              <article
                key={n.id}
                aria-current={live || undefined}
                className={`flex flex-col gap-2.5 rounded-[22px] p-3.5 transition-shadow duration-300 ${f ? "bg-[#EEF3FB]" : "bg-white ring-1 ring-border ring-inset"} ${
                  live ? "ring-2 ring-brand" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {n.ms !== null ? (
                    <button
                      type="button"
                      onClick={() => seek(n.ms!)}
                      aria-label={`Play from ${clock(n.ms)}`}
                      className="rounded-full bg-[#E6EEFD] px-2.5 py-1 text-xs font-bold text-brand-ink tabular-nums hover:bg-[#D3E1FC]"
                    >
                      {clock(n.ms)}
                    </button>
                  ) : (
                    <span className="rounded-full bg-[#F1F1F4] px-2.5 py-1 text-xs font-semibold text-[#4A4F5C]">Whole video</span>
                  )}
                  <span className="text-sm font-bold">{n.by}</span>
                  <StatusChip status={s} />
                </div>
                <p className={`text-sm leading-normal ${f ? "text-[#3D4555]" : ""}`}>{n.body}</p>
                <Replies projectId={projectId} versionId={versionId} note={n} replies={n.replies}>
                  {/* Only a reviewer can reopen a resolved note. */}
                  {s !== "resolved" && (
                    <button
                      type="button"
                      onClick={() => toggle(n.id, f ? "open" : "fixed")}
                      className={`min-h-10 rounded-full px-4 text-[13px] font-bold ${f ? "bg-field text-ink" : "bg-ink text-white"}`}
                    >
                      {f ? "Undo" : "Mark fixed"}
                    </button>
                  )}
                </Replies>
              </article>
            );
          })}
        </aside>
      </div>
    </MotionConfig>
  );
}
