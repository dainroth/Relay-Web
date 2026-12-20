import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { Rise, Stagger, Swoosh } from "../../motion";
import { EditorHome } from "./editor-home";
import { RetryButton } from "./retry-button";
import { ReviewerHome } from "./reviewer-home";

export const metadata: Metadata = { title: "Admin overview · Relay" };

type Upload = { state: "uploading" | "processing" | "ready" | "failed"; progress_pct: number; error: string | null };
type ProjectRow = {
  id: string;
  name: string;
  color: string;
  project_telegram_settings: { chat_id: string } | null;
  user_roles: {
    user_id: string;
    roles: { name: string } | null;
    users: { full_name: string | null; email: string | null; telegram_username: string | null } | null;
  }[];
  review_batches: {
    videos: {
      title: string;
      status: "pending" | "revisions" | "approved";
      video_versions: {
        id: string;
        version_num: number;
        video_uploads: Upload | null;
        video_files: { kind: "original" | "review_copy" | "thumbnail"; size_bytes: number | null }[];
      }[];
    }[];
  }[];
  notifications: {
    id: string;
    payload: Record<string, unknown>;
    notification_types: { message_template: string } | null;
    notification_deliveries: { status: "pending" | "sent" | "failed"; created_at: string }[];
  }[];
};

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const seenLately = (iso?: string) => !!iso && Date.now() - Date.parse(iso) < 2 * 60_000;
const pill = "shrink-0 rounded-full px-2.5 py-1 text-xs font-bold";
const card = "flex flex-col gap-3.5 rounded-[30px] bg-white p-[22px]";

