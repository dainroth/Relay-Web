import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../../(auth)/actions";
import { JoinForm } from "../../(app)/join-form";
import { RememberInvite } from "./remember-invite";

export const metadata: Metadata = { title: "You’re invited · Relay" };

type Preview = { project: string; color: string; role: string; inviter: string | null; members: number; initials: string[]; expiresAt: string };

const perks: Record<string, string[]> = {
  reviewer: ["Watch each video and leave notes right on the timeline", "Approve it, or ask for changes", "Get a Telegram ping when a batch is ready for you"],
  editor: ["Upload batches of videos for review", "See every note on the timeline and tick it off as you fix it", "Upload new versions until it’s approved"],
};
const avatar = ["bg-lime text-ink", "bg-[#FFE1E8] text-[#A0234A]", "bg-[#E6EEFD] text-brand-ink", "bg-ink text-lime"];

function Sparkle({ className, fill }: { className: string; fill: string }) {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden className={`absolute ${className}`}>
      <path d="M12 1c.6 5.6 2.4 7.4 11 11-8.6 3.6-10.4 5.4-11 11-.6-5.6-2.4-7.4-11-11 8.6-3.6 10.4-5.4 11-11z" fill={fill} />
    </svg>
  );
}

// Joining is a button, not automatic, so link previews (e.g. Telegram's) never join anyone.
export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-brand px-4 py-12">
      <span aria-hidden className="absolute -top-60 -left-60 size-[620px] rounded-full bg-[#3C7FF5]" />
      <span aria-hidden className="absolute -right-40 -bottom-72 size-[560px] rounded-full bg-[#2A63D6]" />
      <Sparkle className="top-[14%] left-[18%] hidden sm:block" fill="#C5F23A" />
      <Sparkle className="top-[22%] right-[20%] size-6" fill="#fff" />
      <Sparkle className="right-[26%] bottom-[14%] hidden sm:block" fill="#C5F23A" />
      <Suspense fallback={<p className="relative text-white">Loading the invite…</p>}>
        <Invite params={params} />
      </Suspense>
    </div>
  );
}

async function Invite({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  if (!/^[0-9a-f]{24}$/.test(token)) notFound();

  const [res, { data: auth }] = await Promise.all([
    fetch(`${process.env.RELAY_API_URL}/api/invites/preview?token=${token}`, { cache: "no-store" }).catch(() => null),
    (await createClient()).auth.getUser(),
  ]);
  // Expired or unknown link: the 404 page tells them to ask for a fresh one.
  if (res?.status === 404) notFound();
  const invite = res?.ok ? ((await res.json()) as Preview) : null;
  const user = auth.user;
  const back = `/join/${token}`;

  return (
    <div className="relative flex w-full max-w-[720px] flex-col items-center gap-8">
      <span className="flex items-center gap-3">
        <span className="flex size-14 items-center justify-center rounded-[18px] bg-lime">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 5l11 7-11 7z" />
          </svg>
        </span>
        <span className="text-[30px] font-extrabold tracking-tight text-white">Relay</span>
      </span>

      <section className="flex w-full flex-col gap-7 rounded-[44px] bg-white p-7 shadow-[0_30px_80px_rgba(10,30,90,0.3)] sm:p-12">
        {!invite ? (
          <p role="alert" className="text-lg">
            This invite can’t be loaded right now because the Relay server isn’t answering. Try again in a minute.
          </p>
        ) : (
          <>
            <p className="flex items-center gap-3.5 text-lg text-[#3D4555]">
              {invite.inviter && (
                <span aria-hidden className="flex size-12 flex-none items-center justify-center rounded-full bg-ink text-base font-extrabold text-lime">
                  {invite.inviter.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span>
                {invite.inviter ? <strong className="text-ink">{invite.inviter}</strong> : "Someone"} invited you to join
              </span>
            </p>

            <div className="flex items-center gap-5 rounded-[30px] bg-[#EEF3FB] p-5 sm:p-6">
              <span aria-hidden className="size-20 flex-none -rotate-6 rounded-[22px]" style={{ background: invite.color }} />
              <div className="flex min-w-0 flex-col gap-2">
                <h1 className="truncate text-[32px] leading-tight font-extrabold tracking-[-0.03em] sm:text-[40px]">{invite.project}</h1>
                <p className="flex items-center gap-3 text-base text-muted">
                  <span aria-hidden className="flex">
                    {invite.initials.map((i, n) => (
                      <span key={n} className={`-ml-2 flex size-10 items-center justify-center rounded-full border-2 border-[#EEF3FB] text-sm font-extrabold first:ml-0 ${avatar[n % avatar.length]}`}>
                        {i}
                      </span>
                    ))}
                    {invite.members > invite.initials.length && (
                      <span className="-ml-2 flex size-10 items-center justify-center rounded-full border-2 border-[#EEF3FB] bg-white text-sm font-bold text-[#4A4F5C]">
                        +{invite.members - invite.initials.length}
                      </span>
                    )}
                  </span>
                  {invite.members === 1 ? "1 member" : `${invite.members} members`}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <h2 className="flex items-center gap-3 text-xl font-bold">
                You’ll join as
                <span className="rounded-full bg-brand px-3.5 py-1 text-base font-extrabold text-white capitalize">{invite.role}</span>
              </h2>
              <ul className="flex flex-col gap-3">
                {(perks[invite.role] ?? []).map((p) => (
                  <li key={p} className="flex items-center gap-3.5 text-lg text-[#3D4555]">
                    <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-full bg-lime">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-3 border-t border-[#ECEEF3] pt-7">
              {user ? (
                <>
                  <JoinForm token={token} label={`Join ${invite.project}`} />
                  <form action={logout} className="text-center text-base text-muted">
                    <input type="hidden" name="next" value={back} />
                    Signed in as <strong className="text-ink">{user.email}</strong> ·{" "}
                    <button className="font-bold text-brand underline underline-offset-2 hover:text-brand-ink">Not you?</button>
                  </form>
                </>
              ) : (
                <>
                  <RememberInvite token={token} />
                  <Link
                    href="/signup"
                    className="flex min-h-16 items-center justify-center rounded-full border-2 border-ink bg-lime text-xl font-extrabold focus-visible:ring-4 focus-visible:ring-brand/40 focus-visible:outline-none"
                  >
                    Create account and join
                  </Link>
                  <Link href={`/login?next=${encodeURIComponent(back)}`} className="flex min-h-16 items-center justify-center rounded-full bg-field text-xl font-bold hover:bg-[#E6EEFD]">
                    I have an account · Log in
                  </Link>
                  <p className="text-center text-base text-muted">After you log in or sign up, the invite is ready for you to join in one tap.</p>
                </>
              )}
            </div>
          </>
        )}
      </section>

      {invite && (
        <p className="text-lg text-[#EAF1FF]">
          {invite.inviter ? `Invite link from ${invite.inviter} · ` : ""}works until{" "}
          {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(invite.expiresAt))}
        </p>
      )}
    </div>
  );
}
