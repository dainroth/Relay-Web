import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { JoinForm } from "./join-form";

type ProjectRow = {
  id: string;
  name: string;
  color: string;
  user_roles: { user_id: string; roles: { name: string } | null }[];
  review_batches: { videos: { status: "pending" | "revisions" | "approved" }[] }[];
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading your projects…</p>}>
      <Projects />
    </Suspense>
  );
}

async function Projects() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS returns only this person's projects, and only batches their role may see.
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, color, user_roles(user_id, roles(name)), review_batches(videos(status))")
    .order("created_at");
  if (error) throw error;
  const projects = data as unknown as ProjectRow[];

  if (projects.length === 0) return <NoProject email={user.email ?? "your email"} />;

  const firstName = ((user.user_metadata.full_name as string | undefined) ?? "").split(/\s+/)[0];

  return (
    <>
      <section className="relative overflow-hidden rounded-[36px] bg-brand px-8 py-12 text-white sm:px-14">
        <svg width="520" height="320" viewBox="0 0 520 320" fill="none" aria-hidden className="absolute -right-16 -bottom-20">
          <path d="M20 260 C 140 120, 260 340, 380 160 S 520 60, 560 120" stroke="#C5F23A" strokeWidth="56" strokeLinecap="round" />
        </svg>
        <div className="relative flex max-w-[640px] flex-col gap-3">
          {firstName && <p className="text-lg">Hi {firstName}</p>}
          <h1 className="text-5xl font-extrabold tracking-[-0.035em] sm:text-[64px]">Pick a project</h1>
          <p className="text-lg leading-normal text-[#EAF1FF]">You’re in {plural(projects.length, "project")}.</p>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {projects.map((p) => {
          const videos = p.review_batches.flatMap((b) => b.videos);
          const open = p.review_batches.filter((b) => b.videos.some((v) => v.status !== "approved")).length;
          const inReview = videos.filter((v) => v.status === "pending").length;
          const changes = videos.filter((v) => v.status === "revisions").length;
          const role = p.user_roles.find((r) => r.user_id === user.id)?.roles?.name ?? "member";
          const Role = role[0].toUpperCase() + role.slice(1);

          return (
            <article key={p.id} className="flex flex-col gap-5 rounded-[32px] bg-white p-6">
              <div className="flex items-center gap-4">
                <span aria-hidden className="size-16 shrink-0 -rotate-3 rounded-2xl" style={{ background: p.color }} />
                <div className="min-w-0">
                  <h2 className="truncate text-[26px] font-extrabold tracking-tight">{p.name}</h2>
                  <p className="text-muted">
                    {plural(p.user_roles.length, "member")} · you’re {/^[ae]/i.test(role) ? "an" : "a"} {Role}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-[15px] font-semibold">
                <span className="rounded-full bg-field px-4 py-2">{plural(open, "open batch")}</span>
                {inReview > 0 && <span className="rounded-full bg-[#E6EEFD] px-4 py-2 text-brand-ink">{inReview} In review</span>}
                {changes > 0 && <span className="rounded-full bg-[#FFE8D6] px-4 py-2 text-[#9A3F00]">{changes} Changes asked</span>}
              </div>
              <Link
                href={`/projects/${p.id}`}
                className="mt-auto flex min-h-14 items-center justify-between rounded-full bg-field pr-2 pl-6 text-lg font-extrabold hover:bg-lime"
              >
                Open project <span className="sr-only">{p.name}</span>
                <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-ink text-white">
                  →
                </span>
              </Link>
            </article>
          );
        })}

        <Link
          href="/projects/new"
          className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-[32px] border-2 border-dashed border-[#9DB9F3] bg-[#F7F9FD] p-6 text-center hover:bg-white"
        >
          <span aria-hidden className="flex size-16 items-center justify-center rounded-2xl bg-lime text-4xl">
            +
          </span>
          <span className="text-2xl font-extrabold">New project</span>
          <span className="text-muted">You’ll be its admin</span>
        </Link>
      </div>

      <p className="text-center text-muted">Missing a project? Ask an admin to add you.</p>
    </>
  );
}

function NoProject({ email }: { email: string }) {
  return (
    <section className="mx-auto flex w-full max-w-[720px] flex-col gap-6 rounded-[40px] bg-white p-8 sm:p-12">
      <span aria-hidden className="flex size-20 -rotate-6 items-center justify-center rounded-3xl bg-[#E6EEFD] text-brand">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M4 7l8 6 8-6" />
        </svg>
      </span>
      <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">You’re not in a project yet</h1>
      <p className="text-lg leading-relaxed text-[#3D4555]">
        Ask your admin for an invite link, or ask them to invite <strong className="text-ink">{email}</strong>. The project shows up here as soon as they do.
      </p>

      <div className="flex flex-col gap-3 rounded-[28px] bg-[#EEF3FB] p-5">
        <h2 className="font-bold">Got an invite link?</h2>
        <JoinForm />
        <p id="invite-hint" className="text-sm text-muted">
          Links shared in Telegram open Relay, then you join in one tap.
        </p>
      </div>

      <div aria-hidden className="flex items-center gap-4 text-muted">
        <span className="h-px flex-1 bg-[#DDE3EE]" />
        or
        <span className="h-px flex-1 bg-[#DDE3EE]" />
      </div>

      <Link href="/projects/new" className="flex items-center gap-4 rounded-[28px] bg-field p-5 hover:bg-[#E6EEFD]">
        <span aria-hidden className="flex size-14 items-center justify-center rounded-2xl bg-brand text-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <span className="flex flex-col">
          <span className="text-xl font-extrabold">Create my own project</span>
          <span className="text-muted">You’ll be its admin</span>
        </span>
      </Link>
    </section>
  );
}
