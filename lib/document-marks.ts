import { useStore } from "@/lib/store";
import type { DocumentMark, Submission } from "@/lib/types";

/** Marking on the document (spec section 37.2) works on PDFs and pictures; other files are read in the viewer. */
export function markableKind(fileName: string): "pdf" | "image" | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return "image";
  return null;
}

/** Comments are numbered in reading order: by page, then top to bottom, then left to right. */
export function numberMarks(marks: DocumentMark[]): Map<string, number> {
  const comments = marks.filter((m) => m.kind === "comment").sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  return new Map(comments.map((m, i) => [m.id, i + 1]));
}

/** Written comments on the document; a tick or cross isn't a comment. */
export const writtenComments = (marks: DocumentMark[] | undefined) => (marks ?? []).filter((m) => m.kind === "comment" && m.text?.trim()).length;

/** Saves the teacher's marks. The student sees them once the work is graded. */
export function saveDocumentMarks(submission: Pick<Submission, "id">, marks: DocumentMark[]) {
  useStore.getState().update("submissions", submission.id, { marks });
}
