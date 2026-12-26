// The three states of a note, the same on every screen.
// Open → Fixed (the editor says it's done) → Resolved (the reviewer confirmed it).
export type NoteStatus = "open" | "fixed" | "resolved";

// Timeline dots.
export const marker: Record<NoteStatus, string> = { open: "border-ink bg-lime", fixed: "border-brand bg-white", resolved: "border-white bg-[#C9CED8]" };

const chip: Record<NoteStatus, [string, string]> = {
  open: ["Open", "bg-lime text-ink"],
  fixed: ["Fixed", "bg-[#E6EEFD] text-brand-ink"],
  resolved: ["Resolved", "bg-[#F1F1F4] text-[#4A4F5C]"],
};

export function StatusChip({ status }: { status: NoteStatus }) {
  const [label, style] = chip[status];
  return <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${style}`}>{label}</span>;
}
