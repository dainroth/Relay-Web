"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signup } from "../actions";
import { passwordOk, passwordRules } from "../password";
import { Cta, Note, fieldClass, labelClass } from "../ui";

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, {});
  const [password, setPassword] = useState("");

  if (state.sent) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">Welcome, {state.name}</h1>
        <p className="text-[15px] leading-normal text-[#3D4555]">
          We sent a confirmation link to <strong>{state.email}</strong>. Open it on this device to finish signing up.
        </p>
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
            <span className="rounded-full bg-[#E6EEFD] px-2 py-0.5 text-[11px] font-bold text-brand-ink">Optional</span>
          </span>
          <input
            name="telegram"
            type="text"
            placeholder="@username"
            autoCapitalize="none"
            spellCheck={false}
            pattern="@?[A-Za-z0-9_]{5,32}"
            defaultValue={state.telegram}
            aria-describedby="telegram-error telegram-hint"
            className={fieldClass}
          />
          <span id="telegram-error" className="field-error">Use 5–32 letters, numbers or _.</span>
          <span id="telegram-hint" className="text-xs font-medium">
            So the bot can @mention you in the team group.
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
