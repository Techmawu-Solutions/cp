import { redirect } from "next/navigation";

/** Teachers build lessons on the course page's Content tab. The old Content page's address opens My Subjects (spec section 29). */
export default function TeacherContentPage() {
  redirect("/teacher/subjects");
}
