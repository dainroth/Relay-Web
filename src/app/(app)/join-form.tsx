"use client";

import { useActionState } from "react";
import { joinProject } from "./actions";

// With a token (the /join/<token> page) it's one button; without, a paste-the-link box.
export function JoinForm({ token }: { token?: string }) {
  const [state, action, pending] = useActionState(joinProject, {});

  return (
    <form action={action} className="flex flex-col gap-3">
      {token ? (
        <input type="hidden" name="link" value={token} />
      ) : (
        <div className="flex gap-3">
          <label htmlFor="invite-link" className="sr-only">
            Invite link
          </label>
          <input
            id="invite-link"
            name="link"
            required
            placeholder="Paste it here: localhost:3000/join/…"
            aria-describedby="invite-hint"
            className="field min-h-13 min-w-0 flex-1 rounded-2xl px-4 font-semibold"
          />
          <button disabled={pending} className="min-h-13 cursor-pointer rounded-2xl bg-ink px-6 font-extrabold text-white disabled:opacity-70">
            {pending ? "Joining…" : "Join"}
          </button>
        </div>
      )}
      {token && (
        <button
          disabled={pending}
          className="min-h-14 cursor-pointer rounded-full bg-lime text-lg font-extrabold disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Joining…" : "Join project"}
        </button>
      )}
      {state.error && (
        <p role="alert" className="rounded-[18px] bg-[#FFF1F0] px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
