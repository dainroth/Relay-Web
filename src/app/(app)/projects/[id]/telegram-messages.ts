// What the admin overview says about each Telegram message.
export type Delivery = { status: "pending" | "sent" | "failed"; error: string | null; created_at: string; send_after: string };
type Payload = Record<string, unknown>;

export function messageTitle(type: string | undefined, payload: Payload) {
  const video = `“${payload.videoTitle ?? "a video"}”`;
  const count = Number(payload.count ?? 1);
  if (type === "batch_ready") return `New batch ready: “${payload.batchTitle ?? "a batch"}”`;
  if (type === "revisions_requested") return `Changes asked on ${video}`;
  if (type === "approved") return `${video} approved`;
  return `${count} new comment${count === 1 ? "" : "s"} on ${video}`;
}

function explain(error: string | null) {
  const e = error ?? "";
  if (/group was disconnected/.test(e)) return "The Telegram group was disconnected first.";
  if (/upgraded to a supergroup/i.test(e)) return "Telegram upgraded the group. Connect it again.";
  if (/kicked|not a member|chat not found|left the chat/i.test(e)) return "The bot was not in the group.";
  if (/not enough rights|have no rights|WRITE_FORBIDDEN|need administrator/i.test(e)) return "The bot wasn’t allowed to post in the group.";
  if (/Too Many Requests/i.test(e)) return "Telegram got too many messages at once.";
  if (/unauthorized|not configured/i.test(e)) return "The bot isn’t set up on the server.";
  return "Telegram didn’t answer, so it may or may not be in the group. Check there first.";
}

// Deliveries newest first. No delivery at all means there was no group to send to.
export function messageState(deliveries: Delivery[], stuck: (iso: string) => boolean): { label: "Sent" | "Waiting" | "Not sent"; reason?: string } {
  const [last, before] = deliveries;
  if (!last) return { label: "Not sent", reason: "No Telegram group was connected." };
  if (last.status === "sent") return { label: "Sent" };
  if (last.status === "failed") return { label: "Not sent", reason: explain(last.error) };
  if (stuck(last.send_after)) return { label: "Waiting", reason: "The notification worker is offline." };
  return { label: "Waiting", reason: before ? `Trying again. ${explain(before.error)}` : undefined };
}

// Only decides whether to show the button; canRetryDelivery in @relay/shared has the final say.
export function canRetry(deliveries: Delivery[]) {
  const [last, ...earlier] = deliveries;
  if (last?.status !== "failed") return false;
  const refused = (d: Delivery) => d.status === "failed" && /^(Bad Request|Forbidden|Unauthorized|Not Found|Too Many Requests)\b|^Telegram bot token or chat id is not configured$/.test(d.error ?? "");
  return (last.error === "The Telegram group was disconnected" || (refused(last) && deliveries.length >= 3)) && earlier.every(refused);
}
