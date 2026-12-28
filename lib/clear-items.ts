/** What can be ticked on the Clear Data page (spec section 4.2), in the page's order. The keys are cpback's (ClearItems). */
export const CLEAR_ITEMS: { key: string; label: string; hint: string }[] = [
  { key: "chats", label: "Chats", hint: "Messages, meetings in chats and the files sent in them" },
  { key: "forums", label: "Forums", hint: "Every topic and reply" },
  { key: "announcements", label: "Announcements and calendar events", hint: "From schools, teachers and the platform" },
  { key: "notifications", label: "Notifications and sending logs", hint: "Notifications, Message Center, and the email, SMS and push logs" },
  { key: "live", label: "Live classes and attendance", hint: "Scheduled and past classes, recordings and attendance registers" },
  { key: "whiteboards", label: "Saved flip charts", hint: "Whiteboards teachers saved" },
  { key: "lessons", label: "Lessons", hint: "Sections, lessons, videos, documents, SCORM packages and flashcards, with students' progress" },
  { key: "assessments", label: "Assessments and grades", hint: "Quizzes, assignments, tests, projects and examinations, with students' work and marks" },
  { key: "question_bank", label: "Question bank", hint: "Questions teachers keep to use again. Assessments keep their copies." },
  { key: "reports", label: "Report cards and certificates", hint: "Published report cards and issued certificates" },
  { key: "tutor", label: "Katon AI Tutor chats", hint: "Students' chats and what they told the tutor" },
  { key: "materials", label: "Learning Materials and Class Materials", hint: "The platform's and the schools' shared materials" },
  { key: "vacation", label: "Vacation Classes registrations and payments", hint: "Registrations, payment and refund records, teacher payouts and referral codes" },
  { key: "users", label: "Users", hint: "Students, teachers, parents, administrators and other staff. You choose who stays." },
  { key: "classes", label: "Classes, subjects and academic sessions", hint: "Academic years, sessions, programmes, classes, subjects and registrations, and Vacation Classes batches and prices" },
  { key: "schools", label: "Schools", hint: "Every school with nobody kept in it. Vacation Classes workspaces stay." },
];

/** Every item that goes when these are ticked: the server's needs, all the way down. */
export function withNeeds(ticked: string[], needs: Record<string, string[]>): Set<string> {
  const all = new Set(ticked);
  for (const key of all) for (const need of needs[key] ?? []) all.add(need);
  return all;
}

/** The ticked items an item goes with, when it wasn't ticked itself. */
export const goesWith = (key: string, ticked: string[], needs: Record<string, string[]>) => (ticked.includes(key) ? [] : ticked.filter((t) => needs[t]?.includes(key)));
