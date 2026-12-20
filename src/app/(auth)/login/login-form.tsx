"use client";

import { useActionState, useState } from "react";
import { login } from "../actions";
import { Cta, Note, fieldClass, labelClass } from "../ui";

type Mode = "password" | "link";
const modes: [Mode, string][] = [
  ["password", "Password"],
  ["link", "Email me a link"],
];

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<Mode>("password");
  const [round, setRound] = useState(0);

  return (
    <>
      <div
        role="group"
        aria-label="How to log in"
        className="grid grid-cols-2 gap-1 rounded-full bg-field p-1"
      >
        {modes.map(([m, label]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 cursor-pointer rounded-full text-sm font-bold ${mode === m ? "bg-ink text-white" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* key resets the form's result when switching mode or starting over */}
      <Form
        key={`${mode}-${round}`}
        mode={mode}
        next={next}
        onReset={() => setRound((r) => r + 1)}
      />
    </>
  );
}

function Form({ mode, next, onReset }: { mode: Mode; next: string; onReset: () => void }) {
  const [state, action, pending] = useActionState(login, {});

  if (state.sent) {
    return (
      <div
        role="status"
        className="flex flex-col gap-2.5 rounded-[22px] bg-[#F2FBDF] p-[18px]"
      >
        <span className="text-lg font-extrabold">Check your email</span>
        <span className="text-sm leading-normal text-[#3D4555]">
          If <strong>{state.email}</strong> has a Relay account, a login link is
          on its way. It works once.
        </span>
        <button
          type="button"
          onClick={onReset}
          className="min-h-11 cursor-pointer self-start text-sm font-bold text-brand-ink"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3.5">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <Note>
          <strong>{state.error}</strong>
          {mode === "password" && " Try again, or switch to “Email me a link”."}
        </Note>
      )}
      <label className={labelClass}>
        Email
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
      {mode === "password" && (
        <label className={labelClass}>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            aria-invalid={!!state.error}
            aria-describedby="password-error"
            className={fieldClass}
          />
          <span id="password-error" className="field-error">Enter your password.</span>
        </label>
      )}
      <Cta pending={pending}>
        {mode === "password" ? "Log in" : "Send me a login link"}
      </Cta>
    </form>
  );
}
