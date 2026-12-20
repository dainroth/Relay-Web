export const labelClass =
  "flex flex-col gap-2 text-[13px] font-semibold text-muted";
export const fieldClass =
  "field min-h-13 rounded-2xl px-4 text-base font-semibold text-ink"; // colours: .field in globals.css

export function AuthShell({
  lead,
  highlight,
  blurb,
  badge,
  children,
}: {
  lead: string;
  highlight: string;
  blurb: string;
  badge: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand px-6 py-14 sm:px-12">
      <span
        aria-hidden
        className="absolute -bottom-64 -left-44 size-[620px] rounded-full bg-[#3B7BF5]"
      />
      <span
        aria-hidden
        className="absolute -top-40 left-[520px] size-[340px] rounded-full bg-[#2A63D6]"
      />
      <div className="relative flex w-full max-w-[1240px] flex-wrap items-center gap-16">
        <section className="flex min-w-0 flex-[1_1_520px] flex-col gap-7 text-white">
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-lime">
              <svg
                width="24"
                height="24"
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
            <span className="text-2xl font-extrabold tracking-tight">
              Relay
            </span>
          </div>
          <p className="max-w-[560px] text-5xl leading-[1.02] font-extrabold tracking-[-0.04em] sm:text-[56px]">
            {lead}{" "}
            <span className="inline-block -rotate-2 rounded-[18px] bg-lime px-3.5 text-ink">
              {highlight}
            </span>
          </p>
          <p className="max-w-[500px] text-lg leading-normal text-sky-soft">
            {blurb}
          </p>
        </section>
        <main className="relative flex min-w-[min(100%,320px)] flex-[0_1_460px] flex-col gap-5 rounded-[40px] bg-white p-6 text-ink shadow-[0_40px_80px_-30px_rgba(10,30,80,.55)] sm:p-10">
          <span
            aria-hidden
            className="absolute -top-[18px] right-7 rotate-[4deg] rounded-full bg-lime px-3.5 py-2 text-[13px] font-extrabold"
          >
            {badge}
          </span>
          {children}
        </main>
      </div>
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-[18px] bg-[#FFF1F0] px-3.5 py-3 text-sm leading-snug"
    >
      {children}
    </div>
  );
}

export function Cta({
  pending,
  children,
}: {
  pending: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex min-h-14 cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-ink bg-lime text-base font-extrabold transition hover:-translate-y-0.5 hover:shadow-[0_10px_0_-4px_#15171C] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
    >
      {pending ? "One moment…" : children}
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </button>
  );
}
