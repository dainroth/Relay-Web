import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Progress } from "@/components/ui/progress";
import { callApi } from "@/lib/api";
import { ago } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { RetryButton } from "../../retry-button";
import { Review } from "./review";
import { Watch } from "./watch";

export const metadata: Metadata = { title: "Video · Relay" };

type Status = "pending" | "revisions" | "approved";
type VideoRow = {
  id: string;
  title: string;
  status: Status;
  review_batches: { id: string; project_id: string; title: string; users: { full_name: string | null } | null; videos: { id: string; title: string; status: Status; position: number; deleted_at: string | null }[] };
  video_versions: {
    id: string;
    version_num: number;
    note_to_reviewer: string | null;
    video_uploads: { state: "uploading" | "processing" | "ready" | "failed"; progress_pct: number; error: string | null } | null;
    comments: {
      id: string;
      body: string;
      timestamp_ms: number | null;
      created_at: string;
      author_id: string;
      users: { full_name: string | null } | null;
      comment_status_changes: { status: "open" | "fixed" | "resolved"; changed_at: string; users: { full_name: string | null } | null }[];
      comment_replies: { id: string; body: string; created_at: string; author_id: string; users: { full_name: string | null } | null }[];
    }[];
  }[];
};

const uuid = /^[0-9a-f-]{36}$/i;

