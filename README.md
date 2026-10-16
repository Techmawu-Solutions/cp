# ClassProject — Multi-Tenant LMS & Virtual Classroom (frontend prototype)

Frontend prototype of the platform described in
[`Multi-Tenant LMS & Virtual Classroom — Frontend Product Specification.md`](./Multi-Tenant%20LMS%20%26%20Virtual%20Classroom%20%E2%80%94%20Frontend%20Product%20Specification.md).
It runs entirely in the browser on mock data (spec section 65), so it can be deployed to Vercel's free tier with no backend.

The planned database is in [`database/schema.sql`](database/schema.sql) (see [`database/README.md`](database/README.md)).

The backend, a Laravel API that will replace the in-browser data, is built in the sibling repo **cpback** ([Techmawu-Solutions/cpback](https://github.com/Techmawu-Solutions/cpback)). Its `BACKEND_PLAN.md` section 0.1 says where that work stands.

**ClassProject Open**, the separate global MOOC platform, has its own repository, **cpopen** ([Techmawu-Solutions/cpopen](https://github.com/Techmawu-Solutions/cpopen), local folder `D:/xampp/htdocs/cpopen`): its own spec, database schema and prototype. Its only link to ClassProject is that students see subject-matched Open courses on their dashboard and on **Explore Beyond Class** (spec section 49.2).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (what Vercel runs)
```

Deploy: import the repo in Vercel — no environment variables are needed.

**Languages:** the translate button in every header switches the interface between English, French, Portuguese and Spanish (spec section 50.2). Dictionaries are in `lib/i18n/dict/`. To list interface text that has no translation yet, run `node scripts/i18n-extract.mjs . --missing`.

## Demo accounts

The login page has one-click buttons for each persona. Every seeded account uses the password `password`.

| Persona | Email | Shows |
|---|---|---|
| Super Administrator | superadmin@classproject.com | Schools, onboarding, per-country catalogue & requests, Import Data (students, teachers, programmes, subjects), RBAC, global/country/regional/district analytics, Vacation Classes |
| School Administrator | admin@ridgeview.edu.gh | Ridgeview SHS (semesters): sessions, programmes, classes, subjects, students, enrolments, grades, attendance |
| Teacher | eric.dzontoh@ridgeview.edu.gh | Course workspace, content builder, assessments, gradebook, live classroom; also teaches in Vacation Classes |
| Student | john.mensah@ridgeview.edu.gh | Learning dashboard, lessons, quizzes, grades, forums, live classes |
| School Administrator (2nd tenant) | admin@lakeside.edu.gh | Lakeside SHS (terms) — imported with missing EMIS code/district, so it is prompted to complete its profile |
| Vacation Classes Coordinator | vacation@classproject.com | Batches (set up, close out, batch records), bundles & pricing, registrations & payments, teacher matching |
| Parent | akosua.mensah@gmail.com | Parent portal: follows John and Kojo Mensah (progress, grades, work due, live-class attendance). Ridgeview has parent access turned on; Lakeside has it off |
| Student in school + Vacation | ama.boateng@ridgeview.edu.gh | Workspace switcher between Ridgeview and Vacation Classes |
| Regional Officer (custom role) | j.ankrah@ges.gov.gh | A custom platform role with analytics-only permissions |

The public Vacation Classes landing page is at `/vacation`.

**Countries** (spec sections 4.1 and 43.1): Ghana is the first country. Nigeria and Côte d'Ivoire are demo countries with sample schools, so **Analytics → Global** and **Countries** compare them. Each country uses its own division names (State / LGA in Nigeria) and has its own programme and subject catalogue.

**Import Data** (spec section 23.1): as the Super Administrator, pick a country, then either a school (students, teachers) or that country's catalogue (programmes, subjects), and upload a CSV or Excel file. Each tab has a **Download template** button.

**Closed sessions are read-only** (spec section 6.5). As the School Administrator, open **Academic → Academic Sessions** and **View** 2025/2026 Semester 2. Every screen then shows that session's records, with nothing editable: grades, attendance, assessments and forums included. A closed session can't be made active again.

**Promotion and graduation** (spec section 22.4): as the School Administrator (admin@ridgeview.edu.gh), open **Academic → Academic Sessions**, choose **New academic year** to create 2027/2028, then open **Academic → Promotion & Graduation**. Promote from 2026/2027 Semester 1 into 2027/2028 Semester 1: **Copy classes**, check the class matches (SHS 1A → SHS 2A…), set a few students to repeat or leave, and apply. SHS 3 graduates with alumni access, and **Undo** works until the new session is made active. A final-year class (SHS 3A) also has **Graduate class** for graduating early. Within a year, **Copy structure** on 2026/2027 Semester 2 carries students forward. Class levels are in **School Settings → Class levels**.

**SCORM** (spec section 26.2): teachers can add SCORM 1.2 / 2004 packages as course content, which play in-app with the full run-time API and record each learner's status, score, time and resume point; the Super Administrator can export any course as a SCORM package (Content → Courses). The ICT course (SHS 1A) includes a sample package, *Computer Basics (interactive)*, built by `node scripts/build-sample-scorm.mjs`.

**Interactive video** (spec section 26.3): sign in as the student (john.mensah@…) and open **ICT — SHS 1A → How the internet works (video)**. A poll appears at 0:00, then required questions stop the video; try dragging the seek bar past 0:45 — it stops at the question. Sign in as the teacher (eric.dzontoh@…) and open the same lesson for **Results** (per-question performance, the most-picked wrong answer, students struggling, short answers to review). **Edit questions** opens the editor: add questions at the current moment, drag markers, **Suggest questions** from the transcript, **Preview** and **Publish** a new version. The demo videos are public YouTube videos; uploaded files and Vimeo links work the same way. The logic is tested with `npm test` (Node's built-in test runner, no extra packages).

**Live classroom with two tabs:** sign-in is per browser tab, so you can start a class as the teacher (eric.dzontoh@…) in one tab and join as a student (ama.boateng@…) in another tab of the same browser — the whiteboard, presentation, screen share and end of class reach the student tab live. Joined alone, a student sees a simulated teacher. Mr. Dzontoh has a saved flip chart ("Types of networks") under **Live Classes → Flip charts**; open it in class from the whiteboard's **Flip chart** menu. As the teacher, **Play video** in the class toolbar takes a YouTube, Vimeo or video-file link (spec section 32.3): it starts playing in both tabs, and the student tab follows the teacher's pause, seek and stop. On the whiteboard, the picture tool adds an image (or paste / drop one), and the arrow (**Select**) tool moves text, pictures and drawings, resizes pictures and deletes items.

Sign-in also accepts usernames (spec section 10.1): every user has a system-generated **platform username** (e.g. `cp1000022`), students have a **school username** made from their school's WAEC code, a number and their admission year (e.g. `0010712-0042-26`), teachers can use their **staff ID** (e.g. `RSHS/STF/001`), and **school administrators sign in only with their school's WAEC code or GES EMIS code** (Ridgeview: `0010712` or `10101203`). The login page lists clickable examples. Lakeside starts without a WAEC code, so its students only have platform usernames until the administrator adds the code and generates school usernames.

## What's simulated

| Area | In the prototype | In production (spec sections 66–67) |
|---|---|---|
| Data | In-browser database persisted to IndexedDB; **Reset demo data** in the user menu restores it | Laravel API + MySQL |
| Live video | Your own camera/mic/screen are real; classmates are simulated so one browser can demo a full class | LiveKit or similar provider |
| Recordings | A sample video; "processing" is simulated | Provider recording → object storage |
| File uploads | Kept in this browser (IndexedDB), so they still open after a reload; seeded demo files open a generated sample PDF | S3-compatible storage |
| Payments | Mobile Money / card flow is simulated | Payment provider |
| Email / SMS | Shown as in-app notifications | Email/SMS provider |
| ClassProject Open courses | A built-in list of about 30 courses (`lib/mooc.ts`). In development the links open the Open prototype on http://localhost:3001 (run `npm run dev` in the cpopen repo's `prototype/`); set `NEXT_PUBLIC_MOOC_URL` for a hosted copy. Without it, a deployed build shows the preview (with any introduction video) and no outbound link | Open's signed partner API, cached for 24 h |

## Structure

```
app/(auth)          login, forgot/reset password
app/(app)           authenticated shell: super-admin/, school/, teacher/, student/, parent/, forums, messages, calendar…
app/classroom/[id]  full-screen lobby, live classroom and "class ended" pages
app/vacation        public Vacation Classes landing page and registration/payment
components/         UI building blocks (spec section 57): dashboard, tables, classroom, course, assessment, academic, forms…
lib/                types, seed data, store, actions (future API calls), queries, permissions, analytics
lib/i18n/           interface language: fr/pt/es dictionaries and the runtime translator (spec section 50.2)
database/           planned MySQL schema for ClassProject
```

`lib/actions.ts` and `lib/vacation.ts` hold every multi-record workflow; each maps to a future API endpoint, so moving to the Laravel backend is a data-layer change.
