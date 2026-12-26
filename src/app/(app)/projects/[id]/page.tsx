import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { callApi } from "@/lib/api";
import { ago, plural, within } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Rise, Stagger, Swoosh } from "../../motion";
import { telegramLabel, telegramStyle, type TelegramStatuses } from "../../telegram-status";
import { EditorHome } from "./editor-home";
import { VideosInProgress, type InProgress } from "./in-progress";
import { RetryButton } from "./retry-button";
import { ReviewerHome } from "./reviewer-home";
import { canRetry, messageState, messageTitle, type Delivery } from "./telegram-messages";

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
    id: string;
    created_by: string;
    sent_for_review_at: string | null;
    videos: {
      id: string;
      title: string;
      status: "pending" | "revisions" | "approved";
      video_versions: {
        id: string;
        version_num: number;
        created_at: string;
        review_decisions: { created_at: string }[];
        video_uploads: Upload | null;
        video_files: { kind: "original" | "review_copy" | "thumbnail"; size_bytes: number | null }[];
      }[];
    }[];
  }[];
  notifications: {
    id: string;
    created_at: string;
    batch_id: string | null;
    payload: Record<string, unknown>;
    notification_types: { name: string } | null;
    notification_deliveries: Delivery[];
  }[];
};

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const seenLately = (iso?: string) => !!iso && within(iso, 2 * 60_000);
const stuck = (sendAfter: string) => !within(sendAfter, 10 * 60_000); // same limit as the Telegram status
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
         review_batches(id, created_by, sent_for_review_at, videos(id, title, status, video_versions(id, version_num, created_at, review_decisions(created_at), video_uploads(state, progress_pct, error), video_files(kind, size_bytes)))),
         notifications(id, created_at, batch_id, payload, notification_types(name), notification_deliveries(status, error, created_at, send_after))`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "notifications", ascending: false })
      .limit(5, { referencedTable: "notifications" })
      .maybeSingle(),
    supabase.from("converter_status").select("last_seen_at").order("last_seen_at", { ascending: false }).limit(1),
    supabase.from("projects").select("id, name, color, user_roles(user_id, roles(name))").order("created_at"),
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
          <ReviewerHome projectId={p.id} projectName={p.name} />
        )}
      </>
    );
  }

  // Comment messages don't store who wrote them, so look the authors up.
  const commented = p.notifications.filter((n) => n.notification_types?.name === "new_comment");
  const authors = commented.length ? await commentAuthors(supabase, commented) : [];
  const { data: telegram } = await callApi<TelegramStatuses>("/api/telegram/status", undefined, "GET");
  const person = (userId?: string) => {
    const member = p.user_roles.find((r) => r.user_id === userId);
    const role = member?.roles?.name ?? "member";
    return member ? member.users?.full_name || role[0].toUpperCase() + role.slice(1) : "Former member";
  };
  const sentBy = (n: ProjectRow["notifications"][number]) => {
    const type = n.notification_types?.name;
    if (type === "batch_ready") return person(p.review_batches.find((b) => b.id === n.batch_id)?.created_by);
    if (type !== "new_comment") return String(n.payload.reviewerName ?? "Reviewer");
    // The message starts with the comment made at the same moment and counts the ones after it.
    const from = authors.filter((a) => a.versionId === n.payload.versionId && Date.parse(a.at) >= Date.parse(n.created_at)).slice(0, Number(n.payload.count ?? 1));
    return [...new Set(from.map((a) => person(a.userId)))].join(", ");
  };
  const reviewers = p.user_roles.filter((r) => r.roles?.name === "reviewer");
  const inProgress = p.review_batches.flatMap((b) =>
    b.videos.flatMap((v): InProgress[] => {
      const latest = v.video_versions.toSorted((x, y) => y.version_num - x.version_num)[0];
      if (v.status === "approved" || !latest) return [];
      const base = { id: v.id, title: v.title, version: latest.version_num, since: latest.created_at };
      const editor = person(b.created_by);
      const grey = "bg-[#F1F1F4] text-[#4A4F5C]";
      const orange = "bg-[#FFE8D6] text-[#9A3F00]";
      const state = latest.video_uploads?.state;
      if (state === "failed") return [{ ...base, label: "Failed", tone: orange, waitingOn: "an admin or editor to retry" }];
      if (state === "processing") return [{ ...base, label: "Processing", tone: grey, waitingOn: "the video worker" }];
      if (state !== "ready") return [{ ...base, label: "Uploading", tone: grey, waitingOn: editor }];
      if (v.status === "revisions") {
        const asked = latest.review_decisions.map((d) => d.created_at).sort().at(-1);
        return [{ ...base, label: "Changes asked", tone: orange, waitingOn: editor, since: asked ?? base.since }];
      }
      if (!b.sent_for_review_at) return [{ ...base, label: "Not sent yet", tone: grey, waitingOn: editor }];
      const since = Date.parse(b.sent_for_review_at) > Date.parse(base.since) ? b.sent_for_review_at : base.since;
      const waitingOn = reviewers.length === 1 ? person(reviewers[0].user_id) : reviewers.length ? "a reviewer" : "an admin (no reviewers yet)";
      return [{ ...base, label: "In review", tone: "bg-[#E6EEFD] text-brand-ink", waitingOn, since }];
    }),
  );
  const videos = p.review_batches.flatMap((b) => b.videos);
  const versions = videos.flatMap((v) => v.video_versions.map((vv) => ({ ...vv, title: v.title })));
  const queue = versions.filter((v) => v.video_uploads && v.video_uploads.state !== "ready");
  const failed = queue.filter((v) => v.video_uploads?.state === "failed");
  const openBatches = p.review_batches.filter((b) => b.videos.some((v) => v.status !== "approved")).length;
  const noTelegram = p.user_roles.filter((r) => !r.users?.telegram_username);
  const lastSeen = workers.data?.[0]?.last_seen_at as string | undefined;
  const workerOnline = seenLately(lastSeen);

  const bytes = { original: 0, review_copy: 0, thumbnail: 0 };
  for (const v of versions) for (const f of v.video_files) bytes[f.kind] += f.size_bytes ?? 0;
  const used = bytes.original + bytes.review_copy + bytes.thumbnail;

  const todo = [
    !workerOnline && "The video worker is offline, so new uploads can’t be reviewed yet.",
    failed.length > 0 && `${plural(failed.length, "video")} failed to process.`,
    noTelegram.length > 0 && `${plural(noTelegram.length, "person", "people")} ${noTelegram.length === 1 ? "has" : "have"} no Telegram username.`,
    !p.project_telegram_settings && "No Telegram group is connected yet.",
    telegram?.[p.id]?.state === "error" && `Telegram error: ${telegram[p.id].error}`,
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
            note={noTelegram.length ? `${noTelegram.length} without a Telegram username` : `${plural(p.user_roles.length, "username")} added`}
            lime
          />
        </Stagger>
      </section>

      <Stagger delay={0.3} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] items-start gap-5">
        <Rise as="section" className={`${card} col-span-full`}>
          <VideosInProgress projectId={p.id} videos={inProgress} />
        </Rise>
        <Rise as="section" className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-extrabold tracking-tight">Processing queue</h2>
            <span className={`${pill} ${workerOnline ? "bg-[#E4F9B5] text-[#3A5A00]" : "bg-[#FFE8D6] text-[#9A3F00]"}`}>
              {workerOnline ? "Worker online" : "Worker offline"}
            </span>
          </div>
          {!workerOnline && (
            <p className="rounded-[18px] bg-[#FFF4EC] px-3.5 py-3 text-sm leading-snug">
              New uploads stay on “Processing” until the worker is running again. Nothing is lost.{" "}
              <strong>{lastSeen ? `Last online ${ago(lastSeen)}.` : "It has never been online."}</strong>
            </p>
          )}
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
              const deliveries = n.notification_deliveries.toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
              const { label, reason } = messageState(deliveries, stuck);
              return (
                <li key={n.id} className="flex items-center gap-3 border-t border-[#ECEEF3] px-0.5 py-3">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-semibold break-words">{messageTitle(n.notification_types?.name, n.payload)}</span>
                    <span className="text-xs text-muted">{[sentBy(n), ago(n.created_at)].filter(Boolean).join(" · ")}</span>
                    {reason && <span className="text-xs font-semibold text-[#9A3F00]">{reason}</span>}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-2">
                    <span className={`${pill} ${label === "Sent" ? "bg-[#E4F9B5] text-[#3A5A00]" : label === "Not sent" ? "bg-[#FFE8D6] text-[#9A3F00]" : "bg-[#F1F1F4] text-[#4A4F5C]"}`}>{label}</span>
                    {p.project_telegram_settings && canRetry(deliveries) && <RetryButton projectId={p.id} notificationId={n.id} />}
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
              const state = telegram?.[x.id]?.state;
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
                    {state && <span className={`${pill} ${telegramStyle[state]}`}>{telegramLabel[state]}</span>}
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

// Who wrote the notes and replies on these videos, oldest first.
async function commentAuthors(supabase: Awaited<ReturnType<typeof createClient>>, messages: ProjectRow["notifications"]) {
  const versions = [...new Set(messages.map((n) => String(n.payload.versionId)))];
  const since = messages.map((n) => n.created_at).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const [notes, replies] = await Promise.all([
    supabase.from("comments").select("version_id, author_id, created_at").in("version_id", versions).gte("created_at", since),
    supabase.from("comment_replies").select("author_id, created_at, comments!inner(version_id)").in("comments.version_id", versions).gte("created_at", since),
  ]);
  return [
    ...(notes.data ?? []).map((c) => ({ versionId: c.version_id as string, userId: c.author_id as string, at: c.created_at as string })),
    ...((replies.data ?? []) as unknown as { author_id: string; created_at: string; comments: { version_id: string } }[]).map((r) => ({
      versionId: r.comments.version_id,
      userId: r.author_id,
      at: r.created_at,
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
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
