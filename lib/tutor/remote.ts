import type { TutorEngine, TutorReply, TutorRequest } from "@/lib/tutor/types";

/**
 * The server tutor (spec section 30.3), for when a model is connected. Not used
 * in the prototype: no model is connected yet.
 *
 * The page sends only the subject, the student's message and the chat so far.
 * The Laravel API checks the student is registered in the subject, builds the
 * context itself from the database with the same rules as buildTutorContext
 * (no answers to open work, no teacher outcomes), and asks the model. It
 * replies as JSON in the TutorReply shape. Context sent from the browser is
 * never trusted.
 */
export function remoteEngine(endpoint: string): TutorEngine {
  return {
    id: "server",
    async reply({ context, history, message }: TutorRequest): Promise<TutorReply> {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "include",
        body: JSON.stringify({ course_id: context.courseId, message, history: history.map((t) => ({ role: t.role, text: t.text })) }),
      });
      if (!res.ok) throw new Error(res.status === 429 ? "The tutor is busy. Try again in a minute." : "The tutor couldn't answer just now. Try again.");
      const body = (await res.json()) as Partial<TutorReply>;
      return { text: body.text ?? "", refs: body.refs ?? [], kind: body.kind ?? "explain", engine: body.engine ?? "server" };
    },
  };
}
