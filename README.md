# Katon360 Classroom — Multi-Tenant LMS & Virtual Classroom (frontend prototype)

The platform described in
[`Multi-Tenant LMS & Virtual Classroom — Frontend Product Specification.md`](./Multi-Tenant%20LMS%20%26%20Virtual%20Classroom%20%E2%80%94%20Frontend%20Product%20Specification.md).
It is deployed twice from the same `main` branch: to Vercel as the public demo, which keeps mock data in the browser (spec section 65), and to the VPS as the working version, which uses the API (see Deploy).

The database is in [`database/schema.sql`](database/schema.sql) (see [`database/README.md`](database/README.md)).

The backend is the Laravel API in the sibling repo **cpback** ([Techmawu-Solutions/cpback](https://github.com/Techmawu-Solutions/cpback)). The working version uses it. The public Vercel demo still keeps data in the browser. `BACKEND_PLAN.md` section 0.1 says where that work stands.

**Katon360 Classroom Open**, the separate global MOOC platform, has its own repository, **cpopen** ([Techmawu-Solutions/cpopen](https://github.com/Techmawu-Solutions/cpopen), local folder `D:/xampp/htdocs/cpopen`): its own spec, database schema and prototype. Its only link to Katon360 Classroom is that students see subject-matched Open courses on their dashboard and on **Explore Beyond Class** (spec section 49.2).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (what Vercel runs)
npm test           # logic tests (Node's built-in runner)
```

## Deploy

One codebase, deployed to two places from `main`, through two GitHub repositories that hold the **same code**:

| | Vercel (the demo) | VPS (working version) |
|---|---|---|
| Repository | **cp** (public) | **cp-classroom** (private) |
| Address | the Vercel URL | https://classroom.techmawu.com |
| Built by | Vercel, on every push to cp | GitHub Actions in cp-classroom (`.github/workflows/ci.yml`), after the checks pass |
| Runs as | Vercel's own hosting | Next.js "standalone" Node server under pm2, behind the domain's nginx |
| Settings | Vercel's environment variables (none needed today) | the `VPS_BUILD_ENV` repository variable |

**Every push goes to both repositories at once.** The local checkout's `origin` has two push addresses, so one `git push` updates the demo and the working version alike:

```bash
git remote set-url --add --push origin https://github.com/Techmawu-Solutions/cp.git
git remote set-url --add --push origin https://github.com/Techmawu-Solutions/cp-classroom.git
git remote get-url --push --all origin    # lists both
```

On a new machine, run the two `set-url` lines once after cloning. To drop one deployment later, remove its address with `git remote set-url --delete --push origin <url>`. Don't edit files on GitHub's website: a change made there reaches only one repository.

The VPS deploy job runs only where the `VPS_DEPLOY_PATH` variable is set, which is cp-classroom alone. In public cp the job is skipped, so the server's SSH key is never given to a public repository.

Settings that differ between the two, such as `NEXT_PUBLIC_*` addresses, are fixed when each one is built. The code stays the same. `next.config.ts` turns on the standalone server only when `NEXT_OUTPUT=standalone`, which only the VPS build sets, so Vercel builds exactly as before.

CI runs the type check, ESLint and `npm test` on every push and pull request. On `main` it then builds the standalone server, uploads it, and runs `scripts/deploy/vps-deploy.sh` on the server. That script:
- unpacks the release into its own folder under `releases/`;
- restarts the app under pm2 and waits until it answers;
- rolls back to the previous release if it doesn't answer;
- keeps the last 3 releases;
- checks `/login` through the public address.

Nothing is built on the server.

**Repository variables** (GitHub, **cp-classroom**, Settings, Secrets and variables, Actions, Variables). Without `VPS_DEPLOY_PATH` the deploy job is skipped:

| Variable | Value |
|---|---|
| `VPS_DEPLOY_PATH` | `/home/admin/apps/cp-classroom`. This must be **outside** `public_html`: nginx serves files there directly, which would expose the server's code. The deploy refuses a `public_html` path. |
| `VPS_APP_URL` | `https://classroom.techmawu.com` |
| `VPS_APP_PORT` | optional; the local port, default `3100` |
| `VPS_BUILD_ENV` | optional; `KEY=value` lines for the VPS build only. `NEXT_PUBLIC_DATA_SOURCE=api` puts the working version on the platform's server (see below) |

**Real data, part by part** (spec section 65.2.1). `NEXT_PUBLIC_DATA_SOURCE` decides where the data comes from, when the app is built:

| Value | Data |
|---|---|
| not set, empty or `mock` | the in-browser demo data, demo accounts and every page. Vercel always builds this way |
| `api` | every part that runs on the server so far (today: signing in, dashboards, the Super Administrator's schools, catalogue, imports, announcements to many schools and Live Classroom, the School Administrator's academic pages including the Setup Guide, enrolments, attendance, promotion, graduation and transfers between schools, teachers, students, parents and settings, courses, assessments and grades, the live classroom, messages, forums, announcements, Vacation Classes, the parent portal, analytics, Katon AI Tutor, Open recommendations, and the teacher's and student's class pages) |
| `api:schools` | only the parts named, comma-separated (`identity`, `schools`, `school`). Signing in always comes with any of them |

`NEXT_PUBLIC_API_URL` names the server (default `https://classapi.techmawu.com`). Set both only in cp-classroom's `VPS_BUILD_ENV`, for example:

```text
NEXT_PUBLIC_DATA_SOURCE=api
NEXT_PUBLIC_API_URL=https://classapi.techmawu.com
```

**A second web address** (spec section 65.2). The same app can also answer at, say, classroom.jubenpharmacy.com, with the same accounts. Each address needs cpback under its own domain, because the sign-in cookie works within one domain. Add this line to `VPS_BUILD_ENV` (several are separated with commas), and set up cpback (its README, "More than one web address"):

```text
NEXT_PUBLIC_API_URL_BY_HOST=classroom.jubenpharmacy.com=https://classapi.jubenpharmacy.com
```

On the server, add the web domain in Hestia with Let's Encrypt and run `hestia-proxy-template.sh` for it, as below; both domains use the same app on port 3100.

The browser signs in with the server's session cookie, so the server must list this app's address (cpback `.env`: `SANCTUM_STATEFUL_DOMAINS`, `CORS_ALLOWED_ORIGINS`, `SESSION_DOMAIN=.techmawu.com`, `FRONTEND_URL`). To try it locally, run cpback on http://localhost:8000 and start cp with `NEXT_PUBLIC_DATA_SOURCE=api NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev`. The typed client in `lib/api/schema.d.ts` is generated from cpback's `docs/openapi.json` with `npm run api:types`.

It uses the organisation secrets `VPS_HOST`, `VPS_PORT`, `VPS_SSH_KEY` and `VPS_USER`, which cpback uses too. Give **cp-classroom** access to them (organisation Settings, Secrets and variables, Actions, each secret, Repository access). **Don't give public cp access.**

**One time, on the server:**
1. The web domain `classroom.techmawu.com` exists in Hestia with Let's Encrypt. Its `public_html` stays unused.
2. Run the first deploy. The app starts on `127.0.0.1:3100`, but the public check fails because the domain still shows Hestia's placeholder.
3. As root, point the domain at the app. `hestia-proxy-template.sh` (from `scripts/deploy/`, shipped with every release) copies Hestia's default nginx proxy template, sends requests to `127.0.0.1:3100`, and applies it to the domain:
   ```bash
   sudo bash /home/admin/apps/cp-classroom/current/hestia-proxy-template.sh admin classroom.techmawu.com 3100
   ```
   Then re-run the deploy job; the public check passes.
4. As root, have pm2 start the app again after a reboot:
   ```bash
   sudo env PATH=$PATH:/usr/bin /home/admin/.local/pm2/node_modules/.bin/pm2 startup systemd -u admin --hp /home/admin
   ```
   The deploy installs pm2 for `admin` in `~/.local/pm2` and saves the process list every time. It warns until this step is done.

Logs: `~/.local/pm2/node_modules/.bin/pm2 logs cp-classroom` as `admin`.

Every setting behind the working version (Cloudflare, GitHub, Hestia, pm2), and the steps to move it to another server or to AWS, are in [docs/SERVER_SETUP.md](docs/SERVER_SETUP.md). To move the whole platform (website, API, database, files and background work), follow `docs/MOVING_SERVERS.md` in cpback.

**Live class video:** the quality limits and how to change them, what to check when a picture is blurry or the whiteboard is late, and the load test plan are in [docs/live-video.md](docs/live-video.md).

**Languages:** the translate button in every header switches the interface between English, French, Portuguese and Spanish (spec section 50.2). Dictionaries are in `lib/i18n/dict/`. To list interface text that has no translation yet, run `node scripts/i18n-extract.mjs . --missing`.

## Demo accounts

The login page has one-click buttons for each persona under **Prototype demo accounts** (click it to open the list). Every seeded account uses the password `password`.

| Persona | Email | Shows |
|---|---|---|
| Super Administrator | superadmin@katon360classroom.com | Schools, onboarding, per-country catalogue & requests, Import Data (students, teachers, programmes, subjects), RBAC, global/country/regional/district analytics, Vacation Classes |
| Country Administrator | country.gh@katon360classroom.com | Ghana only: its schools (add, import, edit official details, activate or suspend), their administrators, audit trail and national analytics, from a dashboard of schools that need attention. country.mz@katon360classroom.com does the same for Mozambique |
| School Administrator | admin@ridgeview.edu.gh | KATON School: sessions, programmes, classes, subjects, students, enrolments, grades, attendance |
| Teacher | eric.dzontoh@ridgeview.edu.gh | My Subjects and the course page (where lessons are built), assessments, gradebook, live classroom; also teaches in Vacation Classes |
| Student | john.mensah@ridgeview.edu.gh | Learning dashboard, lessons, quizzes, grades, forums, live classes |
| School Administrator (2nd tenant) | admin@lakeside.edu.gh | Lakeside SHS — imported with missing EMIS code/district, so it is prompted to complete its profile |
| Vacation Classes Coordinator | vacation@katon360classroom.com | Vacation Classes portal: batches, bundles & pricing, registrations & payments, incentives such as free internet data, teacher matching |
| Parent | akosua.mensah@gmail.com | Parent portal: follows John and Kojo Mensah (progress, grades, work due, live-class attendance). KATON School has parent access turned on; Lakeside has it off |
| Student in school + Vacation | ama.boateng@ridgeview.edu.gh | Workspace switcher between KATON School and Vacation Classes, in the profile menu (top right) |
| Regional Officer (custom role) | j.ankrah@ges.gov.gh | A custom platform role with analytics-only permissions |

The public Vacation Classes landing page is at `/vacation`. Coordinators sign in to the **Vacation Classes** portal, separate from School Administration. Vacation Classes run per country (spec section 49.1.0): as the Super Administrator, open **Vacation Classes** and turn Mozambique on under **Where it runs**. That creates Mozambique's own workspace, with prices in MZN and M-Pesa, e-Mola and mKesh at payment, and the public page then opens on the visitor's own country (by time zone in the demo) and offers a country choice. Turning a country off hides it and keeps its records. After payment a student is placed in the chosen class; when it is full they go into the next class for the same level and programme, which is made by itself if there is none. A paid student can ask for a refund from `/vacation/mine`; granting it takes them out of the class. On the working version, **Register a group** at `/vacation/register-group` uploads a list and pays once for the whole group; a school administrator does the same for that school's students from **Students → Register students for Vacation Classes**. Incentives such as free internet data are tracked under **Vacation Classes → Incentives**: paid students wait until the coordinator marks the gift issued. On the working version, **Teacher Matching** links teachers from schools in the same country and assigns them by hand or with Auto-match. The coordinator Overview and Guardian Alerts also run on the server. On the working version, a parent signs in and opens **Dashboard** and **My Children** for the children the school has linked. School, teacher and platform analytics read the daily totals; a Country Administrator sees only their country. New accounts are given a KTNC username; older `cp` names keep working. Everyone can upload a profile photo from **Profile** and open a dedicated profile page. On the working version, Ghana Vacation Classes payments go through Paystack; Sao Pay Ghana can be switched on from the server setting.

**Countries** (spec sections 4.1 and 43.1): Ghana is the first country and Mozambique the second, with its 11 provinces, 154 districts and Maputo City's 7 municipal districts; its schools are generated samples. Nigeria and Côte d'Ivoire have sample schools in a few places, so **Analytics → Global** and **Countries** can compare countries. Every region and district of all four is listed (`lib/data/geography.ts`); after changing them, run `node scripts/export-reference-data.mjs` in cpback and raise `DB_VERSION` in `lib/data/seed.ts`. Each country uses its own division names (Province / District in Mozambique) and has its own programme and subject catalogue; Mozambique's catalogue is still empty. To try it, sign in as the Super Administrator, choose **Schools → Add School** and pick Mozambique first: the provinces, the +258 dialling code, the Código da Escola in place of the WAEC and GES EMIS codes, and a school year named `2027` follow.

**Schools with several categories** (spec section 5): in **Add School**, tick more than one category, e.g. Senior High and Technical / Vocational. **School Settings → Year groups** then lists both sets of levels in one list whose last level is the school's only final year, and **Add student** offers the School ID or the school's own student number to suit the class. A Basic School on its own can leave the WAEC code empty.

**Messages, powered by Katon Chat** (spec section 41.2): sign in as the parent (Mrs. Akosua Mensah) and open **Messages**. Her chat with Mr. Eric Dzontoh has a meeting request waiting for his answer. Choose **Meetings → Schedule a meeting**: the times offered are his free meeting hours (Tuesdays and Thursdays, 2–4 pm). Then sign in as the teacher, open the same chat and **Accept**, try **Catch me up**, **Audio** (the other side of the call is simulated) and **Details (i)**. In his chat with John Mensah, a pinned message carries a PDF. The teacher sets his own hours under **Meetings → My meeting hours**.

**Marking on the document** (spec section 37.2): as the teacher, open **Assessments → Assignment 2 — Computer Hardware Report** (ICT, SHS 1A), the **Submissions** tab, then John Mensah: **Mark on the document**. Click to comment on a spot, drag across an area, or put a tick or cross. As the student John, open the same assignment and choose **See the marks**.

**Student imports by level** (spec sections 22.1 and 23.2): exam numbers (the JHS index number in Ghana) and the school's own IDs are optional. Create a Basic School, open **Students → Import**, and the template asks for gender, date of birth, guardian phone and (once the school has classes) class, and flags possible duplicates. To see a refused file, type a letter in an index number or a digit in a name: the page names the cell to correct.

**A forgotten password without an email** (spec section 10.1): on **Forgot password?** choose **I'm a student without an email**, choose the school, then type a student's username, JHS index number or School ID. Then, as that school's administrator, open the alert under the bell and choose **Reset password with a code**.

**Joining a Vacation Classes account** (spec section 10.1.1): register a new student at `/vacation/register`, then sign in as a school's student who isn't in Vacation Classes. Answer the question at sign-in, or open **Profile**, and enter the first account's email and password. To see the automatic match, add a student at a school with the same index number, admission year, name and date of birth.

**Students without an email** (spec section 10.1): add or import a student with no email, then choose **Create sign-in slips** on the Students page. Print the slips, or text the guardians (simulated). Open `/activate` in another tab, or scan the QR code, enter the username and one-time code, and choose a password.

**Import Data** (spec section 23.1): as the Super Administrator, pick a country, then either a school (students, teachers) or that country's catalogue (programmes, subjects), and upload the filled-in template (Excel only; other files are refused). Each tab has a **Download template** button.

**Importing teachers at a school** (spec section 23.2): as the School Administrator, open **Teachers → Import Teachers**, download the template, and upload it filled in (Excel only; only our own templates are accepted). Each teacher is invited by email; blank staff IDs are generated. Assign subjects and classes afterwards.

**Closed sessions are read-only** (spec section 6.5). As the School Administrator, open **Academic → Academic Sessions** and **View** 2025/2026 Semester 2. Every screen then shows that session's records, with nothing editable: grades, attendance, assessments and forums included. A closed session can't be made active again.

**Promotion and graduation** (spec section 22.4): as the KATON School Administrator, open **Academic → Academic Sessions**, choose **New academic year** to create 2027/2028, then open **Academic → Promotion & Graduation**. On the working version this uses the school's real records. Promote from 2026/2027 Semester 1 into 2027/2028 Semester 1: **Copy classes**, check the class matches (SHS 1A → SHS 2A…), set a few students to repeat or leave, and apply. SHS 3 graduates with alumni access, and **Undo** works until the new session is made active. A final-year class (SHS 3A) also has **Graduate class** for graduating early. Within a year, **Copy structure** on 2026/2027 Semester 2 carries students forward. Year groups are in **School Settings → Year groups**.

**Changing class and transferring schools** (spec sections 22.5 and 22.6): as the KATON School Administrator, open a student under **Students** and choose **Change class**. Their old class's gradebook keeps their earlier marks ("Moved to …"), and the new one doesn't count work due before they joined. **Transfer out** on another student, with Lakeside SHS as the new school, gives a printable slip with a one-time code; the student's sign-in then explains they're between schools. Sign in as the Lakeside administrator (complete its school profile when asked) and choose **Students → Admit transfer student**, with the code and the student's date of birth (on their KATON School profile). The student keeps their username and password and can sign in at Lakeside. **Cancel transfer** on the KATON School record undoes it until the code is used.

**Katon AI Tutor** (spec section 30.3): sign in as the student John Mensah and open **Katon AI Tutor**, or **Ask Katon AI Tutor** on a subject card. In ICT, try "What is ICT?", "What does RAM do?" (answered from the SCORM package's pages), "Help me with question 2 of Quiz 2 — Computer Software" (open work: a hint, not the answer), "Go through Quiz 1" (closed: full answers) and "Quiz me". Before the first chat in a subject the tutor asks a few questions (how the student likes things explained, what they want help with, how they find the subject) and opens with where they stand: lessons finished, average mark, questions missed and work due soon; **About me** changes the answers (spec section 30.3.1). The Super Administrator turns it on or off per school on the school's page under **Schools**.

**SCORM** (spec section 26.2): teachers can add SCORM 1.2 / 2004 packages as course content, which play in-app with the full run-time API and record each learner's status, score, time and resume point; the Super Administrator can export any course as a SCORM package (Content → Courses). The ICT course (SHS 1A) includes a sample package, *Computer Basics (interactive)*, built by `node scripts/build-sample-scorm.mjs`.

**Interactive video** (spec section 26.3): sign in as the student (john.mensah@…) and open **ICT — SHS 1A → How the internet works (video)**. A poll appears at 0:00, then required questions stop the video; try dragging the seek bar past 0:45 — it stops at the question. Sign in as the teacher (eric.dzontoh@…) and open the same lesson for **Results** (per-question performance, the most-picked wrong answer, students struggling, short answers to review). **Edit questions** opens the editor: add questions at the current moment, drag markers, **Suggest questions** from the transcript, **Preview** and **Publish** a new version. The demo videos are public YouTube videos; uploaded files and Vimeo links work the same way. The logic is tested with `npm test` (Node's built-in test runner, no extra packages).

**Building a course** (spec sections 25, 26 and 36.1): as the teacher, open **My Subjects**, choose a subject, then **Content**. The first section asks what you call it (Section, Module, Topic, Week or Unit); titles are in capitals and numbered. Quizzes, assignments, tests, projects and examinations get the next number too, and a teacher can change any title. In a question, maths typed as LaTeX is drawn in the field; click the field to change it.

**Whiteboard PDFs** (spec section 32): under **Live Classes → Flip charts**, download a flip chart as a PDF. Each page's footer has the platform's logo and name, the school's country, the subject and the page number.

**Live classroom with two tabs:** sign-in is per browser tab, so you can start a class as the teacher (eric.dzontoh@…) in one tab and join as a student (ama.boateng@…) in another tab of the same browser — the whiteboard, presentation, screen share and end of class reach the student tab live. Joined alone, a student sees a simulated teacher. Mr. Dzontoh has a saved flip chart ("Types of networks") under **Live Classes → Flip charts**; open it in class from the whiteboard's **Flip chart** menu. As the teacher, **Play video** in the class toolbar takes a YouTube, Vimeo or video-file link (spec section 32.3): it starts playing in both tabs, and the student tab follows the teacher's pause, seek and stop. On the whiteboard, the picture tool adds an image (or paste / drop one), and the arrow (**Select**) tool moves text, pictures and drawings, resizes pictures and deletes items.

Sign-in also accepts usernames (spec section 10.1): every user has a system-generated **platform username** (e.g. `KTNC1000022`; older `cp` names keep working), students have a **school username** made from their school's WAEC code, a number and their admission year (e.g. `0010712-0042-26`), teachers can use their **staff ID** (e.g. `KATON-STF-001`), and **school administrators sign in only with their school's official code**: the education ministry's code (GES EMIS in Ghana, Código da Escola in Mozambique) or the WAEC code where the school has one (KATON School: `0010712` or `10101203`). The login page lists clickable examples. Lakeside starts without a WAEC code, so its students only have platform usernames until the administrator adds the code and generates school usernames.

## What's simulated

| Area | In the prototype | In production (spec sections 66–67) |
|---|---|---|
| Data | In-browser database persisted to IndexedDB; **Reset demo data** in the user menu restores it | Laravel API + MySQL |
| Live video | Your own camera/mic/screen are real; classmates are simulated so one browser can demo a full class | LiveKit or similar provider |
| Recordings | A sample video; "processing" is simulated | Provider recording → object storage |
| File uploads | Kept in this browser (IndexedDB), so they still open after a reload; seeded demo files open a generated sample PDF | S3-compatible storage |
| Payments | Mobile Money / card flow is simulated | Paystack (Sao Pay Ghana can be switched on) |
| Email / SMS | Shown as in-app notifications; sign-in code texts are logged but not sent | Email/SMS provider |
| Katon AI Tutor | A stand-in answers on the device from the student's lessons and work, by matching words; no AI model is connected. Setting `NEXT_PUBLIC_KATON_TUTOR_URL` sends messages to the server engine instead | The Laravel API builds the tutor's knowledge from the database. An AI model answers through OpenRouter when cpback's `.env` has `OPENROUTER_API_KEY`; without it, a stand-in on the server answers. **Platform Settings → Katon AI** shows which. The browser never sends the tutor's knowledge |
| Katon360 Classroom Open courses | A built-in list of about 30 courses (`lib/mooc.ts`). In development the links open the Open prototype on http://localhost:3001 (run `npm run dev` in the cpopen repo); set `NEXT_PUBLIC_MOOC_URL` for a hosted copy. Without it, a deployed build shows the preview (with any introduction video) and no outbound link | The Laravel API asks Open's signed partner API with subject codes, level and country only, and caches the answer for 24 h. Locally, set `OPEN_URL` and `OPEN_PARTNER_SECRET` in cpback's `.env` and run the Open prototype on port 3001 |

## Structure

```
app/(auth)          login, sign-in slip activation, forgot/reset password
app/(app)           authenticated shell: super-admin/, school/, teacher/, student/, parent/, forums, messages, calendar…
app/classroom/[id]  full-screen lobby, live classroom and "class ended" pages
app/vacation        public Vacation Classes landing page, registration/payment and group registration
components/         UI building blocks (spec section 57): dashboard, tables, classroom, course, assessment, academic, forms…
lib/                types, seed data, store, actions (future API calls), queries, permissions, analytics
lib/i18n/           interface language: fr/pt/es dictionaries and the runtime translator (spec section 50.2)
database/           planned MySQL schema for Katon360 Classroom
```

`lib/actions.ts` and `lib/vacation.ts` hold every multi-record workflow; each maps to a future API endpoint, so moving to the Laravel backend is a data-layer change.
