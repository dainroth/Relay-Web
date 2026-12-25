import { ago, clock, within } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { EditorTodo, type Cut } from "./editor-todo";

type Upload = { state: "uploading" | "processing" | "ready" | "failed"; progress_pct: number; error: string | null };
type VideoRow = {
  id: string;
  title: string;
  status: "pending" | "revisions" | "approved";
  review_batches: { title: string };
  video_versions: {
    id: string;
    version_num: number;
    video_uploads: Upload | null;
    review_decisions: { created_at: string; message: string | null; users: { full_name: string | null } | null }[];
    comments: {
      id: string;
      body: string;
      timestamp_ms: number | null;
      users: { full_name: string | null } | null;
      comment_status_changes: { status: "open" | "fixed" | "resolved"; changed_at: string }[];
    }[];
  }[];
};

const latestBy = <T,>(rows: T[], key: (r: T) => string | number) => rows.toSorted((a, b) => (key(a) < key(b) ? 1 : -1))[0];
const WEEK = 7 * 86_400_000;

// Editor's home for one project: notes sent back to them, plus their videos in flight.
export async function EditorHome({ projectId, firstName }: { projectId: string; firstName: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("videos")
    .select(
      `id, title, status, review_batches!inner(project_id, title),
       video_versions(id, version_num, video_uploads(state, progress_pct, error),
         review_decisions(created_at, message, users(full_name)),
         comments(id, body, timestamp_ms, users(full_name), comment_status_changes(status, changed_at)))`,
    )
    .eq("review_batches.project_id", projectId)
    .is("deleted_at", null)
    .order("created_at");
  if (error) throw error;

  const videos = (data as unknown as VideoRow[]).map((v) => {
    const latest = latestBy(v.video_versions, (x) => x.version_num);
    return { ...v, latest, decision: latest && latestBy(latest.review_decisions, (d) => d.created_at) };
  });

  const cuts: Cut[] = videos
    .filter((v) => v.status === "revisions" && v.latest)
    .map(({ id, title, latest, decision, review_batches }) => ({
      id,
      title,
      version: latest.version_num,
      sentBack: [review_batches.title, [decision?.users?.full_name && `sent back by ${decision.users.full_name}`, ago(decision?.created_at)].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(" · "),
      message: decision?.message ?? null,
      notes: latest.comments
        .toSorted((a, b) => (a.timestamp_ms ?? 1e12) - (b.timestamp_ms ?? 1e12)) // general notes (no time) last
        .map((c) => ({
          id: c.id,
          time: c.timestamp_ms === null ? null : clock(c.timestamp_ms),
          body: c.body,
          by: c.users?.full_name ?? "Reviewer",
          fixed: (latestBy(c.comment_status_changes, (s) => s.changed_at)?.status ?? "open") !== "open",
        })),
    }));

  const uploads = videos.flatMap((v) => (v.latest?.video_uploads ? [{ videoId: v.id, versionId: v.latest.id, title: v.title, ...v.latest.video_uploads }] : []));

  return (
    <EditorTodo
      projectId={projectId}
      firstName={firstName}
      cuts={cuts}
      // Stalled "uploading" rows (tab closed mid-upload) live on My videos, where they can be deleted.
      processing={uploads.filter((u) => u.state === "processing")}
      failed={uploads.filter((u) => u.state === "failed")}
      waiting={videos.filter((v) => v.status === "pending" && v.latest?.video_uploads?.state === "ready").map((v) => ({ id: v.id, title: v.title }))}
      approvedThisWeek={videos.filter((v) => v.status === "approved" && v.decision && within(v.decision.created_at, WEEK)).length}
    />
  );
}
