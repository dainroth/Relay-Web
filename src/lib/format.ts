const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "12 minutes ago", "yesterday". Call only in request-time code (it reads the clock).
export function ago(iso?: string | null) {
  if (!iso) return "";
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, sec] of [["day", 86400], ["hour", 3600], ["minute", 60]] as const) {
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit);
  }
  return "just now";
}

export const within = (iso: string, ms: number) => Date.now() - Date.parse(iso) < ms;

// 102000 → "01:42"
export const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
