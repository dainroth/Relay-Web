// Colour tile standing in for a video thumbnail. The same id always gets the same colour.
const tones = [
  ["#D6E4FD", "#2F6FEB"],
  ["#FDDCC8", "#F4A261"],
  ["#E4DDFB", "#7C5CE0"],
  ["#EAF8C4", "#8DB317"],
  ["#FDDDE4", "#E05C7E"],
  ["#D7F0FB", "#3AA6D6"],
];

const tone = (id: string) => tones[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % tones.length];

export function Thumb({ id, version, wave, className = "size-14 rounded-2xl" }: { id: string; version?: number; wave?: boolean; className?: string }) {
  const [bg, ink] = tone(id);
  return (
    <span aria-hidden className={`relative flex flex-none items-center justify-center overflow-hidden ${className}`} style={{ background: bg }}>
      {wave ? (
        <svg viewBox="0 0 300 170" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d="M-10 120 C 60 70, 120 150, 190 110 S 280 10, 320 -10" stroke={ink} strokeWidth="34" strokeLinecap="round" fill="none" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#15171C">
          <path d="M8 5l11 7-11 7z" />
        </svg>
      )}
      {version !== undefined && <span className="absolute top-2.5 left-2.5 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-ink">v{version}</span>}
    </span>
  );
}
