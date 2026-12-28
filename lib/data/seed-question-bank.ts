import { fingerprint } from "@/lib/question-bank";
import type { DB } from "@/lib/data/seed";
import type { Difficulty } from "@/lib/types";

const DIFFICULTY: Difficulty[] = ["easy", "medium", "hard"];

/**
 * The demo's question bank (spec section 37.3): the questions of each
 * teacher's quizzes, kept once, with the quizzes pointing at them, so the
 * bank shows where each was used and how students did.
 */
export function seedQuestionBank(db: DB) {
  const teachers = new Map(db.teachers.map((t) => [t.id, t]));
  const subjects = new Map(db.subjects.map((s) => [s.id, s]));
  const classes = new Map(db.classes.map((c) => [c.id, c]));
  const kept = new Map<string, string>();
  for (const a of db.assessments) {
    const owner = teachers.get(a.teacherId)?.userId;
    const subject = subjects.get(a.subjectId);
    if (!owner || !subject || a.type !== "quiz") continue;
    a.questions = a.questions.map((q, i) => {
      const key = `${a.schoolId}|${owner}|${subject.code}|${fingerprint(q)}`;
      let id = kept.get(key);
      if (!id) {
        id = `bq_${kept.size + 1}`;
        kept.set(key, id);
        db.questionBank.push({
          id,
          schoolId: a.schoolId,
          ownerUserId: owner,
          subjectCode: subject.code.toUpperCase(),
          subjectName: subject.name,
          level: classes.get(a.classId)?.level,
          topic: a.title.split(" — ")[1],
          difficulty: DIFFICULTY[i % 3]!,
          shared: i % 2 === 0,
          question: { ...q, id },
          createdAt: a.createdAt,
        });
      }
      return { ...q, bankId: id };
    });
  }
}
