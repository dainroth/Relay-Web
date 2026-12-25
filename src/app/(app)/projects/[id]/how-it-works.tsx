"use client";

import { useState, useSyncExternalStore } from "react";

export type Step = { title: string; hint: string; tile: string; icon: string };

const onStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

// "How it works" strip; hidden for good on this device once dismissed.
export function HowItWorks({ steps, storageKey }: { steps: Step[]; storageKey: string }) {
  // Hidden on the server and until the browser says it wasn't dismissed.
  const stored = useSyncExternalStore(onStorage, () => localStorage.getItem(storageKey), () => "1");
  const [dismissed, setDismissed] = useState(false);
  if (stored === "1" || dismissed) return null;

  return (
    <section aria-label="How it works" className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[28px] bg-white px-6 py-5">
      <h2 className="text-[15px] font-extrabold">How it works</h2>
      <ol className="flex flex-[1_1_640px] flex-wrap items-center gap-x-4 gap-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-[1_1_220px] items-center gap-3">
            <span className={`relative flex size-12 flex-none items-center justify-center rounded-2xl ${s.tile}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={s.icon} />
              </svg>
              <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-ink text-[11px] font-extrabold text-white">{i + 1}</span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-bold">{s.title}</span>
              <span className="text-[13px] text-muted">{s.hint}</span>
            </span>
            {i < steps.length - 1 && (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9DBBF7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="ml-auto hidden flex-none lg:block">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(storageKey, "1");
          setDismissed(true);
        }}
        className="min-h-11 rounded-full bg-field px-5 text-sm font-bold hover:bg-[#E6EEFD]"
      >
        Got it
      </button>
    </section>
  );
}
