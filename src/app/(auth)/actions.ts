"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { passwordOk } from "./password";

export type AuthState = {
  error?: string;
  sent?: boolean;
  botUrl?: string;
  name?: string;
  email?: string;
  telegram?: string;
};

// Supabase checks this against the project's allowed redirect URLs.
async function callbackUrl(next = "/") {
  const url = `${(await headers()).get("origin")}/auth/callback`;
  return next === "/" ? url : `${url}?next=${encodeURIComponent(next)}`;
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = text(formData, "email");
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();

  if (formData.get("mode") === "link") {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: await callbackUrl(next), shouldCreateUser: false },
    });
    // otp_disabled = no account with this email; say "sent" anyway so emails can't be probed.
    if (error && error.code !== "otp_disabled") return { email, error: error.message };
    return { email, sent: true };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password") ?? ""),
  });
  if (error) {
    return {
      email,
      error: error.code === "invalid_credentials" ? "Wrong email or password." : error.message,
    };
  }
  redirect(next);
}

// As a form action it can send people back to a page after they log in again (e.g. an invite's "Not you?").
export async function logout(formData?: FormData) {
  await (await createClient()).auth.signOut();
  const next = safeNext(formData?.get("next"));
  redirect(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
}

export async function signup(_: AuthState, formData: FormData): Promise<AuthState> {
  const name = text(formData, "name");
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const telegram = text(formData, "telegram").replace(/^@/, "");
  const back = { name, email, telegram };

  if (!name) return { ...back, error: "Add your name." };
  if (!passwordOk(password)) return { ...back, error: "The password doesn’t meet all the rules." };
  if (!/^[A-Za-z0-9_]{5,32}$/.test(telegram)) {
    return { ...back, error: "Add the Telegram username that will confirm this account." };
  }

  const api = process.env.RELAY_API_URL ?? "http://localhost:3000";
  let response: Response;
  try {
    response = await fetch(`${api}/api/auth/telegram-signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, password, telegram }),
    });
  } catch {
    return { ...back, error: "The API on port 3000 is not running." };
  }
  const payload = (await response.json().catch(() => null)) as { error?: { message?: string }; botUrl?: string } | null;
  if (!response.ok || !payload?.botUrl) {
    return { ...back, error: payload?.error?.message ?? "Could not start Telegram confirmation." };
  }
  return { ...back, sent: true, botUrl: payload.botUrl };
}
