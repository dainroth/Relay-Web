import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ago } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MyVideos, type Event, type VideoItem } from "./my-videos";

export const metadata: Metadata = { title: "My videos · Relay" };

type Upload = { state: "uploading" | "processing" | "ready" | "failed"; progress_pct: number };
type VideoRow = {
  id: string;
  title: string;
  status: "pending" | "revisions" | "approved";
  created_by: string;
  review_batches: { title: string };
  video_versions: {
    id: string;
    version_num: number;
    created_at: string;
    video_uploads: Upload | null;
    review_decisions: { decision: "approved" | "revisions"; created_at: string; users: { full_name: string | null } | null }[];
    comments: { users: { full_name: string | null } | null; comment_status_changes: { status: string; changed_at: string }[] }[];
  }[];
};

const latestBy = <T,>(rows: T[], key: (r: T) => string | number) => rows.toSorted((a, b) => (key(a) < key(b) ? 1 : -1))[0];
const first = (name?: string | null) => name?.split(/\s+/)[0] ?? "";
const names = (list: (string | null | undefined)[]) => [...new Set(list.map(first).filter(Boolean))].join(" + ");

export default function VideosPage({ params, searchParams }: PageProps<"/projects/[id]/videos">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading your videos…</p>}>
      <Videos params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Videos({ params, searchParams }: Pick<PageProps<"/projects/[id]/videos">, "params" | "searchParams">) {
  const { id } = await params;
  const { as } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data, error }, { data: members }] = await Promise.all([
    supabase
      .from("videos")
      .select(
        `id, title, status, created_by, review_batches!inner(project_id, title),
         video_versions(id, version_num, created_at, video_uploads(state, progress_pct),
           review_decisions(decision, created_at, users(full_name)),
           comments(users(full_name), comment_status_changes(status, changed_at)))`,
      )
      .eq("review_batches.project_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("user_roles").select("user_id, roles(name), users(full_name)").eq("project_id", id),
  ]);
  if (error) throw error;

  const roster = (members ?? []) as unknown as { user_id: string; roles: { name: string } | null; users: { full_name: string | null } | null }[];
  const realRole = roster.find((m) => m.user_id === user.id)?.roles?.name;
  if (realRole !== "editor" && realRole !== "admin") notFound();
  const reviewers = names(roster.filter((m) => m.roles?.name === "reviewer").map((m) => m.users?.full_name)) || "reviewers";
  // Editors see what they sent; an admin (previewing or not) sees the whole project.
  const mine = (data as unknown as VideoRow[]).filter((v) => realRole === "admin" || v.created_by === user.id);

  const events: (Event & { at: string })[] = [];
  const videos: VideoItem[] = mine.map((v) => {
    const latest = latestBy(v.video_versions, (x) => x.version_num);
    const decision = latest && latestBy(latest.review_decisions, (d) => d.created_at);
    const upload = latest?.video_uploads;
    const base = { id: v.id, title: v.title, version: latest?.version_num ?? 1, versionId: latest?.id ?? "", meta: [v.review_batches.title, ago(latest?.created_at)].filter(Boolean).join(" · ") };

    if (upload?.state === "failed") {
      events.push({ at: latest.created_at, tone: "failed", title: `${v.title} failed`, detail: "Retry it from this list.", videoId: v.id });
      return { ...base, kind: "failed", detail: "Processing stopped. Your file is safe." };
    }
    if (upload?.state === "uploading") return { ...base, kind: "stalled", detail: "The upload stopped before the end. Delete it and upload again." };
    if (upload?.state === "processing") return { ...base, kind: "processing", detail: "Making the 1080p review copy", pct: upload.progress_pct };
    if (v.status === "approved") {
      if (decision) events.push({ at: decision.created_at, tone: "approved", title: `${v.title} approved`, detail: "Nothing more to do.", videoId: v.id });
      return { ...base, kind: "approved", detail: decision?.users?.full_name ? `Approved by ${first(decision.users.full_name)}` : "Approved" };
    }
    if (v.status === "revisions") {
      const isOpen = (c: VideoRow["video_versions"][number]["comments"][number]) => (latestBy(c.comment_status_changes, (s) => s.changed_at)?.status ?? "open") === "open";
      const open = latest.comments.filter(isOpen).length;
      const by = names([decision?.users?.full_name, ...latest.comments.map((c) => c.users?.full_name)]);
      if (decision) events.push({ at: decision.created_at, tone: "notes", title: `${first(decision.users?.full_name) || "A reviewer"} sent ${latest.comments.length === 1 ? "1 note" : `${latest.comments.length} notes`} on ${v.title}`, detail: "Open notes", videoId: v.id });
      return { ...base, kind: "changes", detail: [by, `${open} of ${latest.comments.length} notes open`].filter(Boolean).join(" · "), open };
    }
    return { ...base, kind: "review", detail: `Waiting on ${reviewers}` };
  });

  const order = { changes: 0, failed: 1, stalled: 2, processing: 3, review: 4, approved: 5 };
  return (
    <MyVideos
      projectId={id}
      preview={realRole === "admin" && as === "editor"}
      videos={videos.toSorted((a, b) => order[a.kind] - order[b.kind])}
      events={events.toSorted((a, b) => b.at.localeCompare(a.at)).slice(0, 3)}
    />
  );
}
