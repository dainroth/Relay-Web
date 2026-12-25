"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  launchedFromTelegram,
  loadTelegramScript,
  pathFromStartParam,
  telegramApp,
  type TelegramWebApp,
} from "@/lib/telegram";

async function waitForTelegram(): Promise<TelegramWebApp | null> {
  if (!launchedFromTelegram()) return null;
  await loadTelegramScript();
  for (let i = 0; i < 40; i += 1) {
    if (window.Telegram?.WebApp) return telegramApp();
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return telegramApp();
}

export function TelegramMiniApp() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const app = await waitForTelegram();
      if (!app || cancelled) return;

      app.ready();
      app.expand();
      app.setHeaderColor?.("#2F6FEB");
      app.setBackgroundColor?.("#EEF3FB");
      document.documentElement.classList.add("telegram-mini-app");

      const supabase = createClient();
      const next = pathFromStartParam(app.initDataUnsafe?.start_param);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        const response = await fetch("/api/auth/telegram-mini-app", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData: app.initData }),
        });
        const payload = (await response.json().catch(() => null)) as {
          accessToken?: string;
          refreshToken?: string;
          startParam?: string | null;
          error?: { message?: string };
        } | null;
        if (!response.ok || !payload?.accessToken || !payload.refreshToken) {
          if (!cancelled) setMessage(payload?.error?.message ?? "Could not sign in with Telegram.");
          return;
        }
        const { error } = await supabase.auth.setSession({
          access_token: payload.accessToken,
          refresh_token: payload.refreshToken,
        });
        if (error) {
          if (!cancelled) setMessage(error.message);
          return;
        }
        window.location.assign(pathFromStartParam(payload.startParam) || next);
        return;
      }

      if (next !== "/" && window.location.pathname === "/") window.location.assign(next);
    })().catch(() => {
      if (!cancelled) setMessage("Could not sign in with Telegram.");
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!message) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-[#15171C] px-4 py-3 text-center text-sm font-semibold text-white">
      {message}{" "}
      <a href="/login" className="underline">
        Log in
      </a>
    </div>
  );
}
