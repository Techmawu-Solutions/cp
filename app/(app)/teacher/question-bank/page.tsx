"use client";

import { QuestionBank } from "@/components/question-bank/question-bank";

/** The teacher's question bank (spec section 37.3): their own questions, and those shared in the subjects they teach. */
export default function TeacherQuestionBankPage() {
  return <QuestionBank description="Questions you keep to use again, and those other teachers of your subjects shared. They stay from one session to the next." />;
}
