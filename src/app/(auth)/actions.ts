"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { passwordOk } from "./password";

export type AuthState = {
  error?: string;
  sent?: boolean;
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

export async function logout() {
  await (await createClient()).auth.signOut();
  redirect("/login");
}

export async function signup(_: AuthState, formData: FormData): Promise<AuthState> {
  const name = text(formData, "name");
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const telegram = text(formData, "telegram").replace(/^@/, "");
  const back = { name, email, telegram };

  if (!name) return { ...back, error: "Add your name." };
  if (!passwordOk(password)) return { ...back, error: "The password doesn’t meet all the rules." };
  if (telegram && !/^[A-Za-z0-9_]{5,32}$/.test(telegram)) {
    return { ...back, error: "That Telegram username doesn’t look right (5–32 letters, numbers or _)." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Keys match handle_new_user() in Relay/supabase (it copies full_name into public.users).
      data: { full_name: name, telegram_username: telegram || null },
      emailRedirectTo: await callbackUrl(),
    },
  });
  if (error) return { ...back, error: error.message };
  if (data.session) redirect("/"); // email confirmation is off in this Supabase project
  return { ...back, sent: true };
}
