"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { disconnectTelegram, sendTelegramTest } from "../../../actions";
import { telegramStyle, type TelegramState } from "../../../telegram-status";

export type Group = { state: TelegramState; title: string | null; error: string | null; addUrl: string | null; setupError: string | null };

const button = "flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-bold disabled:cursor-wait disabled:opacity-60";

export function TelegramGroup({ projectId, group, loadError }: { projectId: string; group?: Group; loadError?: string }) {
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  const [busy, start] = useTransition();
  const on = group?.state === "on";

  // The bot connects the group on its own, so look for it after "Add bot to group" for two minutes.
  useEffect(() => {
    if (!waiting || on) return;
    const check = setInterval(() => document.visibilityState === "visible" && router.refresh(), 4000);
    const stop = setTimeout(() => {
      setWaiting(false);
      setMessage({ text: "No answer from the group yet. Try again, or check that the bot is running.", bad: true });
    }, 120_000);
    return () => {
      clearInterval(check);
      clearTimeout(stop);
    };
  }, [waiting, on, router]);

  if (!group)
    return (
      <p role="alert" className="relative rounded-[20px] bg-white px-3.5 py-3 text-sm text-ink">
        Couldn’t check Telegram: {loadError}
      </p>
    );

  const add = (label: string) =>
    group.addUrl ? (
      <a
        href={group.addUrl}
        target="_blank"
        rel="noreferrer"
        onClick={() => {
          setMessage(undefined);
          setWaiting(true);
        }}
        className={`${button} bg-lime text-ink`}
      >
        {label}
      </a>
    ) : (
      <p className="text-sm font-semibold text-[#B42318]">{group.setupError}</p>
    );

  return (
    <div className="relative flex flex-col gap-3 rounded-[20px] bg-white p-3.5 text-ink">
      {group.state === "off" ? (
        <>
          <p className="text-sm font-bold">Connect a Telegram group</p>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-[13px] leading-snug">
            <li>Press “Add bot to group” and pick your team’s group.</li>
            <li>Confirm in Telegram. You need to be allowed to add members there.</li>
            <li>Come back here. The group shows up in a few seconds.</li>
          </ol>
          {add("Add bot to group")}
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-xs text-muted">Group</span>
              <span className="truncate text-sm font-bold">{group.title ?? "Name not available"}</span>
            </span>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${telegramStyle[group.state]}`}>{on ? "Connected" : "Error"}</span>
          </div>
          {group.error && <p className="text-sm font-semibold text-[#9A3F00]">{group.error}</p>}
          {asking ? (
            <div role="alertdialog" aria-label="Disconnect the Telegram group?" className="flex flex-col gap-2.5 rounded-2xl bg-[#FFEDEB] p-3">
              <p className="text-sm leading-snug">
                <strong>Disconnect this group?</strong> Relay stops posting there, and messages still waiting won’t be sent. The bot stays in the group until someone removes it.
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setAsking(false)} className={`${button} bg-white`}>
                  Keep it
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    start(async () => {
                      const { error } = await disconnectTelegram(projectId);
                      setMessage(error ? { text: error, bad: true } : undefined);
                      setAsking(false);
                      setWaiting(false);
                    })
                  }
                  className={`${button} bg-[#B42318] text-white`}
                >
                  {busy ? "Disconnecting…" : "Disconnect"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {!on && add("Add bot again")}
              <button
                disabled={busy}
                onClick={() =>
                  start(async () => {
                    const { error } = await sendTelegramTest(projectId);
                    setMessage(error ? { text: error, bad: true } : { text: "Test message sent. Check the group." });
                  })
                }
                className={`${button} bg-ink text-white`}
              >
                {busy ? "Sending…" : "Send test message"}
              </button>
              <button disabled={busy} onClick={() => setAsking(true)} className={`${button} bg-field`}>
                Disconnect
              </button>
            </div>
          )}
        </>
      )}
      {waiting && !on && <p role="status" className="text-sm text-muted">Waiting for Telegram…</p>}
      {message && (
        <p role="status" className={`text-sm font-semibold ${message.bad ? "text-[#B42318]" : "text-[#3A5A00]"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
