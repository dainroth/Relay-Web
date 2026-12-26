"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { callApi } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import type { NoteStatus } from "./projects/[id]/note-status";

export type CreateProjectState = {
  error?: string;
  name?: string;
  color?: string;
  inviteUrl?: string;
  invited?: number;
};

export async function createProject(_: CreateProjectState, formData: FormData): Promise<CreateProjectState> {
  const name = String(formData.get("name") ?? "").trim();
  const color = String(formData.get("color") ?? "");
  const emails = formData.getAll("emails").map(String);

  // The API validates every field again (createProjectSchema in @relay/shared).
  const { data, error } = await callApi<{ projectId: string; inviteToken: string }>("/api/projects", {
    name,
    color,
    inviteRole: formData.get("inviteRole"),
    emails,
  });
  if (error || !data) return { error, name, color };
  revalidatePath("/", "layout"); // the header's project list

  const origin = (await headers()).get("origin");
  return { name, inviteUrl: `${origin}/join/${data.inviteToken}`, invited: emails.length };
}

export async function joinProject(_: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  // Accepts a whole pasted link (…/join/<token>) or just the token.
  const token = String(formData.get("link") ?? "").match(/[0-9a-f]{24}/)?.[0];
  if (!token) return { error: "That doesn’t look like a Relay invite link." };

  const { error } = await callApi("/api/invites/accept", { token });
  if (error) return { error };
  revalidatePath("/", "layout");
  redirect("/");
}

// The API checks the caller is an admin or editor of the video's project.
export async function retryUpload(_: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const { error } = await callApi("/api/uploads/retry", { versionId: formData.get("versionId") });
  if (error) return { error };
  revalidatePath(`/projects/${formData.get("projectId")}`);
  return {};
}

// Editors move notes between open and fixed; reviewers resolve and reopen them. The API checks the role.
export async function setNoteStatus(projectId: string, commentId: string, status: NoteStatus): Promise<{ error?: string }> {
  const { error } = await callApi(`/api/comments/${commentId}`, { status }, "PATCH");
  if (!error) revalidatePath(`/projects/${projectId}`, "layout"); // the to-do and every video page under it
  return { error };
}

// Review page. The API checks the caller's role and that the version is ready.
export async function addNote(projectId: string, versionId: string, body: string, timestampMs: number | null): Promise<Result> {
  const { error } = await callApi("/api/comments", { versionId, body, timestampMs });
  if (!error) revalidatePath(`/projects/${projectId}`, "layout");
  return { error };
}

// Reply under a note. The API and database check the caller is a member of the project.
export async function addReply(projectId: string, versionId: string, noteId: string, body: string): Promise<Result> {
  const { error } = await callApi("/api/comments", { versionId, parentId: noteId, body });
  if (!error) revalidatePath(`/projects/${projectId}`, "layout");
  return { error };
}

export async function decide(projectId: string, videoId: string, versionId: string, decision: "approved" | "revisions", message?: string): Promise<Result> {
  const { error } = await callApi("/api/status", { videoId, versionId, decision, message: message?.trim() || null });
  if (!error) revalidatePath(`/projects/${projectId}`, "layout");
  return { error };
}

// New batch: the API checks the caller is an admin or editor and validates titles, types and sizes.
export type InitVideo = { versionId: string; uploadId: string; partUrls: string[] };

export async function createBatch(projectId: string, title: string, files: { name: string; size: number; type: string }[]) {
  const batch = await callApi<{ batchId: string }>("/api/batches", { projectId, title });
  if (batch.error || !batch.data) return { error: batch.error };
  const init = await callApi<{ videos: InitVideo[] }>("/api/uploads/init", { batchId: batch.data.batchId, files });
  if (init.error || !init.data) return { error: init.error };
  return { batchId: batch.data.batchId, videos: init.data.videos };
}

export async function completeUpload(projectId: string, versionId: string, uploadId: string, parts: { partNumber: number; etag: string }[]) {
  const { error } = await callApi("/api/uploads/complete", { versionId, uploadId, parts });
  if (!error) revalidatePath(`/projects/${projectId}`);
  return { error };
}

// Next version of an existing video. The API carries open notes over and puts the video back in review.
export async function createVersion(projectId: string, videoId: string, file: { name: string; size: number; type: string }, note: string) {
  const res = await callApi<InitVideo>(`/api/videos/${videoId}/versions`, { file, note: note.trim() || null });
  if (!res.error) revalidatePath(`/projects/${projectId}`, "layout");
  return res;
}

