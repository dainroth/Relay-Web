"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { completeUpload, createVersion, setNoteStatus } from "../../../../../actions";
import type { NoteStatus } from "../../../note-status";
import { FileRow, FORMATS, TYPES, newRow, sendParts, timeLeft, type Row } from "../../../upload/file-row";

type Note = { id: string; body: string; time: string | null; by: string; status: NoteStatus };
const spring = { type: "spring", stiffness: 300, damping: 26 } as const;
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function NewVersionForm({
  projectId,
  videoId,
  title,
  batch,
  version,
  sentBackBy,
  reviewers,
  notes,
}: {
  projectId: string;
  videoId: string;
  title: string;
  batch: string;
  version: number;
  sentBackBy: string;
  reviewers: string[];
  notes: Note[];
}) {
  const next = version + 1;
  const router = useRouter();
  const as = useSearchParams().get("as"); // an admin previewing the editor screens keeps ?as=editor
  const q = as ? `?as=${as}` : "";
  const [row, setRow] = useState<Row>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [states, setState] = useOptimistic(Object.fromEntries(notes.map((n) => [n.id, n.status])), (s, [id, v]: [string, NoteStatus]) => ({ ...s, [id]: v }));
  const [, startTransition] = useTransition();
  const done = notes.filter((n) => states[n.id] !== "open").length;
  const reviewer = sentBackBy || reviewers[0] || "the reviewer";

  // Leaving mid-upload loses the file; warn first.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const toggle = (id: string, v: NoteStatus) => {
    setError(undefined);
    startTransition(async () => {
      setState([id, v]);
      const res = await setNoteStatus(projectId, id, v);
      if (res.error) setError(res.error);
    });
  };

  function pick(files: FileList | null) {
    const file = files?.[0];
    if (file) setRow(newRow(file));
  }

  async function upload() {
    if (!row || row.state === "invalid") return;
    setError(undefined);
    setBusy(true);
    // Reuse the version from a failed try, so a retry doesn't make another one.
    let init = row.version;
    if (!init) {
      const res = await createVersion(projectId, videoId, { name: row.file.name, size: row.file.size, type: row.file.type }, message);
      if (res.error || !res.data) {
        setError(res.error ?? "Couldn’t start the upload. Try again.");
        return setBusy(false);
      }
      init = res.data;
    }
    const v = init;
    const left = timeLeft();
    setRow((r) => r && { ...r, state: "uploading", pct: 0, version: v, problem: undefined, hint: undefined });
    try {
      const parts = await sendParts(row.file, v, (pct) => setRow((r) => r && { ...r, pct, eta: left(pct) }));
      const res = await completeUpload(projectId, v.versionId, v.uploadId, parts);
      if (res.error) throw new Error(res.error);
      router.push(`/projects/${projectId}${q}`);
    } catch (err) {
      setRow((r) => r && { ...r, state: "failed", problem: "Upload failed", hint: (err as Error).message });
      setBusy(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-wrap items-start gap-6">
        <motion.form
          onSubmit={(e) => {
            e.preventDefault();
            void upload();
          }}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="flex min-w-0 flex-[999_1_620px] flex-col gap-6 rounded-[40px] bg-white p-6 sm:p-10"
        >
          <div className="flex flex-col gap-2">
            <h1 className="text-[44px] leading-none font-extrabold tracking-[-0.035em] sm:text-[52px]">Upload the new version</h1>
            <p className="text-[17px] text-[#3D4555]">
              {title} · {batch}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-[24px] bg-field px-5 py-4">
            <span className="flex items-center gap-3">
              <span className="rounded-full bg-white px-4 py-2 text-[17px] font-bold text-[#4A4F5C]">v{version} · now</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span className="rounded-full bg-brand px-4 py-2 text-[17px] font-bold text-white">v{next} · new</span>
            </span>
            <p className="flex-[1_1_280px] text-[15px] leading-normal">
              Same video, new version. v{version} stays in history and the notes stay attached, so {reviewer} can check each fix.
            </p>
          </div>

          {row ? (
            <ul>
              <FileRow
                row={row}
                onRemove={busy ? undefined : () => setRow(undefined)}
                onRetry={row.state === "failed" && !busy ? upload : undefined}
              />
            </ul>
          ) : (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pick(e.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-wrap items-center justify-between gap-5 rounded-[28px] border-2 border-dashed p-7 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${dragging ? "border-brand bg-[#E6EEFD]" : "border-[#9DBBF7] bg-[#EEF3FB]"}`}
            >
              <span className="flex items-center gap-5">
                <motion.span
                  animate={dragging ? { rotate: 0, y: -6, scale: 1.08 } : { rotate: -6, y: 0, scale: 1 }}
                  transition={spring}
                  aria-hidden
                  className="flex size-[68px] items-center justify-center rounded-[22px] bg-lime"
                >
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
                  </svg>
                </motion.span>
                <span className="flex flex-col gap-1">
                  <span className="text-xl font-bold">Drop the fixed cut here</span>
                  <span className="text-[15px] text-muted">{FORMATS}, up to 5 GB.</span>
                </span>
              </span>
              <span className="flex min-h-12 items-center rounded-full bg-brand px-6 text-[17px] font-bold text-white">Browse files</span>
              <input type="file" accept={TYPES.join(",")} onChange={(e) => pick(e.target.files)} className="sr-only" />
            </label>
          )}

          <label className="flex flex-col gap-2 text-sm font-semibold text-muted">
            Message to {reviewer} (optional)
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={2000}
              rows={3}
              disabled={busy || !!row?.version}
              placeholder="e.g. Kept the close-up at 01:31, the wider shot felt slow"
              className="field rounded-2xl px-5 py-4 text-[17px] font-normal text-ink"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
            <span className="max-w-[420px] text-[17px] leading-snug">
              {busy ? "Keep this tab open until the upload finishes." : `${list(reviewers) || "Reviewers"} can watch v${next} as soon as it’s ready.`}
            </span>
            <span className="flex flex-wrap gap-3">
              {!busy && (
                <Link href={`/projects/${projectId}/videos/${videoId}${q}`} className="flex min-h-14 items-center rounded-full bg-field px-6 text-[17px] font-bold hover:bg-[#E6EEFD]">
                  Back to notes
                </Link>
              )}
              {!row || row.state === "invalid" ? (
                <button type="button" disabled className="min-h-14 rounded-full bg-[#DCE2EC] px-7 text-[17px] font-bold text-[#7A8599]">
                  {row ? "Pick a video file" : "Add the file first"}
                </button>
              ) : (
                <button type="submit" disabled={busy} className="flex min-h-14 items-center gap-2 rounded-full bg-brand px-7 text-[17px] font-bold text-white hover:bg-brand-ink disabled:cursor-wait disabled:opacity-80">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 15V4M7 9l5-5 5 5M5 20h14" />
                  </svg>
                  {busy ? "Uploading…" : `Upload v${next}`}
                </button>
              )}
            </span>
          </div>
        </motion.form>

        <motion.aside
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...spring, delay: 0.1 }}
          className="flex flex-[1_1_380px] flex-col gap-4 rounded-[36px] bg-white p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[28px] font-extrabold tracking-tight">What you fixed</h2>
            {notes.length > 0 && (
              <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${done === notes.length ? "bg-[#EAF8C4] text-[#3A5A00]" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
                {done} of {notes.length} done
              </span>
            )}
          </div>
          <p className="text-[15px] leading-normal text-muted">
            {notes.length ? `Tick what you fixed. Anything left unticked carries over to v${next} as still open.` : `No notes on v${version}.`}
          </p>
          <ul className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {notes.map((n) => (
                <motion.li key={n.id} animate={{ backgroundColor: states[n.id] !== "open" ? "#F2FBDF" : "#F4F6FA" }} className="rounded-[22px]">
                  <label className="flex cursor-pointer items-center gap-3.5 p-4">
                    <Checkbox
                      checked={states[n.id] !== "open"}
                      disabled={states[n.id] === "resolved"} // only a reviewer can reopen it
                      onCheckedChange={(v) => toggle(n.id, v ? "fixed" : "open")}
                      className="size-[26px] flex-none rounded-[8px] border-2 border-input bg-white data-checked:border-lime data-checked:bg-lime data-checked:text-ink"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[17px] leading-snug">{n.body}</span>
                      <span className="text-sm text-muted">
                        {n.by}’s note · <span className="capitalize">{states[n.id]}</span>
                      </span>
                    </span>
                    <span className={`flex-none rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${n.time ? "bg-[#E6EEFD] text-brand-ink" : "bg-[#F1F1F4] text-[#4A4F5C]"}`}>{n.time ?? "Whole video"}</span>
                  </label>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </motion.aside>
      </div>
    </MotionConfig>
  );
}
