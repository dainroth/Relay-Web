"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { createProject } from "../../actions";
import { projectColors } from "../../colors";

const roles = [
  ["reviewer", "Reviewer"],
  ["editor", "Editor"],
] as const;

export function NewProjectForm() {
  const [state, action, pending] = useActionState(createProject, {});
  const [role, setRole] = useState("reviewer");
  const [emails, setEmails] = useState<string[]>([]);
  const emailRef = useRef<HTMLInputElement>(null);
  const roleLabel = roles.find(([value]) => value === role)?.[1];

  if (state.inviteUrl) return <Created name={state.name!} url={state.inviteUrl} invited={state.invited ?? 0} />;

  function addEmail() {
    const input = emailRef.current!;
    const email = input.value.trim().toLowerCase();
    if (!email || !input.checkValidity()) return input.reportValidity();
    if (!emails.includes(email)) setEmails([...emails, email]);
    input.value = "";
  }

  return (
    <form action={action} className="mx-auto flex w-full max-w-[760px] flex-col gap-6 rounded-[40px] bg-white p-6 sm:p-10">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">New project</h1>
          <p className="text-lg text-[#3D4555]">One project per brand or client. You’ll be its admin.</p>
        </div>
        <Link href="/" aria-label="Close" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-field">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
      </div>

      <label className="flex flex-col gap-2 text-[13px] font-semibold text-muted">
        Project name
        <input
          name="name"
          required
          maxLength={80}
          pattern=".*\S.*"
          autoComplete="off"
          defaultValue={state.name}
          aria-describedby="name-error"
          className="field min-h-14 rounded-2xl px-4 text-lg font-semibold text-ink"
        />
        <span id="name-error" className="field-error">
          Give the project a name.
        </span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-semibold text-muted">Color</legend>
        <div className="flex flex-wrap gap-3">
          {projectColors.map(([hex, label], i) => (
            <label
              key={hex}
              className="size-14 cursor-pointer rounded-2xl ring-ink ring-offset-2 has-checked:ring-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-brand"
              style={{ background: hex }}
            >
              <input
                type="radio"
                name="color"
                value={hex}
                defaultChecked={state.color ? state.color === hex : i === 0}
                className="sr-only"
              />
              <span className="sr-only">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <section className="flex flex-col gap-4 rounded-[28px] bg-[#EEF3FB] p-5" aria-labelledby="invite-heading">
        <h2 id="invite-heading" className="flex items-center gap-3 text-xl font-extrabold">
          Invite your team
          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-brand-ink">Optional</span>
        </h2>

        <label className="flex flex-col gap-2 text-sm font-semibold text-muted">
          People you invite join as
          <select
            name="inviteRole"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="field min-h-12 rounded-2xl px-3 font-semibold text-ink"
          >
            {roles.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-3">
          <label htmlFor="invite-email" className="sr-only">
            Invite by email
          </label>
          <input
            id="invite-email"
            ref={emailRef}
            type="email"
            placeholder="name@team.com"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault(); // Enter adds the email instead of submitting the form
                addEmail();
              }
            }}
            className="field min-h-13 min-w-0 flex-1 rounded-2xl px-4 font-semibold"
          />
          <button type="button" onClick={addEmail} className="min-h-13 cursor-pointer rounded-2xl bg-ink px-6 font-extrabold text-white">
            Add
          </button>
        </div>

        {emails.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {emails.map((email) => (
              <li key={email} className="flex items-center gap-2 rounded-full bg-white py-1 pr-1 pl-4 font-bold">
                <input type="hidden" name="emails" value={email} />
                {email}
                <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-xs text-[#4B2BB0]">{roleLabel}</span>
                <button
                  type="button"
                  aria-label={`Remove ${email}`}
                  onClick={() => setEmails(emails.filter((e) => e !== email))}
                  className="flex size-9 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-field"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="text-sm text-muted">You’ll get an invite link to share once the project is created. It works for 7 days.</p>
      </section>

      {state.error && (
        <div role="alert" className="rounded-[18px] bg-[#FFF1F0] px-4 py-3 text-sm">
          <strong>Couldn’t create the project.</strong> {state.error}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-[#ECEEF3] pt-6">
        <Link href="/" className="flex min-h-13 items-center rounded-full bg-field px-6 font-bold">
          Cancel
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="min-h-14 cursor-pointer rounded-full bg-lime px-8 text-lg font-extrabold disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Creating…" : "Create project"}
        </button>
      </div>
    </form>
  );
}

function Created({ name, url, invited }: { name: string; url: string; invited: number }) {
  const [copied, setCopied] = useState(false);
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Join ${name} on Relay`)}`;

  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-6 rounded-[40px] bg-white p-6 sm:p-10">
      <div role="status" className="flex flex-col gap-2">
        <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">{name} is ready</h1>
        <p className="text-lg text-[#3D4555]">
          Share this link so your team can join. It works for 7 days.
          {invited > 0 && " People you invited by email are added once they sign in with that email."}
        </p>
      </div>

      <a
        href={share}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-14 items-center justify-center gap-3 rounded-full bg-[#0F7BC0] text-lg font-extrabold text-white hover:bg-[#0B6AA6]"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M21.5 4.2L2.9 11.4c-1 .4-1 1.6 0 1.9l4.7 1.5 1.8 5.6c.3.8 1.3 1 1.9.4l2.6-2.5 4.9 3.6c.7.5 1.7.1 1.9-.7l3-14.9c.2-1-.8-1.8-1.7-1.4z" />
        </svg>
        Share invite in Telegram
      </a>

      <div className="flex gap-3">
        <input
          readOnly
          value={url}
          aria-label="Invite link"
          onFocus={(e) => e.target.select()}
          className="field min-h-13 min-w-0 flex-1 rounded-2xl px-4 font-semibold"
        />
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
          className="min-h-13 cursor-pointer rounded-2xl bg-ink px-6 font-extrabold text-white"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <Link href="/" className="flex min-h-14 items-center justify-center rounded-full bg-lime text-lg font-extrabold">
        Go to my projects
      </Link>
    </section>
  );
}
