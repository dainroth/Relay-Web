"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { completeUpload, createBatch, sendBatch, type InitVideo } from "../../../actions";

// Must match @relay/shared (UPLOAD_PART_SIZE_BYTES, MAX_UPLOAD_BYTES, VIDEO_MIME_TYPES): the API's part URLs assume this size.
const PART = 16 * 1024 * 1024;
const MAX = 5 * 1024 * 1024 * 1024;
const TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/mpeg", "video/x-msvideo"];

type Item = { file: File; pct: number; state: "waiting" | "uploading" | "processing" | "failed"; error?: string };
const spring = { type: "spring", stiffness: 300, damping: 26 } as const;
const gb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

// Sends one file to storage part by part and returns the ETags the API needs to finish it.
async function sendParts(file: File, v: InitVideo, onPct: (pct: number) => void) {
  const parts = [];
  for (let i = 0; i < v.partUrls.length; i++) {
    const res = await fetch(v.partUrls[i], { method: "PUT", body: file.slice(i * PART, (i + 1) * PART) });
    const etag = res.headers.get("etag");
    if (!res.ok) throw new Error(`Upload stopped (storage said ${res.status}). Try again.`);
    if (!etag) throw new Error("Storage hid the ETag header: add ETag to ExposeHeaders in the bucket’s CORS rules.");
    parts.push({ partNumber: i + 1, etag });
    onPct(Math.round(((i + 1) / v.partUrls.length) * 100));
  }
  return parts;
}

