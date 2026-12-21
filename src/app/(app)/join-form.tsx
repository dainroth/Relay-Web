"use client";

import { useActionState, useSyncExternalStore } from "react";
import { joinProject } from "./actions";

// Set by the invite page for signed-out people, so after signing up the link is already in the box.
export const PENDING_INVITE = "relay:pending-invite";
const noop = () => () => {};
const host = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/^https?:\/\//, "");

// With a token (the /join/<token> page) it's one button; without, a paste-the-link box.
export function JoinForm({ token, label = "Join project" }: { token?: string; label?: string }) {
  const [state, action, pending] = useActionState(joinProject, {});
  const saved = useSyncExternalStore(noop, () => (token ? null : localStorage.getItem(PENDING_INVITE)), () => null);

  return (
    <form action={action} className="flex flex-col gap-3">
      {token ? (
        <>
          <input type="hidden" name="link" value={token} />
          <button
            disabled={pending}
            className="flex min-h-16 items-center justify-center gap-3 rounded-full border-2 border-ink bg-lime text-xl font-extrabold focus-visible:ring-4 focus-visible:ring-brand/40 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? "Joining…" : label}
            {!pending && (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </button>
        </>
      ) : (
        <div className="flex gap-3">
          <label htmlFor="invite-link" className="sr-only">
            Invite link
          </label>
          <input
            id="invite-link"
            key={saved ?? ""}
            name="link"
            required
            defaultValue={saved ? `${host}/join/${saved}` : undefined}
            placeholder={`Paste it here: ${host || "…"}/join/…`}
            aria-describedby="invite-hint"
            className="field peer min-h-14 min-w-0 flex-1 rounded-2xl px-5 text-lg font-semibold"
          />
          {/* Greyed until there's something to join. */}
          <button
            disabled={pending}
            className="min-h-14 rounded-2xl bg-ink px-7 text-lg font-extrabold text-white peer-placeholder-shown:bg-[#DCE2EC] peer-placeholder-shown:text-[#4A4F5C] disabled:opacity-70"
          >
            {pending ? "Joining…" : "Join"}
          </button>
        </div>
      )}
      {state.error && (
        <p role="alert" className="rounded-[18px] bg-[#FFF1F0] px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
