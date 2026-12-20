import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "New batch · Relay" };

export default function UploadPage({ params }: PageProps<"/projects/[id]/upload">) {
  return (
    <Suspense fallback={<p className="text-center text-muted">Loading…</p>}>
      <Upload params={params} />
    </Suspense>
  );
}

async function Upload({ params }: { params: PageProps<"/projects/[id]/upload">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("user_roles").select("roles(name)").eq("project_id", id).eq("user_id", user.id).maybeSingle();
  const role = (data?.roles as unknown as { name: string } | null)?.name;
  // Reviewers can't upload; the API refuses them too.
  if (role !== "admin" && role !== "editor") notFound();

  return <UploadForm projectId={id} />;
}