export async function deleteVideo(projectId: string, videoId: string): Promise<Result> {
  const { error } = await callApi(`/api/videos/${videoId}`, undefined, "DELETE");
  if (!error) revalidatePath(`/projects/${projectId}`, "layout");
  return { error };
}

// The API checks the role, the size (under 1 MB) and the format (.srt or .vtt).
export async function addSubtitle(form: FormData): Promise<Result> {
  const { error } = await callApi("/api/subtitles", form);
  return { error };
}

// The upload form polls this while the 1080p copies are made. RLS limits rows to the caller's projects.
export async function uploadProgress(versionIds: string[]) {
  const supabase = await createClient();
  const { data } = await supabase.from("video_uploads").select("version_id, state, progress_pct, error").in("version_id", versionIds);
  return (data ?? []) as { version_id: string; state: "uploading" | "processing" | "ready" | "failed"; progress_pct: number; error: string | null }[];
}

export async function sendBatch(projectId: string, batchId: string): Promise<Result> {
  const { error } = await callApi(`/api/batches/${batchId}/send`);
  if (!error) revalidatePath(`/projects/${projectId}`);
  return { error };
}

// Changes the signed-in person's own display name.
export async function saveName(fullName: string): Promise<Result> {
  const { error } = await callApi("/api/me", { fullName }, "PATCH");
  if (!error) revalidatePath("/", "layout"); // the name shows on every page
  return { error };
}

// Team page. The API checks the caller is an admin of the project and validates every field.
type Result = { error?: string };

export async function inviteByEmail(_: Result & { sent?: string }, formData: FormData): Promise<Result & { sent?: string }> {
  const projectId = String(formData.get("projectId"));
  const email = String(formData.get("email") ?? "");
  const { data, error } = await callApi<{ joined: boolean }>(`/api/projects/${projectId}/invites`, { email, role: formData.get("role") });
  if (error) return { error };
  revalidatePath(`/projects/${projectId}/team`);
  return { sent: data?.joined ? `${email} already has an account and joined now.` : `Invite saved for ${email}.` };
}

// The old link stops working; the team page then shows a new one.
export async function resetInviteLink(projectId: string, role: "reviewer" | "editor"): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/invites`, { role }, "DELETE");
  if (!error) revalidatePath(`/projects/${projectId}/team`);
  return { error };
}

// The API refuses if the message may already have reached Telegram.
export async function retryMessage(_: Result, formData: FormData): Promise<Result> {
  const { error } = await callApi(`/api/notifications/${formData.get("notificationId")}/retry`);
  revalidatePath(`/projects/${formData.get("projectId")}`); // a refusal means the list was out of date
  return { error };
}

export async function cancelInvite(projectId: string, inviteId: string): Promise<Result> {
  const { error } = await callApi(`/api/invites/${inviteId}`, undefined, "DELETE");
  if (!error) revalidatePath(`/projects/${projectId}/team`);
  return { error };
}

export async function saveTelegram(projectId: string, userId: string, telegramUsername: string): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/members/${userId}`, { telegramUsername }, "PATCH");
  if (!error) revalidatePath(`/projects/${projectId}/team`);
  return { error };
}

// The API also refuses to demote or remove the last admin.
export async function setRole(projectId: string, userId: string, role: "admin" | "editor" | "reviewer"): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/members/${userId}`, { role }, "PATCH");
  if (!error) revalidatePath("/", "layout"); // roles decide the header and every page
  return { error };
}

export async function removeMember(projectId: string, userId: string): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/members/${userId}`, undefined, "DELETE");
  if (error) return { error };
  revalidatePath("/", "layout");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user?.id === userId) redirect("/"); // they just left this project
  return {};
}

export async function sendTelegramTest(projectId: string): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/telegram`);
  revalidatePath("/", "layout"); // a failed test changes the status too
  return { error };
}

export async function disconnectTelegram(projectId: string): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/telegram`, undefined, "DELETE");
  if (!error) revalidatePath("/", "layout");
  return { error };
}

export async function setNotification(projectId: string, type: string, enabled: boolean): Promise<Result> {
  const { error } = await callApi(`/api/projects/${projectId}/notifications`, { type, enabled }, "PATCH");
  if (!error) revalidatePath(`/projects/${projectId}/team`);
  return { error };
}
