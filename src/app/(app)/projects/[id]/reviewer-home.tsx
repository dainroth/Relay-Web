import { ago, within } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ReviewerBoard, type Batch } from "./reviewer-board";

type BatchRow = {
  id: string;
  title: string;
  sent_for_review_at: string;
  users: { full_name: string | null } | null;
  videos: {
    id: string;
    status: "pending" | "revisions" | "approved";
    position: number;
    video_versions: { version_num: number; video_uploads: { state: string } | null }[];
  }[];
};

// Reviewer's home for one project: batches sent for review, newest first.
export async function ReviewerHome({ projectId, projectName, firstName }: { projectId: string; projectName: string; firstName: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("review_batches")
    .select("id, title, sent_for_review_at, users(full_name), videos(id, status, position, video_versions(version_num, video_uploads(state)))")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .not("sent_for_review_at", "is", null)
    .order("sent_for_review_at", { ascending: false });
  if (error) throw error;

  const batches: Batch[] = (data as unknown as BatchRow[]).map((b) => {
    const videos = b.videos
      .toSorted((x, y) => x.position - y.position)
      .map((v) => {
        const latest = v.video_versions.toSorted((x, y) => y.version_num - x.version_num)[0];
        // A video still processing can't be reviewed yet.
        return { id: v.id, status: latest?.video_uploads?.state === "ready" ? v.status : ("processing" as const) };
      });
    return {
      id: b.id,
      title: b.title,
      editor: b.users?.full_name ?? "Editor",
      when: ago(b.sent_for_review_at),
      isNew: within(b.sent_for_review_at, 24 * 3600_000),
      videos,
      // "Open" lands on the first video still waiting for a decision.
      openId: (videos.find((v) => v.status === "pending") ?? videos[0])?.id,
    };
  });

  return <ReviewerBoard projectId={projectId} projectName={projectName} firstName={firstName} batches={batches} />;
}
