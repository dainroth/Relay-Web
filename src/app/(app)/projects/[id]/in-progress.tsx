import Link from "next/link";
import { lasted, plural } from "@/lib/format";

export type InProgress = { id: string; title: string; version: number; label: string; tone: string; waitingOn: string; since: string };

const SHOWN = 6;

// Admin overview: every video that isn't approved yet, longest wait first.
export function VideosInProgress({ projectId, videos }: { projectId: string; videos: InProgress[] }) {
  const sorted = videos.toSorted((a, b) => Date.parse(a.since) - Date.parse(b.since));
  const list = (items: InProgress[]) => (
    <ul>
      {items.map((v) => (
        <li key={v.id} className="border-t border-[#ECEEF3]">
          <Link href={`/projects/${projectId}/videos/${v.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl px-0.5 py-3 hover:bg-field">
            <span className="min-w-0 flex-[1_1_220px] truncate text-sm font-semibold">
              {v.title} · v{v.version}
            </span>
            <span className="flex w-36">
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${v.tone}`}>{v.label}</span>
            </span>
            <span className="min-w-0 flex-[1_1_180px] text-[13px] text-muted">
              Waiting on <strong className="text-ink">{v.waitingOn}</strong> · {lasted(v.since)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-extrabold tracking-tight">Videos in progress</h2>
        <span className="text-sm font-bold">{videos.length}</span>
      </div>
      {videos.length === 0 && <p className="text-sm text-muted">Every video is approved. New ones show up here.</p>}
      {list(sorted.slice(0, SHOWN))}
      {sorted.length > SHOWN && (
        <details>
          <summary className="min-h-10 cursor-pointer text-sm font-bold text-brand-ink">Show {plural(sorted.length - SHOWN, "more video")}</summary>
          {list(sorted.slice(SHOWN))}
        </details>
      )}
    </>
  );
}
