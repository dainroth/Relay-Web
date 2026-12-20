"use client";

import { useActionState } from "react";
import { retryUpload } from "../../actions";

export function RetryButton({ projectId, versionId }: { projectId: string; versionId: string }) {
  const [state, action, pending] = useActionState(retryUpload, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="versionId" value={versionId} />
      <button disabled={pending} className="min-h-10 cursor-pointer rounded-full bg-ink px-4 text-[13px] font-bold text-white disabled:cursor-wait disabled:opacity-70">
        {pending ? "Retrying…" : "Retry"}
      </button>
      {state.error && (
        <p role="alert" className="text-xs font-semibold text-[#B42318]">
          {state.error}
        </p>
      )}
    </form>
  );
}
