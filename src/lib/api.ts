import { createClient } from "@/lib/supabase/server";

// Calls the Relay backend API (Relay/apps/web) as the signed-in user.
// Server-only: use from Server Components and Server Actions.
export async function callApi<T>(path: string, body?: unknown, method = "POST"): Promise<{ data?: T; error?: string }> {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession(); // the API checks this token itself with getUser
  if (!session) return { error: "Please log in again." };

  // FormData (file uploads) goes as-is so fetch sets the multipart boundary.
  const form = body instanceof FormData;
  try {
    const res = await fetch(`${process.env.RELAY_API_URL}${path}`, {
      method,
      headers: { ...(form ? {} : { "content-type": "application/json" }), authorization: `Bearer ${session.access_token}` },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { error: json?.error?.message ?? "Something went wrong. Try again." };
    // e.g. RELAY_API_URL points at this app and the reply is a login page.
    if (json === null) return { error: `RELAY_API_URL (${process.env.RELAY_API_URL}) didn’t answer like the Relay API.` };
    return { data: json as T };
  } catch {
    return { error: "Can’t reach the Relay server. Is it running?" };
  }
}
