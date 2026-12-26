import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { clock } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { NoteStatus } from "../../../note-status";
import { NewVersionForm } from "./new-version-form";

export const metadata: Metadata = { title: "Upload new version · Relay" };

type VideoRow = {
  id: string;
  title: string;
  review_batches: { title: string };
  video_versions: {
    id: string;
    version_num: number;
    review_decisions: { created_at: string; users: { full_name: string | null } | null }[];
    comments: {
      id: string;
      body: string;
      timestamp_ms: number | null;
      users: { full_name: string | null } | null;
      comment_status_changes: { status: NoteStatus; changed_at: string }[];
    }[];
  }[];
};

const latestBy = <T,>(rows: T[], key: (r: T) => string | number) => rows.toSorted((a, b) => (key(a) < key(b) ? 1 : -1))[0];
const first = (name?: string | null) => name?.split(/\s+/)[0] ?? "";

export default function NewVersionPage({ params }: PageProps<"/projects/[id]/videos/[videoId]/upload">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading…</p>}>
      <NewVersion params={params} />
    </Suspense>
  );
}

async function NewVersion({ params }: Pick<PageProps<"/projects/[id]/videos/[videoId]/upload">, "params">) {
  const { id, videoId } = await params;
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !uuid.test(videoId)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS hides videos this person can't see, so a missing row is a 404.
  const [{ data }, { data: members }] = await Promise.all([
    supabase
      .from("videos")
      .select(
        `id, title, review_batches!inner(project_id, title),
         video_versions(id, version_num, review_decisions(created_at, users(full_name)),
           comments(id, body, timestamp_ms, users(full_name), comment_status_changes(status, changed_at)))`,
      )
      .eq("id", videoId)
      .eq("review_batches.project_id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase.from("user_roles").select("user_id, roles(name), users(full_name)").eq("project_id", id),
  ]);
  const video = data as unknown as VideoRow | null;
  const latest = video && latestBy(video.video_versions, (v) => v.version_num);
  if (!video || !latest) notFound();

  const roster = (members ?? []) as unknown as { user_id: string; roles: { name: string } | null; users: { full_name: string | null } | null }[];
  const role = roster.find((m) => m.user_id === user.id)?.roles?.name;
  // Reviewers can't upload; the API refuses them too.
  if (role !== "admin" && role !== "editor") notFound();

  const sentBackBy = first(latestBy(latest.review_decisions, (d) => d.created_at)?.users?.full_name);
  const reviewers = [...new Set(roster.filter((m) => m.roles?.name === "reviewer").map((m) => first(m.users?.full_name)).filter(Boolean))];

  return (
    <NewVersionForm
      projectId={id}
      videoId={video.id}
      title={video.title}
      batch={video.review_batches.title}
      version={latest.version_num}
      sentBackBy={sentBackBy}
      reviewers={reviewers}
      notes={latest.comments
        .toSorted((a, b) => (a.timestamp_ms ?? 1e12) - (b.timestamp_ms ?? 1e12))
        .map((c) => ({
          id: c.id,
          body: c.body,
          time: c.timestamp_ms === null ? null : clock(c.timestamp_ms),
          by: first(c.users?.full_name) || "Reviewer",
          status: latestBy(c.comment_status_changes, (s) => s.changed_at)?.status ?? "open",
        }))}
    />
  );
}
