/**
 * The public Privacy Policy and Terms of Service (spec section 50.4). Keep them
 * true: when the platform starts keeping or sharing something new, say so here
 * and move LEGAL_UPDATED.
 */
export const LEGAL_UPDATED = "2026-12-26";

/** Shown until the address in Platform Settings is known. */
export const LEGAL_EMAIL = "info@katon360.com";

/** h: a heading; p: a paragraph; li: one point of a list. */
export type LegalBlock = { h: string } | { p: string } | { li: string };

export const PRIVACY: LegalBlock[] = [
  { p: "Katon360 Classroom is a learning platform for schools, provided by KATON Technologies LLC (“Katon360”, “we”). This page says what information we keep about you, why, and what you can ask us to do." },
  { h: "Who is responsible" },
  { p: "Your school decides which of its students and staff use the platform and what is recorded about them. We keep that information for the school and follow its instructions. For Vacation Classes, and for running the platform itself, we are responsible." },
  { h: "What we keep" },
  { li: "Your account: name, username, email address, phone number and photo, if you add one. Passwords are stored scrambled, so nobody can read them." },
  { li: "Students: gender, date of birth, school, year group, class, student and exam numbers, and a parent or guardian’s name and phone number." },
  { li: "School work: lessons finished, answers, files handed in, marks, reports, certificates and attendance." },
  { li: "Live classes: when you joined and left, class chat, and a recording of the class where recording is on. A recording can include your voice, and your picture if your camera is on." },
  { li: "Messages, forum posts and questions you ask Katon AI Tutor." },
  { li: "Payments for Vacation Classes: the amount, method, reference and mobile money number. We never keep a full card number." },
  { li: "Security records: when you signed in, important changes you made, your internet address and your browser." },
  { h: "Why we use it" },
  { p: "We use this information to teach, mark and report, run live classes, take payments, send notices about your classes, help you sign in, and keep the platform safe. We don’t sell it, and we don’t use it for advertising." },
  { h: "Who can see it" },
  { p: "A student’s information is seen by the student, their teachers, their school’s administrators and, where the school allows it, their parents or guardians. Schools can’t see each other’s records. A few of our own staff can open them to give support. Anyone given the code on a certificate or report card can check that the document is real." },
  { p: "We also use other companies to host the platform, store files, carry live video, send email, SMS and notifications, and take payments. They receive only what their work needs. Some of them may be in other countries. We may also give information to the authorities when the law requires it." },
  { h: "Katon AI Tutor" },
  { p: "Where a school has Katon AI Tutor, a student’s questions are answered by an outside AI service. It receives the student’s first name, year group, the course, their work and marks in it, and what they type. It doesn’t receive their surname, phone number or email address, so students shouldn’t type private details in the chat." },
  { h: "Students under 18" },
  { p: "Many students are under 18. Schools add their students and tell their parents how the platform is used. A student under 18 needs a parent or guardian’s permission to register for Vacation Classes. Students have no public profile." },
  { h: "How long we keep it" },
  { p: "We keep school records for as long as the school uses the platform or needs them. Class recordings are deleted after a set time, normally one year. We keep payment and security records for as long as the law or an unsettled question requires." },
  { h: "Cookies and your device" },
  { p: "We use cookies to keep you signed in and safe, and your browser’s storage to remember choices such as your language. We have no advertising cookies. A lesson can show a video from another site, such as YouTube, which may set its own cookies." },
  { h: "Your rights" },
  { p: "You can ask to see the information kept about you, correct it, get a copy, object to how it is used, or have it deleted where the law allows. Ask your school first, since it looks after its own records. A parent or guardian can ask for a child. For Vacation Classes, or if the school doesn’t help, write to us. You can also complain to your country’s data protection authority." },
  { h: "Keeping it safe" },
  { p: "The connection to the platform is encrypted, people see only what their role allows, and important changes are recorded. No system is perfectly safe. If something goes wrong that puts your information at risk, we tell the school, and you where the law requires it." },
  { h: "Changes to this page" },
  { p: "We may update this page. The date at the top shows when it last changed, and we tell schools about important changes." },
];

export const TERMS: LegalBlock[] = [
  { p: "These terms apply to everyone who uses Katon360 Classroom, provided by KATON Technologies LLC (“Katon360”, “we”). By using it, you accept them. If you are under 18, a parent or guardian, or your school, accepts them for you." },
  { h: "Your account" },
  { p: "Give correct details, keep your password to yourself, and don’t use another person’s account. Tell your school’s administrator, or us, if you think someone else has got in." },
  { h: "Using it fairly" },
  { li: "Don’t bully, threaten or insult anyone, or share anything unlawful, hateful or sexual." },
  { li: "Don’t cheat, or hand in someone else’s work as your own." },
  { li: "Don’t record a class yourself, or share recordings, class links or other people’s details, without permission." },
  { li: "Don’t try to break into the platform, overload it, or see information that isn’t yours to see." },
  { h: "Lessons and work" },
  { p: "What you create stays yours, or your school’s. You allow us to store it and show it to the people it is meant for. Upload only what you have the right to use. Lessons and materials here are for learning: don’t sell or publish them without permission." },
  { h: "Live classes" },
  { p: "Live classes may be recorded, so that students who miss one can watch it and the school can check it took place. The teacher or school can remove anyone who disturbs a class." },
  { h: "Katon AI Tutor" },
  { p: "The AI tutor gives hints and explanations, and it can be wrong. Check important answers with your teacher. Its answers aren’t marks or official advice." },
  { h: "Vacation Classes: paying and refunds" },
  { p: "The price is shown before you pay, and your place is confirmed once the payment arrives. If you change your mind, you can ask for a refund until the batch is closed; the coordinator decides. A payment taken twice for the same place is refunded. Refunds go back the way you paid, or by hand where that isn’t possible." },
  { h: "Keeping the platform running" },
  { p: "We work to keep the platform available and correct, but we can’t promise it will never stop or have a fault. We may change it, and we may pause it for repairs. Your internet connection and its cost are your own." },
  { h: "Closing or stopping an account" },
  { p: "A school can stop its own users’ accounts. We can stop an account or a school that breaks these terms or puts others at risk, and we say why unless the law prevents it." },
  { h: "Our responsibility" },
  { p: "Schools are responsible for their teaching, marks and decisions. As far as the law allows, we aren’t responsible for losses we couldn’t reasonably expect or prevent. Nothing here takes away rights the law gives you." },
  { h: "Changes to this page" },
  { p: "We may update this page. The date at the top shows when it last changed, and we tell schools about important changes." },
];
