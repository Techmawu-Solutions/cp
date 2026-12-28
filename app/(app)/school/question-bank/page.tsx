"use client";

import { RequirePermission } from "@/components/layout/app-shell";
import { QuestionBank } from "@/components/question-bank/question-bank";

/** The school's question bank (spec section 37.3): every teacher's questions. */
export default function SchoolQuestionBankPage() {
  return (
    <RequirePermission perm={["assessments.view"]}>
      <QuestionBank description="Every question your school's teachers keep to use again. They stay from one session to the next." />
    </RequirePermission>
  );
}
