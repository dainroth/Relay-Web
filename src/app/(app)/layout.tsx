import Link from "next/link";
import { Suspense } from "react";
import { callApi } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import { NameForm } from "./name-form";
import { ProjectNav } from "./project-nav";
import type { TelegramStatuses } from "./telegram-status";

async function HeaderEnd() {
  // Not awaited: Telegram can be slow, so the header shows first and the status fills in.
  const telegram = callApi<TelegramStatuses>("/api/telegram/status", undefined, "GET").then((r) => r.data);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data }, { data: me }] = await Promise.all([
    supabase.from("projects").select("id, name, color, user_roles(user_id, roles(name))"),
    supabase.from("users").select("full_name").eq("id", user?.id ?? "").maybeSingle(),
  ]);
  const projects = (data ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    color: p.color as string,
    role: (p.user_roles as unknown as { user_id: string; roles: { name: string } | null }[]).find((r) => r.user_id === user?.id)?.roles?.name ?? "",
  }));

  const fullName = (me?.full_name ?? user?.user_metadata.full_name) as string | undefined;
  const name = fullName || user?.email || "";
  const initials = fullName
    ? fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("")
    : name.slice(0, 2).toUpperCase();

  return <ProjectNav projects={projects} name={name} fullName={fullName ?? ""} email={user?.email ?? ""} initials={initials} telegram={telegram} />;
}

// People invited by email have an account without a name.
async function NamePrompt() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: me, error } = await supabase.from("users").select("full_name").eq("id", user.id).maybeSingle();
  if (error || !me || me.full_name?.trim()) return null;
  return (
    <section aria-label="Add your name" className="flex flex-wrap items-center gap-4 rounded-[28px] bg-white p-5">
      <div className="flex flex-[1_1_280px] flex-col gap-1">
        <h2 className="text-xl font-bold">What’s your name?</h2>
        <p className="text-sm text-muted">Your team sees it on your notes and replies.</p>
      </div>
      <NameForm name="" />
    </section>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen bg-[#EEF3FB] px-4 pt-6 pb-16 sm:px-6">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-7">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-white py-2.5 pr-2.5 pl-4 xl:rounded-full">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-[14px] bg-lime">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#15171C"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M8 5l11 7-11 7z" />
              </svg>
            </span>
            <span className="text-xl font-extrabold tracking-tight">Relay</span>
          </Link>
          <Suspense fallback={<span className="size-11 rounded-full bg-field" />}>
            <HeaderEnd />
          </Suspense>
        </header>
        <Suspense fallback={null}>
          <NamePrompt />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
