import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { safeNext } from "@/lib/safe-next";
import { AuthShell, Note } from "../ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · Relay" };

async function Form({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { error, next } = await searchParams;
  return (
    <>
      {error === "link" && (
        <Note>
          That link expired or was already used. Log in, or ask for a new link.
        </Note>
      )}
      <LoginForm next={safeNext(next)} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell
      lead="Welcome back. Your cuts are"
      highlight="waiting."
      blurb="Notes, approvals and new batches from your team, all in one place."
      badge="Good to see you"
    >
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[34px] font-extrabold tracking-[-0.03em]">
          Log in
        </h1>
        <p className="text-[15px] text-[#3D4555]">
          Video review for your team.
        </p>
      </div>
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
      <p className="border-t border-[#ECEEF3] pt-4 text-center text-sm text-muted">
        New to Relay?{" "}
        <Link
          href="/signup"
          className="font-bold text-brand hover:text-[#1F55C4]"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
