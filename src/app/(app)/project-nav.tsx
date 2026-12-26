"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { Suspense, use, useRef, useSyncExternalStore } from "react";
import { logout } from "../(auth)/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NameForm } from "./name-form";
import { telegramLabel, telegramStyle, type TelegramStatuses } from "./telegram-status";

type Project = { id: string; name: string; color: string; role: string };

const roleStyle: Record<string, string> = {
  admin: "bg-ink text-lime",
  editor: "bg-[#FFE1E8] text-[#A0234A]",
  reviewer: "bg-brand text-white",
};

const views = [
  ["admin", "Admin overview", "Team, invites, Telegram, processing"],
  ["editor", "Editor screens", "Upload batches, fix notes, new versions"],
  ["reviewer", "Reviewer screens", "Watch, leave notes, approve"],
];

// Next's links change the #section without a hashchange event; the browser's navigation API reports both.
const onHash = (update: () => void) => {
  // Next changes the URL while React is still committing, when updates aren't allowed yet, so wait a moment.
  const cb = () => queueMicrotask(update);
  const nav = (window as { navigation?: EventTarget }).navigation;
  nav?.addEventListener("currententrychange", cb);
  window.addEventListener("hashchange", cb);
  window.addEventListener("popstate", cb);
  return () => {
    nav?.removeEventListener("currententrychange", cb);
    window.removeEventListener("hashchange", cb);
    window.removeEventListener("popstate", cb);
  };
};

