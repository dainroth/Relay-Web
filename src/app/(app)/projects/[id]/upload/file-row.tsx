"use client";

import { motion } from "framer-motion";
import type { InitVideo } from "../../../actions";
import { Thumb } from "../thumb";

// Must match @relay/shared (UPLOAD_PART_SIZE_BYTES, MAX_UPLOAD_BYTES, VIDEO_MIME_TYPES): the API's part URLs assume this size.
export const PART = 16 * 1024 * 1024;
const MAX = 5 * 1024 * 1024 * 1024;
export const TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/mpeg", "video/x-msvideo"];
export const FORMATS = "MP4, MOV, WebM, MKV, MPEG or AVI";

export type Row = {
  key: string;
  file: File;
  state: "waiting" | "invalid" | "uploading" | "failed" | "processing" | "ready" | "broken";
  pct: number; // upload progress
  copyPct?: number; // 1080p review copy progress
  eta?: string;
  problem?: string;
  hint?: string;
  subs: File[];
  version?: InitVideo;
};

export const gb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

export function newRow(file: File): Row {
  const base = { key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file, pct: 0, subs: [] };
  if (!TYPES.includes(file.type)) return { ...base, state: "invalid", problem: `Wrong file type: only ${FORMATS}`, hint: "Export the video first, then drop the video file here" };
  if (file.size > MAX) return { ...base, state: "invalid", problem: "Too big: max 5 GB per file", hint: "Export a smaller master and drop it again" };
  return { ...base, state: "waiting" };
}

// Start when an upload starts; call with the % done to get "about 3 min left", from how long the parts so far took.
export function timeLeft() {
  const startedAt = Date.now();
  return (pct: number) => {
    if (pct <= 0) return undefined;
    const sec = ((Date.now() - startedAt) / 1000) * ((100 - pct) / pct);
    return sec < 60 ? "less than a minute left" : `about ${Math.round(sec / 60)} min left`;
  };
}

// Sends one file to storage part by part and returns the ETags the API needs to finish it.
export async function sendParts(file: File, v: InitVideo, onPct: (pct: number) => void) {
  const parts = [];
  for (let i = 0; i < v.partUrls.length; i++) {
    const res = await fetch(v.partUrls[i], { method: "PUT", body: file.slice(i * PART, (i + 1) * PART) }).catch(() => null);
    if (!res) throw new Error("The connection dropped and didn’t come back");
    const etag = res.headers.get("etag");
    if (!res.ok) throw new Error(`Storage refused the upload (${res.status}). Try again.`);
    if (!etag) throw new Error("Storage hid the ETag header: add ETag to ExposeHeaders in the bucket’s CORS rules.");
    parts.push({ partNumber: i + 1, etag });
    onPct(Math.round(((i + 1) / v.partUrls.length) * 100));
  }
  return parts;
}

const pill = "flex-none rounded-full px-2.5 py-1 text-[13px] font-bold";
const status: Partial<Record<Row["state"], [string, string]>> = {
  uploading: ["Uploading", "bg-[#F1F1F4] text-[#4A4F5C]"],
  processing: ["Processing", "bg-[#F1F1F4] text-[#4A4F5C]"],
  ready: ["Ready", "bg-[#E4F9B5] text-[#3A5A00]"],
};

export function FileRow({ row, onRemove, onRetry, subtitles }: { row: Row; onRemove?: () => void; onRetry?: () => void; subtitles?: React.ReactNode }) {
  const bad = row.state === "invalid" || row.state === "failed" || row.state === "broken";
  const [label, tone] = status[row.state] ?? [];
  const bar = row.state === "uploading" ? row.pct : row.state === "processing" || row.state === "ready" ? 100 : null;
  const detail =
    row.state === "uploading"
      ? `${gb((row.file.size * row.pct) / 100)} of ${gb(row.file.size)}${row.eta ? ` · ${row.eta}` : ""}`
      : row.state === "processing"
        ? `${gb(row.file.size)} uploaded · review copy ${row.copyPct ?? 0}%`
        : row.state === "ready"
          ? `${gb(row.file.size)} uploaded · review copy ready`
          : gb(row.file.size);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24 }}
      className={`flex items-center gap-4 rounded-[24px] border-2 p-3.5 ${bad ? "border-[#F5B5B0] bg-[#FFF6F5]" : "border-[#ECEEF3]"}`}
    >
      <Thumb id={row.key} className="size-16 rounded-[18px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-[17px] font-bold">{row.file.name}</span>
          {label && (
            <span className={`${pill} ${tone}`}>
              {label}
              {row.state === "uploading" && ` ${row.pct}%`}
            </span>
          )}
        </div>
        {bad ? (
          <>
            <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#B42318]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              {row.problem}
            </span>
            {row.hint && <span className="text-sm text-muted">{row.hint}</span>}
          </>
        ) : (
          <>
            {bar !== null && (
              <div role="progressbar" aria-label={`${row.file.name} upload`} aria-valuenow={bar} className="h-2 overflow-hidden rounded-full bg-[#ECEEF3]">
                <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${bar}%` }} transition={{ duration: 0.5 }} />
              </div>
            )}
            <span className="text-sm text-muted">{detail}</span>
          </>
        )}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="min-h-11 flex-none rounded-full bg-ink px-5 text-sm font-bold text-white">
          Retry
        </button>
      )}
      {subtitles}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${row.file.name}`}
          className="flex size-10 flex-none items-center justify-center rounded-full bg-field text-muted hover:text-ink"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </motion.li>
  );
}

// Polls the 1080p copy progress of these versions until every one is ready or failed.
export async function watchCopies(
  versionIds: string[],
  poll: (ids: string[]) => Promise<{ version_id: string; state: string; progress_pct: number; error: string | null }[]>,
  onUpdate: (u: { version_id: string; state: string; progress_pct: number; error: string | null }) => void,
  stopped: () => boolean,
) {
  let left = versionIds;
  while (left.length && !stopped()) {
    await new Promise((r) => setTimeout(r, 4000));
    const rows = await poll(left).catch(() => []);
    rows.forEach(onUpdate);
    left = left.filter((id) => !rows.some((r) => r.version_id === id && (r.state === "ready" || r.state === "failed")));
  }
}
