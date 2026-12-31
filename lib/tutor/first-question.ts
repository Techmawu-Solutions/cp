/**
 * What **Ask Katon AI Tutor** on a subject asks for the student (spec section 30.3): about the lesson they
 * have reached or, with every lesson finished or none added yet, for a practice question.
 */
export function firstQuestion(subject: string, nextLesson?: string): string {
  return nextLesson ? `Explain "${nextLesson}" to me, then check that I understood it.` : `Quiz me on ${subject}`;
}
