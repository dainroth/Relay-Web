import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinForm } from "../../join-form";

export const metadata: Metadata = { title: "Join a project · Relay" };

// Joining is a button, not automatic, so link previews (e.g. Telegram's) never join anyone.
export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <section className="mx-auto flex w-full max-w-[560px] flex-col gap-6 rounded-[40px] bg-white p-8 sm:p-12">
      <h1 className="text-4xl font-extrabold tracking-[-0.03em]">You’re invited</h1>
      <p className="text-lg text-[#3D4555]">Someone shared a Relay project with you. Join to see its videos.</p>
      <Suspense>
        <Form params={params} />
      </Suspense>
    </section>
  );
}

async function Form({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  return <JoinForm token={token} />;
}
