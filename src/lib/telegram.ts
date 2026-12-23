export type TelegramWebApp = {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function telegramApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  const app = window.Telegram?.WebApp;
  return app?.initData ? app : null;
}

export function launchedFromTelegram(): boolean {
  if (typeof window === "undefined") return false;
  const haystack = `${window.location.search}${window.location.hash}`;
  return haystack.includes("tgWebAppData") || haystack.includes("tgWebAppVersion");
}

export function loadTelegramScript(): Promise<void> {
  if (window.Telegram?.WebApp) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-relay-telegram="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Telegram script failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.dataset.relayTelegram = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Telegram script failed"));
    document.head.appendChild(script);
  });
}

export function pathFromStartParam(startParam: string | null | undefined): string {
  const raw = String(startParam ?? "").trim();
  const project = raw.match(/^p([0-9a-f]{32})$/i);
  if (!project) return "/";
  const hex = project[1].toLowerCase();
  return `/projects/${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