export function UploadForm({ projectId }: { projectId: string }) {
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<"editing" | "uploading" | "done" | "sent">("editing");
  const [batchId, setBatchId] = useState<string>();
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);

  // Leaving mid-upload loses the file; warn first.
  useEffect(() => {
    if (phase !== "uploading") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const patch = (i: number, p: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  function add(files: FileList | null) {
    setError(undefined);
    const picked = [...(files ?? [])];
    const bad = picked.find((f) => !TYPES.includes(f.type) || f.size > MAX);
    if (bad) setError(`${bad.name} can’t be uploaded: use MP4, MOV, WebM, MKV, MPEG or AVI up to 5 GB.`);
    setItems((xs) => [...xs, ...picked.filter((f) => f !== bad && TYPES.includes(f.type) && f.size <= MAX).map((file) => ({ file, pct: 0, state: "waiting" as const }))]);
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!items.length) return setError("Add at least one video.");
    setError(undefined);
    setPhase("uploading");
    const res = await createBatch(projectId, title, items.map(({ file }) => ({ name: file.name, size: file.size, type: file.type })));
    if (res.error || !res.videos) {
      setError(res.error);
      return setPhase("editing");
    }
    setBatchId(res.batchId);

    // shortcut: one file at a time and no resume after a refresh; upgrade if editors upload many large files at once.
    for (const [i, v] of res.videos.entries()) {
      patch(i, { state: "uploading" });
      try {
        const parts = await sendParts(items[i].file, v, (pct) => patch(i, { pct }));
        const done = await completeUpload(projectId, v.versionId, v.uploadId, parts);
        if (done.error) throw new Error(done.error);
        patch(i, { state: "processing" });
      } catch (err) {
        patch(i, { state: "failed", error: (err as Error).message });
      }
    }
    setPhase("done");
  }

  async function send() {
    setError(undefined);
    const res = await sendBatch(projectId, batchId!);
    if (res.error) setError(res.error);
    else setPhase("sent");
  }

  const failed = items.filter((x) => x.state === "failed").length;

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="mx-auto flex w-full max-w-[920px] flex-col gap-6 rounded-[40px] bg-white p-6 sm:p-9"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-brand-ink">Step 1 of 4</span>
            <h1 className="text-[40px] leading-none font-extrabold tracking-[-0.03em]">New batch</h1>
          </div>
          {phase !== "uploading" && (
            <Link href={`/projects/${projectId}`} aria-label="Close" className="flex size-11 items-center justify-center rounded-full bg-field hover:bg-[#E6EEFD]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Link>
          )}
        </div>

        {phase === "sent" ? (
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={spring} className="flex flex-col gap-5">
            <motion.span
              initial={{ rotate: -20, scale: 0 }}
              animate={{ rotate: -6, scale: 1 }}
              transition={{ ...spring, delay: 0.1 }}
              aria-hidden
              className="flex size-16 items-center justify-center rounded-[22px] bg-lime"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </motion.span>
            <h2 className="text-3xl font-extrabold tracking-[-0.03em]">Sent for review: {title}</h2>
            <p className="leading-relaxed text-[#3D4555]">The team gets a Telegram ping. When a reviewer sends notes, they land in your to-do.</p>
            <Link href={`/projects/${projectId}`} className="flex min-h-13 items-center self-start rounded-full bg-lime px-6 font-bold">
              Back to my to-do
            </Link>
          </motion.div>
        ) : (
          <form onSubmit={start} className="flex flex-col gap-6">
            <p className="leading-normal text-[#3D4555]">Put the videos that go together in one batch (e.g. all November promos). Each one gets its own review page.</p>
            <label className="flex flex-col gap-2 text-[13px] font-semibold text-muted">
              Batch title
              <input
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={phase !== "editing"}
                placeholder="November promos"
                className="field min-h-13 rounded-2xl px-4 text-base font-semibold text-ink"
              />
            </label>

            {phase === "editing" && (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  add(e.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-wrap items-center justify-between gap-5 rounded-[28px] border-2 border-dashed p-7 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${dragging ? "border-brand bg-[#E6EEFD]" : "border-[#9DBBF7] bg-[#EEF3FB]"}`}
              >
                <span className="flex items-center gap-4">
                  <motion.span
                    animate={dragging ? { rotate: 0, y: -6, scale: 1.08 } : { rotate: -6, y: 0, scale: 1 }}
                    transition={spring}
                    aria-hidden
                    className="flex size-16 items-center justify-center rounded-[22px] bg-lime"
                  >
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
                    </svg>
                  </motion.span>
                  <span className="flex flex-col gap-1">
                    <span className="text-lg font-bold">Drop your cuts here</span>
                    <span className="text-sm text-muted">MP4, MOV, WebM up to 5 GB each.</span>
                  </span>
                </span>
                <span className="flex min-h-12 items-center rounded-full bg-brand px-5 font-semibold text-white">Browse files</span>
                <input type="file" multiple accept={TYPES.join(",")} onChange={(e) => add(e.target.files)} className="sr-only" />
              </label>
            )}

            <ul className="flex flex-col gap-2.5">
              <AnimatePresence initial={false}>
                {items.map((x, i) => (
                  <motion.li
                    key={`${x.file.name}-${x.file.lastModified}-${i}`}
                    layout
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={spring}
                    className="flex items-center gap-3.5 rounded-[22px] border border-border p-3"
                  >
                    <span aria-hidden className="flex size-14 flex-none items-center justify-center rounded-2xl bg-[#CFE0FF]">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="#15171C">
                        <path d="M8 5l11 7-11 7z" />
                      </svg>
                    </span>
                    <Progress value={x.pct} aria-label={`${x.file.name} upload`} className="min-w-0 flex-1 gap-2 **:data-[slot=progress-indicator]:duration-500">
                      <span className="flex w-full items-baseline justify-between gap-2.5">
                        <span className="truncate font-bold">{x.file.name}</span>
                        <span
                          className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${
                            x.state === "failed" ? "bg-[#FFE8D6] text-[#9A3F00]" : x.state === "processing" ? "bg-[#E4F9B5] text-[#3A5A00]" : "bg-[#F1F1F4] text-[#4A4F5C]"
                          }`}
                        >
                          {x.state === "uploading" ? `Uploading ${x.pct}%` : x.state === "processing" ? "Uploaded" : x.state === "failed" ? "Failed" : "Waiting"}
                        </span>
                      </span>
                      <span className={`order-last text-xs ${x.error ? "font-semibold text-[#B42318]" : "text-muted"}`}>{x.error ?? gb(x.file.size)}</span>
                    </Progress>
                    {phase === "editing" && (
                      <button
                        type="button"
                        onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}
                        aria-label={`Remove ${x.file.name}`}
                        className="flex size-9 flex-none items-center justify-center rounded-full bg-field text-muted hover:text-ink"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>

            {error && (
              <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3.5 border-t border-border pt-5">
              <span className="max-w-[420px] text-sm leading-snug font-semibold">
                {phase === "uploading"
                  ? "Keep this tab open until the uploads finish."
                  : phase === "done"
                    ? failed
                      ? `${failed} upload${failed === 1 ? "" : "s"} failed. You can still send the rest, or start a new batch for those.`
                      : "All uploaded. Reviewers watch a lighter 1080p copy that’s being made now."
                    : "Your masters stay untouched. Reviewers watch a lighter 1080p copy."}
              </span>
              {phase === "done" ? (
                <Button type="button" onClick={send} className="h-13 rounded-full bg-lime px-6 text-[15px] font-bold text-ink hover:bg-lime/80">
                  Send for review
                </Button>
              ) : (
                <Button type="submit" disabled={phase === "uploading"} className="h-13 rounded-full bg-lime pr-2 pl-6 text-[15px] font-bold text-ink hover:bg-lime/80">
                  {phase === "uploading" ? "Uploading…" : "Create batch"}
                  <span aria-hidden className="flex size-9.5 items-center justify-center rounded-full bg-ink text-lime">
                    →
                  </span>
                </Button>
              )}
            </div>
          </form>
        )}
      </motion.div>
    </MotionConfig>
  );
}
