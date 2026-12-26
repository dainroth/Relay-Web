export type TelegramState = "off" | "on" | "error";
// error: the reason, sent to admins only.
export type TelegramStatuses = Record<string, { state: TelegramState; error: string | null }>;

export const telegramLabel: Record<TelegramState, string> = {
  off: "Telegram not connected",
  on: "Telegram on",
  error: "Telegram error",
};

export const telegramStyle: Record<TelegramState, string> = {
  off: "bg-[#F1F1F4] text-[#4A4F5C]",
  on: "bg-[#E4F9B5] text-[#3A5A00]",
  error: "bg-[#FFE8D6] text-[#9A3F00]",
};
