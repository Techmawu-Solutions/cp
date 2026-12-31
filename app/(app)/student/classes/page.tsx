import { redirect } from "next/navigation";

/** My Classes is part of My Subjects (spec section 30.0); its old address, in saved links and notifications, opens it. */
export default function StudentPage() {
  redirect("/student/subjects");
}
