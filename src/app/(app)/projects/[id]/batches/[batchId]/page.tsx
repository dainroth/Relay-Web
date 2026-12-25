import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { plural } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Rise, Stagger, Swoosh } from "../../../../motion";
import { Thumb } from "../../thumb";

export const metadata: Metadata = { title: "Batch · Relay" };

type Status = "pending" | "revisions" | "approved";
type VideoRow = {
  id: string;
  title: string;
  status: Status;
  position: number;
  deleted_at: string | null;
  video_versions: {
    version_num: number;
    video_uploads: { state: string } | null;
    review_decisions: { decision: string; created_at: string; reviewer_id: string; users: { full_name: string | null } | null }[];
    comments: { comment_status_changes: { status: string; changed_at: string }[] }[];
  }[];
};
type BatchRow = { id: string; title: string; users: { full_name: string | null } | null; videos: VideoRow[] };

const chip: Record<Status, [string, string]> = {
  pending: ["In review", "bg-[#E6EEFD] text-brand-ink"],
  revisions: ["Changes asked", "bg-[#FFE8D6] text-[#9A3F00]"],
  approved: ["Approved", "bg-ink text-lime"],
};
const uuid = /^[0-9a-f-]{36}$/i;
const latest = <T extends { version_num: number }>(vs: T[]) => vs.toSorted((a, b) => b.version_num - a.version_num)[0];
const live = (v: VideoRow) => !v.deleted_at && latest(v.video_versions)?.video_uploads?.state === "ready";

export default function BatchPage({ params, searchParams }: PageProps<"/projects/[id]/batches/[batchId]">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading the batch…</p>}>
      <Batch params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const select = `id, title, users(full_name), videos(id, title, status, position, deleted_at,
  video_versions(version_num, video_uploads(state), review_decisions(decision, created_at, reviewer_id, users(full_name)),
    comments(comment_status_changes(status, changed_at))))`;

// Shown when a reviewer decides the last video in a batch: what they decided, and where to go next.
async function Batch({ params, searchParams }: Pick<PageProps<"/projects/[id]/batches/[batchId]">, "params" | "searchParams">) {
  const { id, batchId } = await params;
  const { as } = await searchParams;
  if (!uuid.test(id) || !uuid.test(batchId)) notFound();
  const q = as === "reviewer" ? "?as=reviewer" : "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS hides batches this person can't see, so a missing row is a 404.
  const [{ data }, { data: others }] = await Promise.all([
    supabase.from("review_batches").select(select).eq("id", batchId).eq("project_id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("review_batches")
      .select("id, title, videos(id, status, position, deleted_at, video_versions(version_num, video_uploads(state)))")
      .eq("project_id", id)
      .neq("id", batchId)
      .is("deleted_at", null)
      .not("sent_for_review_at", "is", null)
      .order("sent_for_review_at", { ascending: false }),
  ]);
  const batch = data as unknown as BatchRow | null;
  if (!batch) notFound();

  const editor = batch.users?.full_name?.split(/\s+/)[0] ?? "The editor";
  const videos = batch.videos.filter((v) => !v.deleted_at).toSorted((a, b) => a.position - b.position);
  const n = (s: Status) => videos.filter((v) => v.status === s).length;
  const left = videos.filter((v) => v.status === "pending" && live(v)).length;

  // Next batch: the newest one that still has a ready video waiting for a decision.
  const next = (others as unknown as { id: string; title: string; videos: VideoRow[] }[] | null)
    ?.map((b) => ({ ...b, open: b.videos.filter((v) => v.status === "pending" && live(v)).toSorted((a, c) => a.position - c.position)[0] }))
    .find((b) => b.open);

  return (
    <Stagger className="mx-auto flex w-full max-w-[1000px] flex-col gap-6">
      <Rise as="section" className="relative flex flex-wrap items-center gap-7 overflow-hidden rounded-[36px] bg-brand px-8 py-10 text-white sm:px-12">
        <Swoosh className="absolute -top-36 -right-24 hidden md:block" />
        <span aria-hidden className="relative flex size-28 flex-none rotate-[-4deg] items-center justify-center rounded-[30px] bg-lime">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5 9-10" />
          </svg>
        </span>
        <div className="relative flex flex-col gap-3">
          <p className="text-lg text-[#EAF1FF]">{batch.title}</p>
          <h1 className="text-5xl leading-none font-extrabold tracking-[-0.035em] sm:text-6xl">{left ? `${plural(left, "video")} left` : "Batch done"}</h1>
          <p className="self-start rounded-full bg-white px-4 py-2 text-lg font-extrabold text-ink">
            {[n("approved") && `${n("approved")} approved`, n("revisions") && `${n("revisions")} sent back`, left && `${left} to review`].filter(Boolean).join(" · ") ||
              "Nothing decided yet"}
          </p>
        </div>
      </Rise>

      <Rise as="section" className="flex flex-col gap-3 rounded-[32px] bg-white p-4 sm:p-6">
        <ul className="flex flex-col gap-3">
          {videos.map((v) => {
            const ver = latest(v.video_versions);
            const decision = ver?.review_decisions.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
            const open = ver?.comments.filter((c) => (c.comment_status_changes.toSorted((a, b) => b.changed_at.localeCompare(a.changed_at))[0]?.status ?? "open") === "open").length ?? 0;
            const by = decision?.reviewer_id === user.id ? "you" : (decision?.users?.full_name?.split(/\s+/)[0] ?? "a reviewer");
            const line =
              v.status === "approved"
                ? `approved by ${by}`
                : v.status === "revisions"
                  ? open
                    ? `${plural(open, "note")} sent to ${editor}`
                    : `sent back by ${by}`
                  : live(v)
                    ? "still to review"
                    : "still processing";
            return (
              <li key={v.id}>
                <Link href={`/projects/${id}/videos/${v.id}${q}`} className="flex items-center gap-4 rounded-[24px] bg-field p-3 pr-4 hover:bg-[#E6EEFD]">
                  <Thumb id={v.id} className="h-16 w-24 rounded-2xl" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-lg font-extrabold">{v.title}</span>
                    <span className="text-[15px] text-muted">
                      v{ver?.version_num ?? 1} · {line}
                    </span>
                  </span>
                  <span className={`flex-none rounded-full px-3 py-1.5 text-sm font-bold ${chip[v.status][1]}`}>{chip[v.status][0]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="px-1 pt-1 leading-normal text-[#3D4555]">
          {editor} gets a Telegram ping for each decision. New versions show up in To review once they’re uploaded.
        </p>
      </Rise>

      <Rise className="flex flex-wrap gap-3">
        {next && (
          <Link
            href={`/projects/${id}/videos/${next.open!.id}${q}`}
            className="flex min-h-15 items-center gap-3 rounded-full bg-lime px-7 text-lg font-extrabold text-ink hover:brightness-95"
          >
            Next batch: {next.title}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        )}
        <Link href={`/projects/${id}${q}`} className="flex min-h-15 items-center rounded-full bg-white px-7 text-lg font-extrabold text-ink hover:bg-[#E6EEFD]">
          Back to To review
        </Link>
      </Rise>
    </Stagger>
  );
}
