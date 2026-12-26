"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  addSubtitle,
  completeUpload,
  createBatch,
  sendBatch,
  uploadProgress,
  type InitVideo,
} from "../../../actions";
import {
  FileRow,
  FORMATS,
  TYPES,
  newRow,
  sendParts,
  timeLeft,
  watchCopies,
  type Row,
} from "./file-row";

const spring = { type: "spring", stiffness: 300, damping: 26 } as const;
// "promo.km.srt" → "km". The API needs a language for every subtitle file.
const subLang = (name: string) =>
  name.match(/[._-]([a-z]{2,3})\.(srt|vtt)$/i)?.[1]?.toLowerCase();

export function UploadForm({ projectId }: { projectId: string }) {
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [phase, setPhase] = useState<"editing" | "uploading" | "done" | "sent">(
    "editing",
  );
  const [batchId, setBatchId] = useState<string>();
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const gone = useRef(false);
  const as = useSearchParams().get("as"); // an admin previewing the editor screens keeps ?as=editor
  const home = `/projects/${projectId}${as ? `?as=${as}` : ""}`;

  useEffect(() => () => void (gone.current = true), []);

  // Leaving mid-upload loses the file; warn first.
  useEffect(() => {
    if (phase !== "uploading") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const patch = (key: string, p: Partial<Row>) =>
    setRows((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const invalid = rows.filter((r) => r.state === "invalid").length;
  const failed = rows.filter((r) => r.state === "failed").length;
  // What still has to happen before the batch can be sent; shown on the disabled button.
  const missing = !rows.length
    ? "Add a video first"
    : invalid
      ? `Fix ${invalid === 1 ? "1 file" : `${invalid} files`} first`
      : !title.trim()
        ? "Add a batch title first"
        : undefined;

  function add(files: FileList | null) {
    setError(undefined);
    setRows((xs) => [...xs, ...[...(files ?? [])].map(newRow)]);
  }

  function addSubs(key: string, files: FileList | null) {
    const picked = [...(files ?? [])];
    const unnamed = picked.find((f) => !subLang(f.name));
    if (unnamed)
      return setError(
        `Name subtitle files with their language, like promo.km.srt or promo.en.srt (${unnamed.name} has none).`,
      );
    setError(undefined);
    setRows((xs) =>
      xs.map((x) =>
        x.key === key
          ? {
              ...x,
              subs: [
                ...x.subs.filter(
                  (s) =>
                    !picked.some((p) => subLang(p.name) === subLang(s.name)),
                ),
                ...picked,
              ],
            }
          : x,
      ),
    );
  }

  function watch(versionIds: string[]) {
    void watchCopies(
      versionIds,
      uploadProgress,
      (u) =>
        setRows((xs) =>
          xs.map((x) =>
            x.version?.versionId !== u.version_id
              ? x
              : u.state === "failed"
                ? {
                    ...x,
                    state: "broken",
                    problem: "Failed to process",
                    hint: "Your file is safe. Retry it from My videos.",
                  }
                : {
                    ...x,
                    state: u.state === "ready" ? "ready" : "processing",
                    copyPct: u.progress_pct,
                  },
          ),
        ),
      () => gone.current,
    );
  }

  // Subtitles first (they're small), then the video. Returns whether the video made it.
  async function upload(row: Row, v: InitVideo) {
    const left = timeLeft();
    patch(row.key, {
      state: "uploading",
      pct: 0,
      version: v,
      problem: undefined,
      hint: undefined,
    });
    for (const sub of row.subs) {
      const form = new FormData();
      form.set("versionId", v.versionId);
      form.set("lang", subLang(sub.name)!);
      form.set("file", sub);
      const res = await addSubtitle(form);
      if (res.error)
        setError(`Subtitles for ${row.file.name} (${sub.name}): ${res.error}`);
    }
    try {
      const parts = await sendParts(row.file, v, (pct) =>
        patch(row.key, { pct, eta: left(pct) }),
      );
      const done = await completeUpload(
        projectId,
        v.versionId,
        v.uploadId,
        parts,
      );
      if (done.error) throw new Error(done.error);
      patch(row.key, { state: "processing", copyPct: 0 });
      watch([v.versionId]);
      return true;
    } catch (err) {
      patch(row.key, {
        state: "failed",
        problem: "Upload failed",
        hint: (err as Error).message,
      });
      return false;
    }
  }

  async function send(id = batchId!) {
    const res = await sendBatch(projectId, id);
    if (res.error) setError(res.error);
    else setPhase("sent");
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (missing) return; // Enter in the title field can still submit
    setError(undefined);
    setPhase("uploading");
    const res = await createBatch(
      projectId,
      title,
      rows.map(({ file }) => ({
        name: file.name,
        size: file.size,
        type: file.type,
      })),
    );
    if (res.error || !res.videos || !res.batchId) {
      setError(res.error);
      return setPhase("editing");
    }
    setBatchId(res.batchId);

    // shortcut: one file at a time and no resume after a refresh; upgrade if editors upload many large files at once.
    let ok = true;
    for (const [i, v] of res.videos.entries())
      ok = (await upload(rows[i], v)) && ok;
    if (ok) await send(res.batchId);
    else setPhase("done");
  }

  async function retry(row: Row) {
    setPhase("uploading");
    const ok = await upload(row, row.version!);
    const others = rows.filter(
      (r) => r.key !== row.key && r.state === "failed",
    ).length;
    if (ok && !others) await send();
    else setPhase("done");
  }

  function reset() {
    setTitle("");
    setRows([]);
    setBatchId(undefined);
    setError(undefined);
    setPhase("editing");
  }

  const telegramIcon = (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#2F6FEB"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="flex-none"
    >
      <path d="M21 3L3 10.5l7 2.5 2.5 7L21 3zM10 13l4-4" />
    </svg>
  );

  return (
    <MotionConfig reducedMotion="user">
      <motion.form
        onSubmit={start}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="mx-auto flex w-full max-w-[980px] flex-col gap-6 rounded-[40px] bg-white p-6 sm:p-12"
      >
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[44px] leading-none font-extrabold tracking-[-0.035em] sm:text-[52px]">
            Upload videos
          </h1>
          {phase !== "uploading" && (
            <Link
              href={home}
              aria-label="Close"
              className="flex size-12 flex-none items-center justify-center rounded-full bg-field hover:bg-[#E6EEFD]"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Link>
          )}
        </div>

        {invalid > 0 ? (
          <p
            role="alert"
            className="flex items-center gap-3 rounded-[22px] bg-[#FFEDEB] px-5 py-4 text-[15px]"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#B42318"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden
              className="flex-none"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16h.01" />
            </svg>
            <span>
              <strong>
                {invalid === 1
                  ? "1 file has a problem."
                  : `${invalid} files have a problem.`}
              </strong>{" "}
              Remove {invalid === 1 ? "it" : "them"} or fix{" "}
              {invalid === 1 ? "it" : "them"} before you create the batch.
            </span>
          </p>
        ) : (
          phase === "editing" && (
            <p className="text-[17px] leading-normal text-[#3D4555]">
              Add the videos that belong together, like all of November’s
              promos. Each video gets its own page where reviewers leave notes.
            </p>
          )
        )}

        <label className="flex flex-col gap-2 text-sm font-semibold text-muted">
          Batch title
          <input
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={phase !== "editing"}
            placeholder="November promos"
            className="field min-h-14 rounded-2xl px-5 text-lg font-semibold text-ink"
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
            <span className="flex items-center gap-5">
              <motion.span
                animate={
                  dragging
                    ? { rotate: 0, y: -6, scale: 1.08 }
                    : { rotate: -6, y: 0, scale: 1 }
                }
                transition={spring}
                aria-hidden
                className="flex size-[68px] items-center justify-center rounded-[22px] bg-lime"
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#15171C"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
                </svg>
              </motion.span>
              <span className="flex flex-col gap-1">
                <span className="text-xl font-bold">Drop your cuts here</span>
                <span className="text-[15px] text-muted">
                  {FORMATS}, up to 5 GB each.
                </span>
              </span>
            </span>
            <span className="flex min-h-12 items-center rounded-full bg-brand px-6 text-[17px] font-bold text-white">
              Browse files
            </span>
            <input
              type="file"
              multiple
              accept={TYPES.join(",")}
              onChange={(e) => add(e.target.files)}
              className="sr-only"
            />
          </label>
        )}

        {rows.length > 0 && (
          <ul className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {rows.map((r) => (
                <FileRow
                  key={r.key}
                  row={r}
                  onRemove={
                    phase === "editing"
                      ? () => setRows((xs) => xs.filter((x) => x.key !== r.key))
                      : undefined
                  }
                  onRetry={
                    r.state === "failed" && phase === "done"
                      ? () => retry(r)
                      : undefined
                  }
                  subtitles={
                    phase === "editing" && r.state === "waiting" ? (
                      <label
                        className={`flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-full px-4 text-[15px] font-bold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${r.subs.length ? "bg-[#EAF8C4] text-[#3A5A00]" : "bg-field"}`}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          aria-hidden
                        >
                          <rect x="3" y="6" width="18" height="12" rx="2" />
                          <path d="M7 13h4M13 13h4M7 10h2" />
                        </svg>
                        {r.subs.length
                          ? r.subs
                              .map((s) => subLang(s.name)!.toUpperCase())
                              .join(" + ")
                          : "Add SRT"}
                        <input
                          type="file"
                          multiple
                          accept=".srt,.vtt"
                          onChange={(e) => addSubs(r.key, e.target.files)}
                          className="sr-only"
                          aria-label={`Subtitles for ${r.file.name}`}
                        />
                      </label>
                    ) : undefined
                  }
                />
              ))}
            </AnimatePresence>
          </ul>
        )}

        <p className="flex items-center gap-3 rounded-[22px] bg-field px-5 py-4 text-[15px]">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#2F6FEB"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
            className="flex-none"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
          Your masters stay untouched. Reviewers watch a lighter 1080p copy that
          we make automatically.
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <span className="flex max-w-[460px] items-center gap-3 text-[17px] leading-snug font-semibold">
            {phase !== "done" && telegramIcon}
            {phase === "uploading"
              ? "Keep this tab open until the uploads finish."
              : phase === "done"
                ? `${failed === 1 ? "1 upload" : `${failed} uploads`} failed. Retry, or send the rest now.`
                : phase === "sent"
                  ? "Sent. Reviewers get a Telegram ping and can watch each video once its 1080p copy is ready."
                  : "We send it to your reviewers on Telegram as soon as the uploads finish."}
          </span>
          <span className="flex flex-wrap gap-3">
            {phase === "sent" ? (
              <>
                <button
                  type="button"
                  onClick={reset}
                  className="min-h-14 rounded-full bg-field px-6 text-[17px] font-bold hover:bg-[#E6EEFD]"
                >
                  Upload another batch
                </button>
                <Link
                  href={home}
                  className="flex min-h-14 items-center rounded-full bg-lime px-7 text-[17px] font-bold"
                >
                  Back to To do
                </Link>
              </>
            ) : (
              <>
                {phase !== "uploading" && (
                  <Link
                    href={home}
                    className="flex min-h-14 items-center rounded-full bg-field px-6 text-[17px] font-semibold hover:bg-[#E6EEFD]"
                  >
                    Cancel
                  </Link>
                )}
                {phase === "done" ? (
                  <button
                    type="button"
                    onClick={() => send()}
                    className="min-h-14 rounded-full bg-lime px-7 text-[17px] font-bold"
                  >
                    Send the rest
                  </button>
                ) : missing ? (
                  <button
                    type="button"
                    disabled
                    className="min-h-14 rounded-full bg-[#DCE2EC] px-7 text-[17px] font-bold text-[#7A8599]"
                  >
                    {missing}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={phase === "uploading"}
                    className="flex min-h-14 items-center gap-3 rounded-full bg-lime py-2 pr-2 pl-7 text-[17px] font-bold disabled:cursor-wait disabled:opacity-80"
                  >
                    {phase === "uploading" ? "Uploading…" : "Upload and send"}
                    <span
                      aria-hidden
                      className="flex size-10 items-center justify-center rounded-full bg-ink text-lime"
                    >
                      →
                    </span>
                  </button>
                )}
              </>
            )}
          </span>
        </div>
      </motion.form>
    </MotionConfig>
  );
}