export default function AdminPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading the overview…</p>}>
      <Overview params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ params, searchParams }: Pick<PageProps<"/projects/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const { as } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS limits jobs, notifications and Telegram settings to this project's admins.
  const [project, workers, projects] = await Promise.all([
    supabase
      .from("projects")
      .select(
        `id, name, color, project_telegram_settings(chat_id),
         user_roles(user_id, roles(name), users(full_name, email, telegram_username)),
         review_batches(videos(title, status, video_versions(id, version_num, video_uploads(state, progress_pct, error), video_files(kind, size_bytes)))),
         notifications(id, payload, notification_types(message_template), notification_deliveries(status, created_at))`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "notifications", ascending: false })
      .limit(5, { referencedTable: "notifications" })
      .maybeSingle(),
    supabase.from("converter_status").select("last_seen_at").order("last_seen_at", { ascending: false }).limit(1),
    supabase.from("projects").select("id, name, color, project_telegram_settings(chat_id), user_roles(user_id, roles(name))").order("created_at"),
  ]);
  if (project.error) throw project.error;
  if (!project.data) notFound();
  const p = project.data as unknown as ProjectRow;

  const realRole = p.user_roles.find((r) => r.user_id === user.id)?.roles?.name;
  // ?as= lets an admin preview other roles' screens; ignored for everyone else.
  const role = realRole === "admin" && (as === "editor" || as === "reviewer") ? as : realRole;
  // The lime bar from the design: shown while an admin previews another role.
  const adminBar = role !== realRole && (
    <div className="flex flex-wrap items-center gap-3 rounded-full bg-lime py-2 pr-2 pl-5">
      <span className="flex-[1_1_320px] text-sm font-semibold">
        <strong>Admin view.</strong> You’re seeing {p.name} the way {role}s do. Anything you click here is done as you.
      </span>
      <Link href={`/projects/${p.id}`} className="flex min-h-10 items-center rounded-full bg-ink px-4 text-[13px] font-extrabold text-white">
        Back to Admin
      </Link>
    </div>
  );

  const firstName = ((user.user_metadata.full_name as string | undefined) ?? "").split(/\s+/)[0];
  if (role !== "admin") {
    return (
      <>
        {adminBar}
        {role === "editor" ? (
          <EditorHome projectId={p.id} firstName={firstName} />
        ) : (
          <ReviewerHome projectId={p.id} projectName={p.name} firstName={firstName} />
        )}
      </>
    );
  }

  const videos = p.review_batches.flatMap((b) => b.videos);
  const versions = videos.flatMap((v) => v.video_versions.map((vv) => ({ ...vv, title: v.title })));
  const queue = versions.filter((v) => v.video_uploads && v.video_uploads.state !== "ready");
  const failed = queue.filter((v) => v.video_uploads?.state === "failed");
  const openBatches = p.review_batches.filter((b) => b.videos.some((v) => v.status !== "approved")).length;
  const noTelegram = p.user_roles.filter((r) => !r.users?.telegram_username);
  const workerOnline = seenLately(workers.data?.[0]?.last_seen_at);

  const bytes = { original: 0, review_copy: 0, thumbnail: 0 };
  for (const v of versions) for (const f of v.video_files) bytes[f.kind] += f.size_bytes ?? 0;
  const used = bytes.original + bytes.review_copy + bytes.thumbnail;

  const todo = [
    failed.length > 0 && `${plural(failed.length, "video")} failed to process.`,
    noTelegram.length > 0 && `${plural(noTelegram.length, "person", "people")} ${noTelegram.length === 1 ? "has" : "have"} no Telegram username.`,
    !p.project_telegram_settings && "No Telegram group is connected yet.",
  ].filter(Boolean);

  return (
    <>
      <section className="relative flex flex-wrap items-center gap-7 overflow-hidden rounded-[36px] bg-brand px-8 py-10 text-white sm:px-11">
        <Swoosh className="absolute -right-16 -bottom-30" />
        <div className="relative flex flex-[1_1_400px] flex-col gap-3.5">
          <p className="text-[15px] text-[#EAF1FF]">{p.name} · admin overview</p>
          <h1 className="text-5xl leading-[1.04] font-extrabold tracking-[-0.035em]">
            {todo.length ? `${plural(todo.length, "thing")} ${todo.length === 1 ? "needs" : "need"} an admin` : "All running"}
          </h1>
          <p className="max-w-[440px] leading-normal text-[#EAF1FF]">{todo.length ? todo.join(" ") : "Nothing needs you right now."}</p>
        </div>
        <Stagger delay={0.15} className="relative grid flex-[1_1_520px] grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          <Stat label="Open batches" value={openBatches} note={plural(videos.length, "video")} />
          <Stat
            label="Processing now"
            value={queue.length - failed.length}
            note={failed.length ? `${failed.length} failed` : "none failed"}
            noteClass={failed.length ? "text-[#9A3F00]" : undefined}
          />
          <Stat
            label="Members"
            value={p.user_roles.length}
            note={noTelegram.length ? `${noTelegram.length} without a Telegram username` : "all on Telegram"}
            lime
          />
        </Stagger>
      </section>

      <Stagger delay={0.3} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] items-start gap-5">
        <Rise as="section" className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-extrabold tracking-tight">Processing queue</h2>
            <span className={`${pill} ${workerOnline ? "bg-[#E4F9B5] text-[#3A5A00]" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
              {workerOnline ? "Worker online" : "Worker offline"}
            </span>
          </div>
          {failed.map((v) => (
            <div key={v.id} className="flex items-center gap-3 rounded-[18px] bg-[#FFF4EC] px-3.5 py-3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9A3F00" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              <span className="flex-1 text-sm leading-snug">
                <strong>
                  {v.title} · v{v.version_num}
                </strong>{" "}
                · {v.video_uploads?.error ?? "Failed to process"}
              </span>
              <RetryButton projectId={p.id} versionId={v.id} />
            </div>
          ))}
          <ul>
            {queue
              .filter((v) => v.video_uploads?.state !== "failed")
              .map((v) => (
                <li key={v.id} className="flex items-center gap-3 border-t border-[#ECEEF3] px-0.5 py-3">
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-sm font-semibold">
                      {v.title} · v{v.version_num}
                    </span>
                    <span className="text-xs text-muted">
                      {v.video_uploads?.state === "uploading" ? "Waiting for upload to finish" : `1080p copy · ${v.video_uploads?.progress_pct}%`}
                    </span>
                  </span>
                  <span className={`${pill} bg-[#F1F1F4] text-[#4A4F5C] capitalize`}>{v.video_uploads?.state}</span>
                </li>
              ))}
          </ul>
          {queue.length === 0 && <p className="text-sm text-muted">Nothing uploading or processing.</p>}
        </Rise>

        <Rise as="section" className={card}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-[22px] font-extrabold tracking-tight">Storage</h2>
            <span className="text-sm font-bold">{size(used)} used</span>
          </div>
          {used > 0 ? (
            <>
              <div role="img" aria-label="Storage by file type" className="flex h-3.5 gap-[3px] overflow-hidden rounded-full">
                <span className="bg-brand" style={{ flex: bytes.original }} />
                <span className="bg-lime" style={{ flex: bytes.review_copy }} />
                <span className="bg-[#DCE2EC]" style={{ flex: bytes.thumbnail }} />
              </div>
              <div className="flex flex-wrap gap-3.5 text-[13px]">
                <Legend color="bg-brand" label="4K masters" value={size(bytes.original)} />
                <Legend color="bg-lime" label="Review copies" value={size(bytes.review_copy)} />
                <Legend color="bg-[#DCE2EC]" label="Subtitles, thumbnails" value={size(bytes.thumbnail)} />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No files uploaded yet.</p>
          )}
        </Rise>

        <Rise as="section" className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-extrabold tracking-tight">Telegram messages</h2>
            <Link href={`/projects/${p.id}/team#telegram`} className="text-sm font-semibold text-brand hover:text-brand-ink">
              Settings
            </Link>
          </div>
          <ul>
            {p.notifications.map((n) => {
              const status = n.notification_deliveries.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0]?.status;
              const text = (n.notification_types?.message_template ?? "").replace(/\{\{(\w+)\}\}/g, (_, k) => String(n.payload[k] ?? "…"));
              return (
                <li key={n.id} className="flex items-center gap-3 border-t border-[#ECEEF3] px-0.5 py-3">
                  <span className="flex-1 text-sm">{text}</span>
                  <span
                    className={`${pill} ${
                      status === "sent" ? "bg-[#E4F9B5] text-[#3A5A00]" : status === "failed" ? "bg-[#FFE8D6] text-[#9A3F00]" : "bg-[#F1F1F4] text-[#4A4F5C]"
                    }`}
                  >
                    {status === "sent" ? "Sent" : status === "failed" ? "Failed" : status === "pending" ? "Waiting" : "Not sent"}
                  </span>
                </li>
              );
            })}
            {noTelegram.map((r) => (
              <li key={r.user_id} className="flex items-center gap-3 border-t border-[#ECEEF3] px-0.5 py-3 text-sm">
                <span className="flex-1">
                  <strong>{r.users?.full_name ?? r.users?.email ?? "Someone"}</strong> has no Telegram username: won’t be @mentioned
                </span>
                <Link
                  href={`/projects/${p.id}/team`}
                  className="flex min-h-9 flex-none items-center rounded-full bg-[#FFE8D6] px-3 text-[13px] font-bold text-[#9A3F00]"
                >
                  Add username
                </Link>
              </li>
            ))}
          </ul>
          {p.notifications.length === 0 && noTelegram.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
        </Rise>

        <Rise as="section" className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-extrabold tracking-tight">Projects</h2>
            <Link href="/projects/new" className="flex min-h-10 items-center rounded-full bg-brand px-4 text-sm font-bold text-white">
              New project
            </Link>
          </div>
          <ul className="flex flex-col gap-2">
            {(projects.data ?? []).map((x) => {
              const members = x.user_roles as unknown as { user_id: string; roles: { name: string } | null }[];
              // Telegram settings are admin-only under RLS, so only show the pill where this person is admin.
              const isAdmin = members.find((m) => m.user_id === user.id)?.roles?.name === "admin";
              return (
                <li key={x.id}>
                  <Link href={`/projects/${x.id}`} className="flex items-center gap-3 rounded-[18px] bg-field px-3.5 py-3 hover:bg-[#E6EEFD]">
                    <span aria-hidden className="size-9 shrink-0 rounded-xl" style={{ background: x.color }} />
                    <span className="flex flex-1 flex-col gap-0.5">
                      <span className="text-sm font-bold">{x.name}</span>
                      <span className="text-xs text-muted">
                        {plural(members.length, "member")}
                        {x.id === p.id && " · this project"}
                      </span>
                    </span>
                    {isAdmin && (
                      <span className={`${pill} ${x.project_telegram_settings ? "bg-[#E4F9B5] text-[#3A5A00]" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
                        {x.project_telegram_settings ? "Group on" : "No group"}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Rise>
      </Stagger>
    </>
  );
}

function Stat({ label, value, note, noteClass, lime }: { label: string; value: number; note: string; noteClass?: string; lime?: boolean }) {
  return (
    <Rise className={`flex flex-col gap-2 rounded-3xl p-[18px] text-ink ${lime ? "bg-lime" : "bg-white"}`}>
      <span className={`text-[13px] font-semibold ${lime ? "" : "text-muted"}`}>{label}</span>
      <span className="text-[40px] leading-none font-extrabold tracking-[-0.04em]">{value}</span>
      <span className={`text-xs ${noteClass ?? (lime ? "" : "text-muted")}`}>{note}</span>
    </Rise>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`size-2.5 rounded-[3px] ${color}`} />
      {label} · <strong>{value}</strong>
    </span>
  );
}
