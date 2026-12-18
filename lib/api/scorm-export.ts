import { api, ApiError, unwrap } from "@/lib/api/client";
import { scope } from "@/lib/api/workspace";
import type { ExportVersion } from "@/lib/scorm/export";
import type { Course } from "@/lib/types";

/** How long to watch an export, and how long it may wait its turn first. */
const EXPORT_WAIT_MS = 15 * 60_000;
const QUEUE_WAIT_MS = 2 * 60_000;

/**
 * Has the server build a course's SCORM package (spec section 26.2) and waits
 * for it; answers with a short-lived download link. `onProgress` hears how many
 * items are done.
 */
export async function exportOnServer(course: Course, version: ExportVersion, onProgress?: (done: number, total: number) => void): Promise<{ url: string; fileName: string }> {
  const headers = scope(course.schoolId, course.sessionId);
  const { task_id } = (await unwrap(api.POST("/v1/courses/{course}/scorm-export", { params: { path: { course: course.id } }, headers, body: { version } }))).data;
  const began = Date.now();
  for (let wait = 500; ; wait = Math.min(wait * 1.5, 3000)) {
    const task = (await unwrap(api.GET("/v1/scorm-exports/{task}", { params: { path: { task: task_id } }, headers }))).data;
    onProgress?.(task.done, task.total);
    if (task.status === "done" && task.download_url) return { url: task.download_url, fileName: task.file_name ?? "scorm.zip" };
    if (task.status === "failed") throw new ApiError(409, "TASK_FAILED", task.error ?? "The package couldn't be created.");
    if (Date.now() - began > (task.status === "queued" ? QUEUE_WAIT_MS : EXPORT_WAIT_MS)) throw new ApiError(408, "TASK_SLOW", "This is taking longer than usual. Try the export again in a few minutes.");
    await new Promise((r) => setTimeout(r, wait));
  }
}

/** Starts the download; the server sends the package as an attachment. */
export function downloadFrom(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