export default function VideoPage({ params, searchParams }: PageProps<"/projects/[id]/videos/[videoId]">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading the video…</p>}>
      <Video params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Video({ params, searchParams }: Pick<PageProps<"/projects/[id]/videos/[videoId]">, "params" | "searchParams">) {
  const { id, videoId } = await params;
  const { as } = await searchParams;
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
        `id, title, status, review_batches!inner(id, project_id, title, users(full_name), videos(id, title, status, position, deleted_at)),
         video_versions(id, version_num, note_to_reviewer, video_uploads(state, progress_pct, error),
           comments(id, body, timestamp_ms, created_at, author_id, users(full_name),
             comment_status_changes(status, changed_at, users(full_name)),
             comment_replies(id, body, created_at, author_id, users(full_name))))`,
      )
      .eq("id", videoId)
      .eq("review_batches.project_id", id)
      .maybeSingle(),
    supabase.from("user_roles").select("user_id, roles(name)").eq("project_id", id),
  ]);
  const video = data as unknown as VideoRow | null;
  const latest = video?.video_versions.toSorted((a, b) => b.version_num - a.version_num)[0];
  if (!video || !latest) notFound();

  const roles = new Map((members as unknown as { user_id: string; roles: { name: string } | null }[] | null)?.map((m) => [m.user_id, m.roles?.name]));
  const realRole = roles.get(user.id);
  // No name saved: show their role. No role either: they left the project, and RLS hides their profile.
  const author = (r: { author_id: string; users: { full_name: string | null } | null }) => {
    const role = roles.get(r.author_id);
    return r.users?.full_name ?? (role ? role[0].toUpperCase() + role.slice(1) : "Former member");
  };
  // Editors fix notes; reviewers and admins review. An admin can preview the editor view with ?as=editor.
  const editorView = realRole === "editor" || (realRole === "admin" && as === "editor");

  const upload = latest.video_uploads;
  const playback = upload?.state === "ready" ? await callApi<Playback>(`/api/playback/${latest.id}`, undefined, "GET") : null;

  const notes = latest.comments
    .toSorted((a, b) => (a.timestamp_ms ?? 1e12) - (b.timestamp_ms ?? 1e12)) // whole-video notes (no time) last
    .map((c) => {
      const last = c.comment_status_changes.toSorted((a, b) => b.changed_at.localeCompare(a.changed_at))[0];
      return {
        id: c.id,
        ms: c.timestamp_ms,
        body: c.body,
        by: author(c),
        ago: ago(c.created_at),
        status: last?.status ?? ("open" as const),
        changedBy: last?.users?.full_name ?? null,
        replies: c.comment_replies
          .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
          .map((r) => ({ id: r.id, body: r.body, by: author(r), ago: ago(r.created_at) })),
      };
    });

  const queue = video.review_batches.videos.filter((v) => !v.deleted_at).toSorted((a, b) => a.position - b.position);
  const here = queue.findIndex((v) => v.id === video.id);
  const q = realRole === "admin" && as === "reviewer" ? "?as=reviewer" : ""; // keeps an admin's preview on every link
  const href = (v?: { id: string }) => v && `/projects/${id}/videos/${v.id}${q}`;

  return (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href={`/projects/${id}${editorView && realRole === "admin" ? "?as=editor" : q}`} className="hover:text-ink">
          {editorView ? "My to-do" : video.review_batches.title}
        </Link>
        <span aria-hidden>/</span>
        <span className="flex-1 font-semibold text-ink">{video.title}</span>
        {editorView && video.status === "revisions" && (
          <Link
            href={`/projects/${id}/videos/${video.id}/upload${realRole === "admin" ? "?as=editor" : ""}`}
            className="flex min-h-11 items-center rounded-full bg-brand px-4.5 font-bold text-white hover:bg-brand-ink"
          >
            Upload v{latest.version_num + 1}
          </Link>
        )}
        {!editorView && queue.length > 1 && (
          <span className="flex items-center gap-2">
            <span className="pr-1 text-[13px]">
              Video {here + 1} of {queue.length}
            </span>
            {here > 0 && (
              <Link href={href(queue[here - 1])!} aria-label="Previous video" className="flex size-11 items-center justify-center rounded-full bg-white text-ink">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </Link>
            )}
            {here < queue.length - 1 && (
              <Link href={href(queue[here + 1])!} className="flex min-h-11 items-center gap-2 rounded-full bg-ink px-4.5 font-semibold text-white">
                Next video
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            )}
          </span>
        )}
      </nav>

      {latest.note_to_reviewer && (
        <p className="rounded-[22px] bg-white px-5 py-4 text-[15px] leading-normal">
          <strong>Editor’s note on v{latest.version_num}:</strong> {latest.note_to_reviewer}
        </p>
      )}

      {playback?.data ? (
        editorView ? (
          <Watch key={latest.id} projectId={id} versionId={latest.id} version={latest.version_num} playback={playback.data} notes={notes} />
        ) : (
          <Review
            key={latest.id}
            projectId={id}
            videoId={video.id}
            versionId={latest.id}
            version={latest.version_num}
            status={video.status}
            playback={playback.data}
            notes={notes}
            editor={video.review_batches.users?.full_name?.split(/\s+/)[0] ?? "the editor"}
            doneHref={`/projects/${id}/batches/${video.review_batches.id}${q}`}
            queue={queue.map((v) => ({ id: v.id, title: v.title, status: v.status, href: href(v)! }))}
          />
        )
      ) : (
        <section className="mx-auto flex w-full max-w-[720px] flex-col gap-5 rounded-[36px] bg-white p-8">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em]">
            {video.title} <span className="text-muted">· v{latest.version_num}</span>
          </h1>
          {upload?.state === "failed" ? (
            <div className="flex items-center gap-3 rounded-[20px] bg-[#FFF4EC] p-4">
              <p className="flex-1 text-sm leading-snug">
                <strong>Processing failed.</strong> {upload.error ?? "Try again."}
              </p>
              {realRole !== "reviewer" && <RetryButton projectId={id} versionId={latest.id} />}
            </div>
          ) : playback?.error ? (
            <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
              {playback.error}
            </p>
          ) : (
            <>
              <Progress value={upload?.progress_pct ?? 0} aria-label="Review copy" className="gap-2">
                <span className="flex w-full justify-between text-sm">
                  <span className="font-semibold">{upload?.state === "uploading" ? "Uploading" : "Making the review copy"}</span>
                  <span className="text-muted tabular-nums">{upload?.progress_pct ?? 0}%</span>
                </span>
              </Progress>
              <p className="text-muted">It plays here once the lighter 1080p copy is ready. Refresh in a minute.</p>
            </>
          )}
        </section>
      )}
    </>
  );
}

export type Playback = { proxyUrl: string; thumbUrl: string | null; subtitles: { lang: string; url: string }[] };
