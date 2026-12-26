"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { cancelInvite, inviteByEmail, removeMember, resetInviteLink, saveTelegram, setNotification, setRole } from "../../../actions";

export type Role = "editor" | "reviewer" | "admin";
export const roleBadge: Record<Role, string> = {
  editor: "bg-[#FFE1E8] text-[#A0234A]",
  reviewer: "bg-brand text-white",
  admin: "bg-ink text-lime",
};
const chip = (on: boolean) =>
  `min-h-10 cursor-pointer rounded-full px-3.5 text-[13px] font-bold ${on ? "bg-ink text-white" : "bg-field text-ink"}`;

type Pending = { id: string; email: string; role: Role; createdAt: string };

export function InvitePanel({
  projectId,
  origin,
  links,
  pending,
  loadError,
}: {
  projectId: string;
  origin: string;
  links: Record<"reviewer" | "editor", string | null>;
  pending: Pending[];
  loadError?: string;
}) {
  const [role, setRole] = useState<"reviewer" | "editor">("reviewer");
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [resetting, startReset] = useTransition();
  const [resetMessage, setResetMessage] = useState<{ text: string; bad?: boolean }>();
  const [state, action, sending] = useActionState(inviteByEmail, {});
  const [cancelling, startCancel] = useTransition();
  const [cancelError, setCancelError] = useState<string>();
  const url = links[role] ? `${origin}/join/${links[role]}` : "";

  return (
    <div className="flex flex-col gap-3.5 rounded-3xl bg-[#EEF3FB] p-[18px]">
      <div className="flex flex-wrap items-center gap-2.5">
        <span aria-hidden className="flex size-9 items-center justify-center rounded-xl bg-lime">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15171C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9" cy="8" r="3.5" />
            <path d="M3 20c1-3.5 3.5-5 6-5s5 1.5 6 5M16 11h5M18.5 8.5v5" />
          </svg>
        </span>
        <h2 className="text-[17px] font-extrabold">Invite people</h2>
        <span className="flex-1" />
        <span id="invite-role-label" className="text-[13px] font-semibold text-muted">
          People who join with the link are
        </span>
        <div role="radiogroup" aria-labelledby="invite-role-label" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1">
          {(["reviewer", "editor"] as const).map((r) => (
            <button
              key={r}
              role="radio"
              aria-checked={role === r}
              onClick={() => {
                setRole(r);
                setCopied(false);
                setAsking(false);
                setResetMessage(undefined);
              }}
              className={`min-h-10 cursor-pointer rounded-full px-3.5 text-[13px] font-bold capitalize ${role === r ? "bg-ink text-white" : "text-ink"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <p role="alert" className="rounded-2xl bg-[#FFF1F0] px-4 py-3 text-sm">
          Couldn’t load the invite link: {loadError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          href={url ? `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent("Join our project on Relay")}` : undefined}
          aria-disabled={!url}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-[50px] flex-[1_1_220px] items-center justify-center gap-2.5 rounded-full bg-[#0F7BBF] text-[15px] font-extrabold text-white aria-disabled:opacity-50"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden>
            <path d="M21.5 4.2L2.9 11.4c-1 .4-1 1.6 0 1.9l4.7 1.5 1.8 5.6c.3.8 1.3 1 1.9.4l2.6-2.5 4.9 3.6c.7.5 1.7.1 1.9-.7l3-14.9c.2-1-.8-1.8-1.7-1.4z" />
          </svg>
          Share invite in Telegram
        </a>
        <input
          readOnly
          value={url}
          aria-label="Invite link"
          className="min-h-[50px] min-w-0 flex-[2_1_240px] rounded-[14px] bg-white px-3.5 text-[15px] font-semibold"
        />
        <button
          disabled={!url}
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
          className={`min-h-[50px] cursor-pointer rounded-[14px] px-[18px] text-[15px] font-extrabold disabled:cursor-not-allowed disabled:opacity-50 ${copied ? "bg-lime text-ink" : "bg-ink text-white"}`}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <button disabled={!url || asking} onClick={() => setAsking(true)} className="min-h-[50px] cursor-pointer rounded-[14px] bg-white px-[18px] text-[15px] font-extrabold disabled:cursor-not-allowed disabled:opacity-50">
          Reset link
        </button>
      </div>
      {asking && (
        <div role="alertdialog" aria-label={`Reset the ${role} link?`} className="flex flex-wrap items-center gap-3 rounded-[22px] bg-[#FFEDEB] px-4 py-3">
          <p className="flex-[1_1_260px] text-sm leading-snug">
            <strong>Reset the {role} link?</strong> The old one stops working right away. People who haven’t joined yet need the new one.
          </p>
          <button onClick={() => setAsking(false)} className="min-h-10 cursor-pointer rounded-full bg-white px-4 text-[13px] font-bold">
            Keep it
          </button>
          <button
            disabled={resetting}
            onClick={() =>
              startReset(async () => {
                const { error } = await resetInviteLink(projectId, role);
                setResetMessage(error ? { text: error, bad: true } : { text: "New link ready. The old one no longer works." });
                setAsking(false);
                setCopied(false);
              })
            }
            className="min-h-10 cursor-pointer rounded-full bg-[#B42318] px-4 text-[13px] font-bold text-white disabled:opacity-60"
          >
            {resetting ? "Resetting…" : "Reset link"}
          </button>
        </div>
      )}
      {resetMessage && (
        <p role="status" className={`text-sm font-semibold ${resetMessage.bad ? "text-[#B42318]" : "text-[#3A5A00]"}`}>
          {resetMessage.text}
        </p>
      )}

      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="projectId" value={projectId} />
        <input
          type="email"
          name="email"
          required
          placeholder="Or invite by email: name@team.com"
          aria-label="Email to invite"
          className="field min-h-[50px] min-w-0 flex-[1_1_240px] rounded-[14px] bg-white px-3.5 text-[15px] font-semibold"
        />
        <select name="role" aria-label="Role for the email invite" className="field min-h-[50px] cursor-pointer rounded-[14px] bg-white px-3.5 text-[15px] font-semibold">
          <option value="reviewer">Reviewer</option>
          <option value="editor">Editor</option>
          <option value="admin">Admin</option>
        </select>
        <button disabled={sending} className="min-h-[50px] cursor-pointer rounded-[14px] bg-ink px-5 text-[15px] font-extrabold text-white disabled:opacity-70">
          {sending ? "Sending…" : "Send invite"}
        </button>
      </form>
      {(state.error || state.sent || cancelError) && (
        <p role="status" className={`text-sm font-semibold ${state.error || cancelError ? "text-[#B42318]" : "text-[#3A5A00]"}`}>
          {state.error ?? cancelError ?? state.sent}
        </p>
      )}

      {pending.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[13px] font-bold text-muted">Waiting to join</h3>
          {pending.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-white py-2 pr-2 pl-3.5">
              <span className="flex-[1_1_160px] text-sm font-bold">{i.email}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold capitalize ${roleBadge[i.role]}`}>{i.role}</span>
              <span className="text-xs text-muted">Sent {new Date(i.createdAt).toLocaleDateString()}</span>
              <button
                disabled={cancelling}
                onClick={() => startCancel(async () => setCancelError((await cancelInvite(projectId, i.id)).error))}
                aria-label={`Cancel invite for ${i.email}`}
                className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-field text-muted disabled:opacity-60"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">The link works for 7 days. New people get their role from the link, and you can change it later. Admins can only be invited by email.</p>
    </div>
  );
}

type Member = { id: string; name: string; initials: string; telegram: string; role: Role; you: boolean };

export function Members({ projectId, members }: { projectId: string; members: Member[] }) {
  const [filter, setFilter] = useState<Role | "all">("all");
  const count = (r: Role) => members.filter((m) => m.role === r).length;
  const filters: [Role | "all", string][] = [
    ["all", `All ${members.length}`],
    ["editor", `Editors ${count("editor")}`],
    ["reviewer", `Reviewers ${count("reviewer")}`],
    ["admin", `Admins ${count("admin")}`],
  ];

  return (
    <>
      <div role="group" aria-label="Filter members" className="flex flex-wrap gap-1.5">
        {filters.map(([key, label]) => (
          <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)} className={chip(filter === key)}>
            {label}
          </button>
        ))}
      </div>
      <ul>
        {members
          .filter((m) => filter === "all" || m.role === filter)
          .map((m) => (
            <MemberRow key={m.id} projectId={projectId} member={m} lastAdmin={m.role === "admin" && count("admin") === 1} />
          ))}
      </ul>
    </>
  );
}

