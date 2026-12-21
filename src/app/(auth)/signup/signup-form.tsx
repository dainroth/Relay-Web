"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { signup } from "../actions";
import { passwordOk, passwordRules } from "../password";
import { Cta, Note, fieldClass, labelClass } from "../ui";

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, {});
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (state.sent && state.botUrl) window.location.assign(state.botUrl);
  }, [state.sent, state.botUrl]);

  if (state.sent) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">Welcome, {state.name}</h1>
        <p className="text-[15px] leading-normal text-[#3D4555]">
          No email is sent. Open the bot, press <strong>Start</strong>, then <strong>Confirm account</strong>. That locks{" "}
          <strong>@{state.telegram}</strong> to <strong>{state.email}</strong>.
        </p>
        {state.botUrl && (
          <a
            href={state.botUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#229ED9] px-5 text-[15px] font-bold text-white"
          >
            Open the bot and press Start
          </a>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[34px] font-extrabold tracking-[-0.03em]">Create your account</h1>
        <p className="text-[15px] leading-normal text-[#3D4555]">Free for your team. No card needed.</p>
      </div>
      <form action={action} className="flex flex-col gap-3.5">
        {state.error && <Note>{state.error}</Note>}
        <label className={labelClass}>
          Your name
          <input
            name="name"
            type="text"
            required
            pattern=".*\S.*"
            autoComplete="name"
            defaultValue={state.name}
            aria-describedby="name-error"
            className={fieldClass}
          />
          <span id="name-error" className="field-error">Add your name.</span>
        </label>
        <label className={labelClass}>
          Work email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={state.email}
            aria-describedby="email-error"
            className={fieldClass}
          />
          <span id="email-error" className="field-error">Enter a valid email, like name@team.com.</span>
        </label>
        <label className={labelClass}>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              // Blocks submit until every rule passes.
              e.target.setCustomValidity(passwordOk(e.target.value) ? "" : "The password doesn’t meet all the rules.");
            }}
            aria-describedby="password-rules"
            className={fieldClass}
          />
          <ul id="password-rules" className="flex flex-col gap-1.5 pt-1 text-sm font-medium">
            {passwordRules.map(([label, test]) => {
              const met = test(password);
              return (
                <li key={label} className={`flex items-center gap-2 ${met ? "text-[#15803D]" : "text-muted"}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={met ? "M5 12l5 5 9-10" : "M6 6l12 12M18 6L6 18"} />
                  </svg>
                  {label}
                  <span className="sr-only">{met ? "(done)" : "(not yet)"}</span>
                </li>
              );
            })}
          </ul>
        </label>
        <label className={labelClass}>
          <span className="flex items-center gap-2">
            Telegram username
          </span>
          <input
            name="telegram"
            type="text"
            placeholder="@username"
            required
            autoCapitalize="none"
            spellCheck={false}
            pattern="@?[A-Za-z0-9_]{5,32}"
            defaultValue={state.telegram}
            aria-describedby="telegram-error telegram-hint"
            className={fieldClass}
          />
          <span id="telegram-error" className="field-error">Use 5–32 letters, numbers or _.</span>
          <span id="telegram-hint" className="text-xs font-medium">
            Confirmation goes here, not to email. You must press Start in the bot.
          </span>
        </label>
        <Cta pending={pending}>Create account</Cta>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-brand hover:text-[#1F55C4]">
          Log in
        </Link>
      </p>
    </>
  );
}
