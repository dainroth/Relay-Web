import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { within } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ApprovedList, type Row } from "./approved-list";

export const metadata: Metadata = { title: "Approved · Relay" };

type VideoRow = {
  id: string;
  title: string;
  review_batches: { title: string };
  video_versions: { version_num: number; review_decisions: { decision: string; created_at: string; users: { full_name: string | null } | null }[] }[];
};

const DAY = 86_400_000;
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

// "Today, 11:34", "Yesterday", "Mon", "12 Dec". Server clock; call only at request time.
function when(iso: string) {
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / DAY);
  return days === 0 ? `Today, ${time.format(d)}` : days === 1 ? "Yesterday" : days < 7 ? weekday.format(d) : date.format(d);
}

export default function ApprovedPage({ params, searchParams }: PageProps<"/projects/[id]/approved">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading approved videos…</p>}>
      <Approved params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Approved({ params, searchParams }: Pick<PageProps<"/projects/[id]/approved">, "params" | "searchParams">) {
  const { id } = await params;
  const { as } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data, error }, { data: project }] = await Promise.all([
    supabase
      .from("videos")
      .select("id, title, review_batches!inner(project_id, title), video_versions(version_num, review_decisions(decision, created_at, users(full_name)))")
      .eq("review_batches.project_id", id)
      .eq("status", "approved")
      .is("deleted_at", null),
    supabase.from("projects").select("name").eq("id", id).maybeSingle(),
  ]);
  if (error) throw error;
  if (!project) notFound(); // RLS: not a member

  const rows: (Row & { at: string })[] = (data as unknown as VideoRow[]).flatMap((v) => {
    const latest = v.video_versions.toSorted((a, b) => b.version_num - a.version_num)[0];
    const d = latest?.review_decisions.filter((x) => x.decision === "approved").toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (!latest || !d) return [];
    return [
      {
        id: v.id,
        title: v.title,
        batch: v.review_batches.title,
        version: latest.version_num,
        by: d.users?.full_name?.split(/\s+/)[0] ?? "a reviewer",
        when: when(d.created_at),
        thisWeek: within(d.created_at, 7 * DAY),
        at: d.created_at,
      },
    ];
  });

  return (
    <ApprovedList
      projectId={id}
      projectName={project.name as string}
      q={as === "reviewer" ? "?as=reviewer" : ""}
      rows={rows.toSorted((a, b) => b.at.localeCompare(a.at))}
    />
  );
}
