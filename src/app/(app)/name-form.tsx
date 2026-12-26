"use client";

import { useState, useTransition } from "react";
import { saveName } from "./actions";

// Used by the account menu's "Edit name" and by the prompt for people who have no name yet.
export function NameForm({ name, onSaved }: { name: string; onSaved?: () => void }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const [saving, startSave] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startSave(async () => {
          const { error } = await saveName(value);
          setError(error);
          if (!error) onSaved?.();
        });
      }}
      className="flex min-w-0 flex-[1_1_280px] flex-col gap-2"
    >
      <div className="flex flex-wrap gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
          maxLength={80}
          autoComplete="name"
          aria-label="Your name"
          aria-invalid={!!error}
          placeholder="Your name"
          className="field min-h-12 min-w-0 flex-[1_1_180px] rounded-[14px] px-3.5 text-[15px] font-semibold text-ink"
        />
        <button disabled={saving || !value.trim()} className="min-h-12 cursor-pointer rounded-full bg-ink px-5.5 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? "Saving…" : "Save name"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </form>
  );
}
