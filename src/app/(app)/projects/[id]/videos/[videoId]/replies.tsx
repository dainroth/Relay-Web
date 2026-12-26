"use client";

import { useState, useTransition } from "react";
import { initials } from "@/lib/format";
import { addReply } from "../../../../actions";

export type Reply = { id: string; body: string; by: string; ago: string };

// Replies under a note, plus the Reply button. `children` are the note's other buttons, shown beside it.
export function Replies({
  projectId,
  versionId,
  note,
  replies,
  children,
}: {
  projectId: string;
  versionId: string;
  note: { id: string; by: string };
  replies: Reply[];
  children?: React.ReactNode;
}) {
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [sending, startSend] = useTransition();

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    startSend(async () => {
      setError(undefined);
      const res = await addReply(projectId, versionId, note.id, draft);
      if (res.error) return setError(res.error);
      setDraft("");
      setWriting(false);
    });
  };

  return (
    <>
      {replies.map((r) => (
        <div key={r.id} className="flex gap-2 rounded-[14px] bg-field p-2.5">
          <span aria-hidden className="flex size-6.5 flex-none items-center justify-center rounded-full bg-[#CFE0FF] text-[11px] font-bold text-brand-ink">
            {initials(r.by)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px] leading-snug">
            <span>
              <strong>{r.by}</strong> <span className="text-xs text-muted">{r.ago}</span>
            </span>
            <p className="break-words whitespace-pre-wrap">{r.body}</p>
          </div>
        </div>
      ))}

      {writing && (
        <form onSubmit={send} className="flex flex-col gap-2 rounded-[18px] bg-[#EEF3FB] p-2.5">
          <textarea
            autoFocus
            required
            maxLength={4000}
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={sending}
            aria-label={`Reply to ${note.by}’s note`}
            placeholder="Write a reply"
            className="field resize-none rounded-[14px] bg-white p-3 text-sm"
          />
          {error && (
            <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm font-semibold text-[#B42318]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWriting(false)} disabled={sending} className="min-h-10 rounded-full bg-white px-4 text-[13px] font-bold">
              Cancel
            </button>
            <button type="submit" disabled={sending} className="min-h-10 rounded-full bg-brand px-4 text-[13px] font-bold text-white disabled:opacity-60">
              {sending ? "Sending…" : "Send reply"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {!writing && (
          <button type="button" onClick={() => setWriting(true)} aria-label={`Reply to ${note.by}’s note`} className="min-h-10 rounded-full bg-field px-4 text-[13px] font-bold text-ink">
            Reply
          </button>
        )}
        {children}
      </div>
    </>
  );
}