const can: Record<Role, string> = {
  admin: "manage the team and Telegram, and do everything editors and reviewers can",
  editor: "upload videos and fix notes, but not approve videos or manage the team",
  reviewer: "leave notes and approve videos, but not upload or manage the team",
};

function MemberRow({ projectId, member: m, lastAdmin }: { projectId: string; member: Member; lastAdmin: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [ask, setAsk] = useState<Role | "remove">("remove");
  const [changeError, setChangeError] = useState<string>();
  const [changing, startChange] = useTransition();
  const who = m.you ? "you" : m.name;

  const open = (what: Role | "remove") => {
    setAsk(what);
    setChangeError(undefined);
    dialog.current?.showModal();
  };
  const confirm = () =>
    startChange(async () => {
      const { error } = ask === "remove" ? await removeMember(projectId, m.id) : await setRole(projectId, m.id, ask);
      setChangeError(error);
      if (!error) dialog.current?.close();
    });
  const [value, setValue] = useState(m.telegram ? `@${m.telegram}` : "");
  const [error, setError] = useState<string>();
  const [saving, startSave] = useTransition();
  const has = value.replace(/^@/, "").trim() !== "";

  const save = () => {
    if (value.replace(/^@/, "").trim() === m.telegram) return;
    startSave(async () => setError((await saveTelegram(projectId, m.id, value)).error));
  };

  return (
    <li className="flex flex-wrap items-center gap-3.5 border-t border-[#ECEEF3] px-1 py-3">
      <span aria-hidden className={`flex size-[42px] shrink-0 items-center justify-center rounded-full text-sm font-bold ${roleBadge[m.role]}`}>
        {m.initials}
      </span>
      <span className="min-w-0 flex-[1_1_180px] text-[15px] font-bold">
        {m.name}
        {m.you && " (you)"}
      </span>
      <label className="flex flex-[0_1_230px] flex-col gap-1 text-xs font-semibold text-muted">
        Telegram username
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder="@username"
          aria-invalid={!!error}
          className="field min-h-10 rounded-xl px-3 text-sm font-semibold text-ink"
        />
        <span role={error ? "alert" : undefined} className={error ? "text-[#B42318]" : has ? "text-muted" : "text-[#9A3F00]"}>
          {error ?? (saving ? "Saving…" : has ? "Used for @mentions in the group" : "No username: won’t be @mentioned")}
        </span>
      </label>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <select
            value={m.role}
            disabled={lastAdmin}
            onChange={(e) => open(e.target.value as Role)}
            aria-label={`Role of ${m.name}`}
            className={`min-h-10 cursor-pointer rounded-full px-3.5 text-[13px] font-bold disabled:cursor-not-allowed ${roleBadge[m.role]}`}
          >
            {(["admin", "editor", "reviewer"] as const).map((r) => (
              <option key={r} value={r} className="bg-white text-ink">
                {r[0].toUpperCase() + r.slice(1)}
              </option>
            ))}
          </select>
          <button
            disabled={lastAdmin}
            onClick={() => open("remove")}
            aria-label={`Remove ${m.name}`}
            className="min-h-10 cursor-pointer rounded-full bg-field px-3.5 text-[13px] font-bold text-[#B42318] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Remove
          </button>
        </div>
        {lastAdmin && <span className="text-xs font-semibold text-muted">Only admin: add another first</span>}
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`confirm-${m.id}`}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[min(100%-2rem,560px)] rounded-[32px] bg-white p-0 text-ink backdrop:bg-ink/55"
      >
        <div className="flex flex-col gap-4 p-7">
          <h2 id={`confirm-${m.id}`} className="text-[26px] leading-tight font-extrabold tracking-tight">
            {ask === "remove" ? `Remove ${who} from this project?` : `Make ${who} ${ask === "reviewer" ? "a" : "an"} ${ask}?`}
          </h2>
          <p className="leading-normal text-[#3D4555]">
            {ask === "remove"
              ? `${m.you ? "You" : "They"} lose access right away. Notes, replies and videos stay. Reset the invite links too if they shouldn’t be able to join again.`
              : `${m.you ? "You" : "They"} will be able to ${can[ask]}.`}
          </p>
          {changeError && (
            <p role="alert" className="text-sm font-semibold text-[#B42318]">
              {changeError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
            <button type="button" onClick={() => dialog.current?.close()} className="min-h-12 cursor-pointer rounded-full bg-field px-5.5 text-[15px] font-semibold">
              Cancel
            </button>
            <button
              type="button"
              disabled={changing}
              onClick={confirm}
              className={`min-h-12 cursor-pointer rounded-full px-5.5 text-[15px] font-bold disabled:cursor-wait disabled:opacity-70 ${ask === "remove" ? "bg-[#B42318] text-white" : "bg-lime"}`}
            >
              {changing ? "Saving…" : ask === "remove" ? "Remove" : "Change role"}
            </button>
          </div>
        </div>
      </dialog>
    </li>
  );
}

const events = [
  ["batch_ready", "New batch ready", "One message per batch, when the editor clicks Upload and send"],
  ["revisions_requested", "Changes asked", "Mentions the editor"],
  ["approved", "Approved", "Tells editor and marketing"],
  ["new_comment", "New comments", "Bundled, at most every 5 min"],
] as const;

export function TelegramSwitches({ projectId, enabled }: { projectId: string; enabled: Record<string, boolean> }) {
  const [on, setOn] = useState(enabled);
  const [error, setError] = useState<string>();
  const [, startSave] = useTransition();

  const toggle = (type: string) => {
    const next = !on[type];
    setOn({ ...on, [type]: next });
    startSave(async () => {
      const { error } = await setNotification(projectId, type, next);
      setError(error);
      if (error) setOn((o) => ({ ...o, [type]: !next })); // put the switch back
    });
  };

  return (
    <div className="relative flex flex-col gap-1 rounded-[20px] bg-white px-3.5 py-1.5 text-ink">
      {events.map(([type, label, hint]) => (
        <button
          key={type}
          role="switch"
          aria-checked={on[type]}
          onClick={() => toggle(type)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-semibold"
        >
          <span className="flex flex-col gap-0.5">
            {label}
            <span className="text-xs font-medium text-muted">{hint}</span>
          </span>
          <span className={`flex h-7 w-[46px] shrink-0 rounded-full p-[3px] ${on[type] ? "justify-end bg-brand" : "justify-start bg-[#C9CED8]"}`}>
            <span className={`size-[22px] rounded-full ${on[type] ? "bg-lime" : "bg-white"}`} />
          </span>
        </button>
      ))}
      {error && (
        <p role="alert" className="pb-2 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </div>
  );
}