// Inside a project: switcher, admin nav and role. Everywhere: the account menu.
export function ProjectNav({
  projects,
  name,
  fullName,
  email,
  initials,
  telegram,
}: {
  projects: Project[];
  name: string;
  fullName: string;
  email: string;
  initials: string;
  telegram: Promise<TelegramStatuses | undefined>;
}) {
  const nameDialog = useRef<HTMLDialogElement>(null);
  const { id } = useParams<{ id?: string }>();
  const path = usePathname();
  const as = useSearchParams().get("as");
  const p = projects.find((x) => x.id === id);
  // Admins can preview the other roles' screens; the API still checks their real role on every action.
  const viewing = p?.role === "admin" && (as === "editor" || as === "reviewer") ? as : p?.role;
  const q = viewing !== p?.role ? `?as=${viewing}` : ""; // keeps an admin's preview on every link

  // As in the design: Projects and Telegram are sections of the Team page.
  const links = !p
    ? []
    : viewing === "admin"
      ? [
          ["Overview", `/projects/${p.id}`],
          ["Team", `/projects/${p.id}/team`],
          ["Projects", `/projects/${p.id}/team#projects`],
          ["Telegram", `/projects/${p.id}/team#telegram`],
        ]
      : viewing === "editor"
        ? [
            ["To do", `/projects/${p.id}${q}`],
            ["My videos", `/projects/${p.id}/videos${q}`],
          ]
        : [
            ["To review", `/projects/${p.id}${q}`],
            ["Approved", `/projects/${p.id}/approved${q}`],
          ];
  const hash = useSyncExternalStore(onHash, () => window.location.hash, () => "");
  const section = links.find(([, href]) => href === path + hash);
  const here = section ? section[1] : path + q;

  return (
    <>
      {p && (
        <>
          <Link
            href="/"
            aria-label={`Switch project. Current project: ${p.name}`}
            className="-ml-2 flex min-h-10 items-center gap-2 rounded-full bg-field pr-3 pl-1.5 text-sm font-bold hover:bg-[#E6EEFD]"
          >
            <span aria-hidden className="size-7 rounded-[9px]" style={{ background: p.color }} />
            {p.name}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </Link>
          {/* Its own row until everything fits next to it, so the links never wrap. */}
          <nav aria-label="Main" className="order-last flex basis-full justify-center-safe gap-1 overflow-x-auto xl:order-none xl:flex-1 xl:basis-0">
            {links.map(([label, href]) => (
              <Link
                key={label}
                href={href}
                aria-current={href === here ? "page" : undefined}
                className={`rounded-full px-3 py-2.5 text-sm whitespace-nowrap sm:px-4 ${href === here ? "bg-ink font-semibold text-white" : "font-medium hover:bg-field"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </>
      )}

      {p && viewing === "editor" && !/\/videos\/[^/]+\/upload$/.test(path) && (
        <Link
          href={`/projects/${p.id}/upload${q}`}
          aria-current={path.endsWith("/upload") ? "page" : undefined}
          className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold text-white ${path.endsWith("/upload") ? "bg-ink" : "bg-brand hover:bg-brand-ink"}`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          Upload videos
        </Link>
      )}

      {p && (
        <Suspense fallback={null}>
          <TelegramPill project={p} telegram={telegram} />
        </Suspense>
      )}

      {p?.role === "admin" ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            className={`flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[13px] font-extrabold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${roleStyle[viewing!]}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            View as: <span className="capitalize">{viewing}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={10} className="w-[340px] rounded-[26px] p-2.5">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="px-3 pt-1.5 pb-1 font-bold text-muted">See {p.name} the way your team does</DropdownMenuLabel>
                {views.map(([role, title, hint]) => (
                  <DropdownMenuItem
                    key={role}
                    render={<Link href={role === "admin" ? `/projects/${p.id}` : `/projects/${p.id}?as=${role}`} />}
                    className={`gap-3 rounded-[18px] px-3 py-2.5 ${viewing === role ? "bg-[#EEF3FB]" : ""}`}
                  >
                    <span className={`min-w-16 rounded-full px-2.5 py-1.5 text-center text-xs font-extrabold capitalize ${roleStyle[role]}`}>{role}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-extrabold">{title}</span>
                      <span className="text-xs text-muted">{hint}</span>
                    </span>
                    {viewing === role && (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2F6FEB" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-label="Current view">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <p className="mt-1 border-t border-border px-3 pt-2 pb-1 text-xs leading-snug text-muted">
                You keep admin rights in every view. Switch back any time from the lime bar at the top.
              </p>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        viewing && <span className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ${roleStyle[viewing] ?? ""}`}>{viewing}</span>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account menu, signed in as ${name}`}
          className="flex size-11 items-center justify-center rounded-full bg-ink text-[15px] font-bold text-lime outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {initials}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={10} className="w-64 rounded-[22px] p-2">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col px-3 py-2">
              <span className="truncate text-sm font-bold text-ink">{name}</span>
              {email !== name && <span className="truncate text-xs text-muted">{email}</span>}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => nameDialog.current?.showModal()} className="min-h-10 rounded-xl px-3">
            {fullName ? "Edit name" : "Add your name"}
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/" />} className="min-h-10 rounded-xl px-3">
            All projects
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/projects/new" />} className="min-h-10 rounded-xl px-3">
            New project
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => logout()} className="min-h-10 rounded-xl px-3 font-semibold">
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <dialog
        ref={nameDialog}
        aria-labelledby="name-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[min(100%-2rem,520px)] rounded-[32px] bg-white p-0 text-ink backdrop:bg-ink/55"
      >
        <div className="flex flex-col gap-4 p-7">
          <div className="flex items-center justify-between gap-3">
            <h2 id="name-title" className="text-[26px] font-extrabold tracking-tight">
              Your name
            </h2>
            <button type="button" onClick={() => nameDialog.current?.close()} className="min-h-10 cursor-pointer rounded-full bg-field px-4 text-[13px] font-bold">
              Close
            </button>
          </div>
          <p className="text-sm text-muted">Your team sees it on your notes and replies.</p>
          <NameForm key={fullName} name={fullName} onSaved={() => nameDialog.current?.close()} />
        </div>
      </dialog>
    </>
  );
}

// Admins can open the settings from it; everyone else just sees the status.
function TelegramPill({ project, telegram }: { project: Project; telegram: Promise<TelegramStatuses | undefined> }) {
  const status = use(telegram)?.[project.id];
  if (!status) return null; // the Relay server didn't answer, so there is nothing true to say
  const look = `flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold ${telegramStyle[status.state]}`;
  const content = (
    <>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
      </svg>
      {telegramLabel[status.state]}
    </>
  );
  return project.role === "admin" ? (
    <Link href={`/projects/${project.id}/team#telegram`} title={status.error ?? undefined} className={`${look} hover:underline`}>
      {content}
    </Link>
  ) : (
    <span className={look}>{content}</span>
  );
}
