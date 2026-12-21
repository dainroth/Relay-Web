import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · Relay" };

function Sparkle({ className, fill }: { className: string; fill: string }) {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden className={`absolute ${className}`}>
      <path d="M12 1c.6 5.6 2.4 7.4 11 11-8.6 3.6-10.4 5.4-11 11-.6-5.6-2.4-7.4-11-11 8.6-3.6 10.4-5.4 11-11z" fill={fill} stroke="#15171C" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

const sparks = [
  { x: "18%", y: "38%", dx: "-26px", dy: "-18px" },
  { x: "80%", y: "34%", dx: "24px", dy: "-22px" },
  { x: "14%", y: "70%", dx: "-30px", dy: "10px" },
  { x: "86%", y: "66%", dx: "28px", dy: "14px" },
];

// The middle "0": the skeleton, struck by a bolt and flickering like an x-ray, on a 4-second loop (globals.css).
function Zapped() {
  return (
    <span aria-hidden className="relative -mx-1 inline-flex h-[1.15em] w-[0.92em] items-end justify-center sm:-mx-3">
      <svg viewBox="0 0 100 100" className="absolute bottom-[-4%] left-1/2 w-[0.78em] -translate-x-1/2">
        <circle className="zap-halo" cx="50" cy="50" r="50" fill="#C5F23A" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 200 KB local PNG; next/image adds nothing here */}
      <img src="/404-skeleton.png" alt="" width={523} height={650} className="zap-body relative h-full w-auto drop-shadow-[0_6px_0_rgba(21,23,28,0.12)]" />
      <svg viewBox="0 0 60 120" className="zap-bolt absolute -top-[0.3em] left-[58%] w-[0.22em]">
        <path d="M38 2 L10 62 L28 62 L16 118 L54 44 L34 44 L50 2 Z" fill="#C5F23A" stroke="#15171C" strokeWidth="4" strokeLinejoin="round" />
      </svg>
      {sparks.map((s) => (
        <svg
          key={s.x + s.y}
          viewBox="0 0 24 24"
          className="zap-spark absolute w-[0.09em]"
          style={{ left: s.x, top: s.y, "--dx": s.dx, "--dy": s.dy } as React.CSSProperties}
        >
          <path d="M12 1c.6 5.6 2.4 7.4 11 11-8.6 3.6-10.4 5.4-11 11-.6-5.6-2.4-7.4-11-11 8.6-3.6 10.4-5.4 11-11z" fill="#C5F23A" stroke="#15171C" strokeWidth="1.5" />
        </svg>
      ))}
    </span>
  );
}

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#EEF3FB] px-6 py-8 sm:px-11">
      <Link href="/" className="relative z-10 flex items-center gap-3 self-start rounded-2xl">
        <span className="flex size-14 items-center justify-center rounded-[18px] bg-lime">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 5l11 7-11 7z" />
          </svg>
        </span>
        <span className="text-[26px] font-extrabold tracking-tight">Relay</span>
      </Link>

      <Sparkle className="top-[22%] left-[14%] hidden sm:block" fill="#C5F23A" />
      <Sparkle className="top-[16%] right-[16%] size-7" fill="#2F6FEB" />
      <Sparkle className="right-[22%] bottom-[18%] hidden sm:block" fill="#C5F23A" />

      <main className="relative flex flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
        <span aria-hidden className="absolute top-1/2 left-1/2 size-[min(780px,110vw)] -translate-x-1/2 -translate-y-[58%] rounded-full bg-[#E1EAFB]" />
        <p aria-hidden className="relative flex items-center text-[clamp(120px,22vw,300px)] leading-none font-black tracking-[-0.06em] text-brand">
          4<Zapped />4
        </p>
        <h1 className="relative flex flex-col items-center gap-6">
          <span className="rounded-full bg-white px-5 py-2 text-sm font-extrabold tracking-[0.16em] text-brand-ink uppercase sm:text-base">Error 404 · Page not found</span>
          <span className="text-[clamp(40px,6vw,76px)] leading-none font-extrabold tracking-[-0.04em]">Nothing here but bones.</span>
        </h1>
        <p className="relative max-w-[620px] text-lg leading-normal text-[#3D4555] sm:text-[22px]">
          This page doesn’t exist anymore. The link might be old, or the video was deleted.
        </p>
        <Link
          href="/"
          className="relative flex min-h-16 items-center gap-3 rounded-full border-2 border-ink bg-lime px-9 text-xl font-extrabold focus-visible:ring-4 focus-visible:ring-brand/40 focus-visible:outline-none"
        >
          Take me home
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
        <p className="relative text-base text-muted sm:text-lg">Got here from a Telegram link? Ask whoever sent it for a fresh one.</p>
      </main>
    </div>
  );
}
