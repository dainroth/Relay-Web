import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { callApi } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import { InvitePanel, Members, TelegramSwitches, roleBadge, type Role } from "./team-ui";

export const metadata: Metadata = { title: "Team and roles · Relay" };

type ProjectRow = {
  id: string;
  name: string;
  project_telegram_settings: { chat_id: string } | null;
  notification_preferences: { enabled: boolean; notification_types: { name: string } | null }[];
  user_roles: {
    user_id: string;
    roles: { name: Role } | null;
    users: { full_name: string | null; email: string | null; telegram_username: string | null } | null;
  }[];
};
type Invites = {
  links: Record<"reviewer" | "editor" | "admin", string | null>;
  pending: { id: string; email: string; role: Role; createdAt: string }[];
};

// [action, editor, reviewer, admin]
const perms: [string, boolean, boolean, boolean][] = [
  ["Create batches, upload videos and new versions", true, false, true],
  ["Reply to notes and mark them fixed", true, false, true],
  ["Watch and leave timestamped notes", true, true, true],
  ["Approve or request changes", false, true, true],
  ["Manage members and projects", false, false, true],
  ["Connect the Telegram group", false, false, true],
];
const roleOrder: Record<Role, number> = { admin: 0, editor: 1, reviewer: 2 };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function TeamPage({ params }: PageProps<"/projects/[id]/team">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading the team…</p>}>
      <Team params={params} />
    </Suspense>
  );
}

async function Team({ params }: { params: PageProps<"/projects/[id]/team">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [project, projects, invites, h] = await Promise.all([
    supabase
      .from("projects")
      .select(
        `id, name, project_telegram_settings(chat_id),
         notification_preferences(enabled, notification_types(name)),
         user_roles(user_id, roles(name), users(full_name, email, telegram_username))`,
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("projects").select("id, name, color, user_roles(count), project_telegram_settings(chat_id)").order("created_at"),
    callApi<Invites>(`/api/projects/${id}/invites`, undefined, "GET"),
    headers(),
  ]);
  if (project.error) throw project.error;
  if (!project.data) notFound();
  const p = project.data as unknown as ProjectRow;

  const me = p.user_roles.find((r) => r.user_id === user.id);
  if (me?.roles?.name !== "admin") redirect(`/projects/${id}`); // the overview tells non-admins why

  const members = p.user_roles
    .map((r) => {
      const name = r.users?.full_name ?? r.users?.email ?? "Someone";
      return {
        id: r.user_id,
        name,
        initials: name
          .split(/[\s@.]+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase())
          .join(""),
        telegram: r.users?.telegram_username ?? "",
        role: r.roles?.name ?? "reviewer",
        you: r.user_id === user.id,
      };
    })
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.name.localeCompare(b.name));
  const count = (r: Role) => members.filter((m) => m.role === r).length;

  // No preference row means the message type is on.
  const enabled: Record<string, boolean> = { batch_ready: true, revisions_requested: true, approved: true, new_comment: true };
  for (const pref of p.notification_preferences) if (pref.notification_types) enabled[pref.notification_types.name] = pref.enabled;

  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold text-brand-ink">{p.name}</p>
          <h1 className="text-[44px] font-extrabold tracking-[-0.035em]">Team and roles</h1>
        </div>
        <span className="rounded-full bg-white px-3.5 py-2.5 text-[13px] font-semibold">
          {plural(count("editor"), "editor")} · {plural(count("reviewer"), "reviewer")} · {plural(count("admin"), "admin")}
        </span>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Members" className="flex min-w-0 flex-[999_1_640px] flex-col gap-3.5 rounded-[32px] bg-white p-5">
          <InvitePanel
            projectId={p.id}
            origin={origin}
            links={invites.data?.links ?? { reviewer: null, editor: null, admin: null }}
            pending={invites.data?.pending ?? []}
            loadError={invites.error}
          />
          <Members projectId={p.id} members={members} />
        </section>

        <aside className="flex flex-[1_1_380px] flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-[28px] bg-white p-5">
            <h2 className="text-xl font-bold">What each role can do</h2>
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr>
                  <th scope="col" className="py-1.5 text-left font-semibold text-muted">
                    Action
                  </th>
                  {(["editor", "reviewer", "admin"] as const).map((r) => (
                    <th key={r} scope="col" className="w-[70px] py-1.5">
                      <span className={`rounded-full px-2 py-1 font-bold capitalize ${r === "reviewer" ? "bg-[#E6EEFD] text-brand-ink" : roleBadge[r]}`}>{r}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {perms.map(([label, ...can]) => (
                  <tr key={label} className="border-t border-[#ECEEF3]">
                    <th scope="row" className="py-2.5 pr-1.5 text-left leading-snug font-medium">
                      {label}
                    </th>
                    {can.map((yes, i) =>
                      yes ? (
                        <td key={i} className="text-center">
                          <span role="img" aria-label="Yes" className="inline-block size-[22px] rounded-full bg-lime shadow-[inset_0_0_0_6px_#C5F23A,inset_0_0_0_11px_#15171C]" />
                        </td>
                      ) : (
                        <td key={i} className="text-center">
                          <span role="img" aria-label="No" className="inline-block h-[3px] w-3.5 rounded-full bg-[#C9CED8] align-middle" />
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div id="telegram" className="relative flex scroll-mt-6 flex-col gap-3.5 overflow-hidden rounded-[28px] bg-brand p-5 text-white">
            <svg width="260" height="140" viewBox="0 0 260 140" fill="none" aria-hidden className="absolute -top-12 -right-18">
              <path d="M10 120 C 70 30, 130 160, 190 60 S 260 20, 290 50" stroke="#C5F23A" strokeWidth="26" strokeLinecap="round" />
            </svg>
            <div className="relative flex flex-col gap-1">
              <h2 className="text-xl font-bold">Telegram</h2>
              <p className="text-[13px] text-[#EAF1FF]">
                {p.project_telegram_settings ? "The bot posts to this project’s group" : "No group connected yet: add the bot to your Telegram group"}
              </p>
            </div>
            <TelegramSwitches projectId={p.id} enabled={enabled} />
          </div>

          <div id="projects" className="flex scroll-mt-6 flex-col gap-2.5 rounded-[28px] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Projects</h2>
              <Link href="/projects/new" className="flex min-h-10 items-center gap-1.5 rounded-full bg-field px-3.5 text-[13px] font-bold">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
                New project
              </Link>
            </div>
            {(projects.data ?? []).map((x) => {
              const n = (x.user_roles as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <Link
                  key={x.id}
                  href={`/projects/${x.id}/team`}
                  className={`flex items-center gap-3 rounded-[18px] px-3.5 py-3 hover:bg-[#E6EEFD] ${x.id === p.id ? "bg-[#EEF3FB]" : "bg-field"}`}
                >
                  <span aria-hidden className="size-9 shrink-0 rounded-xl" style={{ background: x.color }} />
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-sm font-bold">{x.name}</span>
                    <span className="text-xs text-muted">
                      {plural(n, "member")}
                      {x.project_telegram_settings && " · group connected"}
                    </span>
                  </span>
                  {x.id === p.id && <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold">This one</span>}
                </Link>
              );
            })}
          </div>
        </aside>
      </div>
    </>
  );
}
