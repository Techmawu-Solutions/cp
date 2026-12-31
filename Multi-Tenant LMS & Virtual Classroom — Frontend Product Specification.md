# Multi-Tenant LMS & Virtual Classroom
## Frontend Product Specification

**Project Type:** Multi-Tenant Learning Management System + School Management System + Virtual Classroom  
**Frontend Deployment:** Vercel Free Tier  
**Primary Frontend:** Next.js + React + TypeScript  
**UI:** Tailwind CSS + shadcn/ui  
**Status:** Frontend Prototype / Product Design Specification

---

# 1. Product Overview

The platform is a **multi-tenant education platform** combining:

- Learning Management System (LMS)
- School Management System (SMS)
- Virtual Classroom
- Live Video Classes
- Recorded Lessons
- Course/Subject Management
- Student Management
- Teacher Management
- Assessments and Grading
- Academic Session Management
- School, District, Regional and National Analytics
- Role-Based Access Control (RBAC)

The platform will support multiple schools operating independently while allowing a **Super Administrator** to oversee the entire platform.

Each school will operate as a separate tenant.

---

# 2. Core Product Hierarchy

```text
PLATFORM
│
├── Super Administration
│
└── Schools / Tenants
    │
    ├── School Administration
    │
    ├── Academic Sessions
    │
    ├── Programmes
    │
    ├── Classes
    │
    ├── Subjects / Courses
    │
    ├── Teachers
    │
    ├── Students
    │
    ├── LMS Content
    │
    ├── Live Classes
    │
    ├── Assessments
    │
    └── Analytics
```

## 2.1 Brand

Katon360 Classroom uses the Katon brand, taken from katon360.com:

| Element | Value |
|---|---|
| Typeface | Source Serif 4 for headings, Source Sans 3 for everything else (formal and easy to read; Latin Extended for names such as Chókwè). IDs, usernames and codes use the reading font too; a typewriter font is only for real code and typed formulas |
| Primary blue (buttons, links, highlights) | `#0066FF` |
| Navy (text, sign-in panel, public pages) | `#0B1A5B` |
| Sky (accents) | `#009ADE` |
| Corners | 12px |
| Logo | The Katon Classroom wordmark from classroom.katon360eduapps.com, with the book in a purple ring as its O (`public/brand/classroom-letters.png` and `classroom-mark.png`) |
| Symbol | The book in its ring on its own: the collapsed sidebar, the browser tab and the app icons |

- Colours are flat. The gradients on Katon's website are deliberately not used.
- The logo always sits on a white plate with rounded corners: Katon navy letters and the emblem in its own colours. That way it shows well on a navy panel, in dark mode and on a school's own sidebar colour. The symbol alone (collapsed sidebar) sits on a small white square.
- If the Super Administrator renames the platform, the new name in text stands beside the emblem in place of the wordmark.
- The light and dark versions are both defined in `app/globals.css`.
- A school's own logo and colours (section 5.3) replace the primary and sidebar colours for everyone in that school. Katon blue and Katon navy are among the presets.

---

# 3. Multi-Tenant Architecture

Each school is a tenant.

```text
Platform
│
├── School A
│   ├── Administrators
│   ├── Teachers
│   ├── Students
│   ├── Programmes
│   ├── Classes
│   └── Subjects
│
├── School B
│   ├── Administrators
│   ├── Teachers
│   ├── Students
│   ├── Programmes
│   ├── Classes
│   └── Subjects
│
└── School C
    ├── Administrators
    ├── Teachers
    ├── Students
    ├── Programmes
    ├── Classes
    └── Subjects
```

A school administrator must only be able to access data belonging to their school.

The Super Administrator has platform-wide access.

---

# 4. Geographic Structure

The platform is used in more than one country. Ghana is the first; each country has its own regions and districts.

```text
Global
│
├── Country (Ghana, Mozambique, Nigeria, Côte d'Ivoire…)
│   │
│   ├── Region
│   │   │
│   │   ├── District
│   │   │   │
│   │   │   ├── School
│   │   │   └── School
│   │   │
│   │   └── District
│   │
│   └── Region
│
└── Country
```

## 4.1 Countries

- **Each country names its own divisions:**
  - Ghana: Region / District;
  - Mozambique: Province / District;
  - Nigeria: State / LGA;
  - Côte d'Ivoire: Region / Department.

  Forms, analytics titles and tables use the country's words: "Lagos State", "Ikeja LGA".
- **Each school belongs to one country.** The Add School wizard starts with the location, country first, and everything after it follows that choice: the regions and districts listed, the school codes asked for, the dialling code of phone numbers, and the shape of the school year. The school edit form does the same. The Import Schools page asks for the upload's country, and a row can have its own in a `country` column, by name or ISO code.
- **Countries are listed under their part of the continent** (West Africa, Southern Africa).
- **What differs by country:**

  | | Ghana | Mozambique | Nigeria | Côte d'Ivoire |
  |---|---|---|---|---|
  | Divisions | 16 regions and their 261 districts | 11 provinces and their 154 districts, plus Maputo City's 7 municipal districts | 36 states and the Federal Capital Territory, and their 774 LGAs | 31 regions and the autonomous districts of Abidjan and Yamoussoukro, and their 111 departments (Abidjan, a single department, is listed by its 13 communes) |
  | Ministry's school code | GES EMIS code | Código da Escola | NEMIS school code | Code établissement |
  | WAEC code | Yes | None | Yes | None |
  | Dialling code | +233 | +258 | +234 | +225 |
  | Students' junior high exam number, always optional (section 22.1) | JHS index number (BECE): 10 digits, or 14 in special cases | The school's own name, else National exam number | The school's own name, else National exam number | The school's own name, else Numéro matricule |
  | School year | Crosses two years (`2026/2027`) | One calendar year (`2027`) | Crosses two years | Crosses two years |
  | Semesters | SHS, TVET, College, University | College, University | College, University | College, University |
  | Terms | Basic School, JHS | Basic School, JHS, SHS, TVET | Basic School, JHS, SHS, TVET | Basic School, JHS, SHS, TVET |
  | Currency | GHS | MZN | NGN | XOF |

- **Every region and district is listed, under the region it belongs to.** A school is placed by choosing its country, then its region, then one of that region's districts. The lists were checked in December 2026 against the United Nations' administrative lists and Wikipedia's.
- **Place names are forgiving in imports.** Accents, hyphens and slashes don't matter; common second spellings are recognised (Chokwe, Mandlakaze, Akwapim North, Egbado South), and so are "Cidade da Beira", "Província de Gaza", "Lagos State", "Région du Poro", "Sunyani Municipal Assembly" and "Ikeja LGA". A district given without its region is accepted only when one region of the country has that name: Nigeria has a Surulere in both Lagos and Oyo.
- **Mozambique's schools are samples.** The provinces and districts are the real ones; the one or two schools in each district are generated. The real schools are added with Import Schools (section 5.1).
- **Only Ghana has a programme and subject catalogue so far.** The others' are imported for the country (section 23.1), or their schools request entries.
- **Nigeria and Côte d'Ivoire** are ready for real schools too. In the demo they have sample schools in a few places, so analytics can compare countries. Analytics list only the regions and districts that have a school.
- **Production:** another country is added as a `countries` row with its regions, districts and school-code kinds (section 58.1). GES EMIS is Ghana's code; other countries define their own.

**WAEC codes.** The West African Examinations Council runs exams in Ghana, Nigeria, Sierra Leone, Liberia and The Gambia, so only schools in those countries can have a WAEC code. Being in West Africa isn't enough: Côte d'Ivoire isn't a member. Where a country has WAEC, the code is:
- **required** for schools with a category that sits WAEC exams: JHS and SHS in Ghana, SHS in Nigeria;
- **optional** for that country's other schools, such as a Basic School on its own;
- **not shown** anywhere else.

The previous single-country hierarchy is kept within each country:

```text
Country
│
├── Region
│   │
│   ├── District
│   │   │
│   │   ├── School
│   │   └── School
│   │
│   └── District
│
└── Region
```

This hierarchy supports global, national (per country), regional, district and school-level analytics (section 43).

---

## 4.2 Clear Data

**Platform Settings → Clear data** opens a page where the Super Administrator deletes data for every school, for example to start again after a trial. It runs on the working version; the demo has *Reset demo data* instead.

- **Tick boxes.** Each kind of data has its own box, with how much of it there is: chats; forums; announcements and calendar events; notifications and sending logs; live classes and attendance; saved flip charts; lessons; assessments and grades; the question bank; report cards and certificates; Katon AI Tutor chats; learning and class materials; Vacation Classes registrations and payments; users; classes, subjects and academic sessions; schools. *Select everything* ticks them all. Nothing is ticked at first.
- **Some take others with them**, because those can't stay on their own: *Users* takes chats, forums, announcements, notifications, live classes, lessons, assessments and Vacation Classes registrations; *Classes, subjects and academic sessions* takes the same except chats, and also report cards and tutor chats; *Schools* takes users, classes, flip charts and the question bank. The page ticks these and says which box they go with.
- **People to keep.** With *Users* ticked, the Super Administrator keeps everyone with chosen roles, and people found by name, email, username or student number. The page shows how many accounts will be deleted and kept. A kept person keeps their account, teacher or student record, and their class if classes aren't cleared, but not the data that was ticked.
- **Never deleted:** Super Administrators, the audit log, countries, regions and districts, the catalogue, roles and permissions, grading schemes set for a country, SMS partners and Platform Settings. A school that a kept person belongs to stays, and so do the Vacation Classes workspaces.
- **The password.** *Delete ticked data* lists what will go and asks for the Super Administrator's own password. A wrong one deletes nothing, and tries are limited to 5 a minute.
- **All or nothing.** The server deletes in the background, in one step: if any part fails, nothing is deleted. It is refused while a live class is running (when live classes are included) and while another deletion is running. Uploaded files that only the deleted data used are removed too.
- **It can't be undone**, except from a backup of the database. The audit log records who asked, what was ticked and how much went.

---

# 5. School Profile

Each school should have a structured profile.

### Required / Important Fields

```text
School ID
Country
Region (or the country's own word, e.g. Province)
District
Address
School Name
Short Name (up to 15 characters)
SMS Name (optional; up to 11 characters)
School Categories (one or more)
School Type (Public / Private)
Ministry's School Code (GES EMIS Code in Ghana)
WAEC Code (WAEC countries only)
Phone
Email
Website
Logo
School Status
Date Onboarded
```

### School Categories

The levels the school teaches. **A school can have several**: tick every one it runs, such as Basic and JHS, or SHS and TVET.

```text
Basic School (Primary 1–6)
Junior High School (JHS)
Senior High School (SHS)
Technical / Vocational (TVET)
College
University
```

The categories decide:
- the year groups the school starts with, and so its final year (section 22.4.1);
- whether a WAEC code is required (section 4.1);
- what is asked for about each student, by class (section 22.1);
- whether the school starts with semesters or terms, together with its country (section 6.3);
- the starting setting for parent access (section 22.3) and for progression (below).

Lists show them together, e.g. "Basic + JHS". Filtering by a category finds every school that runs it, alone or with others. The platform administrator changes a school's categories (section 5.3).

### Short Name

Up to **15 characters**. Longer names are cut as they are typed and flagged in imports.

It is **kept exactly as typed**, capital and small letters included ("Mozano SHS" stays "Mozano SHS"), on the Add School page, the school profile and in uploads, since a name's own spelling matters. When an upload leaves it blank, it is made from the first letters of the school's name, in capitals. Staff IDs and Student IDs made from it are always in capitals.

### SMS Name

Optional, and separate from the short name: the **sender's name phones show on the school's text messages**. Up to **11 letters, digits or spaces** with at least one letter, the most phone networks carry, and kept exactly as typed.
- A school with an SMS name sends all its texts under it. A school without one, and Vacation Classes, use the sender ID of their country's SMS partner.
- Only the platform administrators set it, on Add School or the school's page, once the name is registered with the SMS partner. A text under a name the partner doesn't know may be refused; the SMS log gives the reason.
- The school administrator sees it read-only in School Settings. It isn't a column of the schools upload.

### Phone Numbers

A phone number has two parts: the dialling code and the number. The dialling code **follows the school's country** and changes with it; it can be set to another country's for a person who lives elsewhere. A leading 0 is dropped where the country doesn't use it after the dialling code, and the number's length is checked for the country.

### School Type

```text
Public
Private
```

### Progression

How students move on at the end of each year (section 22.4). The Super Administrator sets it on the school's page; the school can't change it.

- **By class** (Basic School, JHS, SHS and most TVET): a class moves up a year group together, and the final year graduates.
- **By student** (universities and most colleges): each student registers for courses every semester and progresses on their own results.

New schools take it from their categories: a school with only College or University progresses by student, all others by class.

### GES EMIS Code

The EMIS (Education Management Information System) code is issued by the **Ghana Education Service (GES)**, just as the school code is issued by WAEC. It is shown and collected everywhere as "GES EMIS code".

Schools in other countries have the code **their own ministry of education** gives them, shown under the name used there: Código da Escola in Mozambique, NEMIS school code in Nigeria, Code établissement in Côte d'Ivoire. It must be unique, and it does the job the EMIS code does in Ghana: the administrator signs in with it, and Student IDs start with it where the school has no WAEC code. No format is enforced outside Ghana until each ministry's format is confirmed.

The Super Administrator's school list can be filtered, sorted and exported by category and by public/private type.

### School Status

```text
Active
Suspended
Pending
Archived
```

### 5.1 Bulk School Upload

The Super Administrator can upload many schools at once (Excel). Before uploading, the Super Administrator picks the **country, school type and categories** that most of the file's schools have in common — e.g. one file of public JHS schools and another of private Basic + JHS schools in Ghana. A row may override these with its own `country`, `school_type` and `category` columns. Several categories are separated with a semicolon: `Basic; JHS`.

```text
Country            (optional per row; defaults to the upload's country)
Region             (optional at upload; `province` also accepted)
District           (optional at upload)
Address
School Name        (required)
Short Name         (optional; up to 15 characters)
Category           (optional per row, one or more; defaults to the upload's categories)
School Type        (optional per row: Public / Private; defaults to the upload's type)
GES EMIS Code      (optional at upload; `school_code` in other countries)
WAEC Code          (optional at upload; WAEC countries only)
Phone, Email       (phone numbers without a dialling code get the country's; digits only)
School Administrator Name and Email (optional)
```

Any value that is provided is validated (7-digit WAEC code, no WAEC code where the country has none, unique codes, recognised categories and Public/Private type, a short name of up to 15 characters, district must belong to the region and the region to the country). The import summary reports how many schools of each type and set of categories were added. Missing values are allowed so that schools can be onboarded before all their details are known.

### 5.2 Profile Completion Prompt

If any required profile field is missing (the ministry's school code, the WAEC code where it is required, region, district, address, phone, email), the school administrator is **prompted to provide it the first time they sign in**, and cannot continue setting up the school until the profile is complete.

```text
School Admin signs in
        ↓
Profile incomplete?  ── No ──→ Dashboard / Setup Guide
        │
       Yes
        ↓
"Complete your school profile" (missing fields highlighted)
        ↓
Save → continue school setup
```

### 5.3 Who Changes the Profile

The school's **official identity** is set by the platform administrator, on the school's page under Schools: country, region, district, school name, short name, school type (public or private), categories, the ministry's school code and the WAEC code. In **School Settings → School profile** the school administrator sees them read-only, each marked "Set by the platform administrator", and asks the platform administrator to change them. Categories show only the levels this school runs, not the full list of categories a school could choose.

The school keeps its **contact details** up to date itself: address, phone, email and website.

An official detail that is still **empty** stays open to the school, so a school added without its code or district can complete its profile (section 5.2). Once saved, only the platform administrator can change it. The rule is applied when the profile is saved, not only on the form.


### 5.3 Branding and content protection

**Branding.** A school uploads its logo and picks a **primary colour** (buttons, links, highlights) and optionally a **sidebar colour**, from presets or any colour. The logo replaces the initials badge across the app and the interface uses the school's colours for everyone in that school. Text colours, hover tints and the dark-mode version are worked out automatically so any choice stays readable.

**Who signs the school's documents.** In the same place, the school chooses the **head from the staff list** (teachers, administrators and other staff at that school, not students or parents) and enters the **title** (for example "Headmaster", "Headmistress", "Principal", "Director"). The printed name is the chosen person's name. The head's **signature** can be uploaded as a picture, or the head can **sign digitally** on a pad; the drawing is saved as the signature at once. The school may also upload the **school stamp**. Pictures are PNG, JPEG or WebP, 2 MB at most; a signature on white paper works, and a PNG with a clear background prints best. Only people who may change School Settings (*Edit sessions*, `academic_sessions.update`) can see or change them. Each change is recorded in the audit log ("School branding updated", "Signature updated", "Stamp updated", "Signature removed", "Stamp removed").

**On every printed document.** Everything the platform prints or turns into a PDF carries the school's letterhead: its **logo** (or the initials badge when there is none), name, address, phone and email. That covers sign-in slips (section 22.2), transfer slips (section 22.5), gradebook and attendance prints, the assessment mark sheets and results, report cards (section 38.3) and certificates (section 38.4). Report cards and certificates also carry the head's **signature** and the **stamp**, and a **QR code with a check code** (section 38.5). Exports to Excel and CSV keep the school's name in their first row; they have no pictures.

**On the platform's server.** The logo, colours, head chosen from staff (`school_document_settings.head_user_id`), head's name and title, signature and stamp are kept on the server (`schools.logo_file_id`, `brand_primary`, `brand_sidebar`, and `school_document_settings`). The logo is public, like a letterhead: it shows on the sign-in page and on the document check page. The signature and stamp are not: only the school's own staff and the printed documents see them, and the document check page never shows them. On the server the logo, signature and stamp are PNG, JPEG or WebP (no SVG, which can carry script), checked like any upload. Endpoints: `GET`/`PATCH workspace/branding`, `PUT`/`DELETE workspace/branding/{logo|signature|stamp}` (the picture as a data URL), and the public `GET school-logos/{school}`, whose address changes with each new logo. The workspace carries the logo's address and the school's contact details for the letterhead.

**Content protection.** Per school:

- **Recording downloads** — off by default: students **watch recordings on the platform only** (no download button, download disabled in the player, a watermark with the student's name).
- **Teachers can download their class recordings** — off by default: teachers watch recordings of their live classes on the platform only, in the same watch-only player. Administrators can allow all teachers here, or individual teachers on their profile (Section 34.2).
- **Document downloads** — whether students can download PDFs, Word, Excel and other files, or only view them in the platform's document viewer (Section 27.1).

---

# 6. Academic Session Management

Academic Session Management is a **core feature of the platform**.

The system must allow schools to create and manage academic sessions based on:

- Academic year
- Semester / term
- Start date
- End date
- Status

## Academic Session Structure

```text
Academic Year
│
├── Semester / Term 1
│
├── Semester / Term 2
│
└── Semester / Term 3
```

The platform should be flexible enough to support institutions using:

- 2 semesters
- 3 terms
- Other academic structures in the future

---

## 6.1 Create Academic Session

School administrators should be able to create:

```text
Academic Year:
2026/2027

Session Type:
Semester

Semester:
Semester 1

Start Date:
September 1, 2026

End Date:
December 18, 2026

Status:
Active
```

---

## 6.2 Academic Year

Examples:

```text
2025/2026
2026/2027
2027/2028
```

In a country whose school year is one calendar year (Mozambique, section 4.1) the year is named by that year alone: `2027`. Both forms are accepted everywhere. The forms suggest the one the country uses, with matching dates: for Mozambique, three terms between 1 February and 17 December. Those dates are suggestions to edit, not the ministry's official calendar.

---

## 6.3 Semester / Term

Examples:

```text
Semester 1
Semester 2
```

or:

```text
Term 1
Term 2
Term 3
```

**Which one a school uses depends on its country and its categories.** Each country lists the categories that run semesters; the others run terms (the table in section 4.1). In Ghana, senior high schools run two semesters and basic schools (Primary and JHS) run three terms.

- **Add School** selects semesters or terms from the country and categories. Whoever adds the school can change it.
- **Import Schools** gives each school in the file its own, by the row's country and categories.
- **A school has one structure at a time**, because only one session is active (section 6.4). A school that mixes both kinds, such as JHS and SHS in Ghana, starts with terms, and Add School says so and asks for the one it follows.
- **Changing it later:** the school chooses semesters or terms each time it creates an academic year, and the newest year's choice becomes the school's.
- **Report cards** say "Next semester begins" or "Next term begins" to match their session.

---

## 6.4 Active Academic Session

Only one academic session should normally be marked as **Active** for a school at a given time.

Example:

```text
Current Academic Year
2026/2027

Current Session
Semester 1

Status
● Active
```

---

## 6.5 Active Session and Switching Sessions

**The sidebar only displays the active session** — it is not a switcher. It sits above the navigation, under the Katon360 Classroom logo. The school's name is in the top bar and the workspace switcher is in the profile menu (section 50.1). On phones the top bar shows the language as its icon only and the school's name on up to two lines, so the name isn't cut short. In the Vacation Classes workspace it reads **Active batch** (Section 49.1.7). On phones it is in the sidebar drawer. **The sidebar is the only place the session is named**: page titles and subtitles don't repeat it (a report card, a recording or a student's record still names the session it belongs to). A long session, batch or school name wraps onto more lines instead of being cut off.

```text
● Active session
2026/2027 — Semester 1
```

For people whose role has **academic_sessions.view**, clicking it opens the **Academic Sessions** page; for everyone else it is a label only. If the user is viewing a different session, a small amber line under it says so ("Viewing 2025/2026 — Semester 2").

**Sessions are set and switched on the Academic Sessions page:**

- **School administrators** (Academic → Academic Sessions): **Set active** makes an upcoming session the school's active session (only one at a time; the previous one closes for good — see below), and **View** switches the screens to another session's records. The session being viewed is marked "Viewing now", and **Back to the active session** returns to it.
- **Teachers and students**: see the active session in the sidebar. **Only if an administrator grants their role academic_sessions.view** (Access Control → Permissions) do they also get **Academic Sessions** in their navigation. There they can **View** an earlier session to look back at its classes, grades and recordings, then go **Back to the active session**. They can never change the active session. The built-in Teacher and Student roles don't have this permission by default, and without it, opening the page directly shows "You don't have access to this page".

Viewing a session updates the displayed:

- Classes
- Students
- Subjects
- Enrolments
- Assessments
- Grades
- Attendance
- Live classes
- Course activity
- Reports
- Analytics

### Closed sessions are read-only

When a session closes, its records are kept exactly as they were. **Nobody can change them** — not teachers, not school administrators, not the Super Administrator:

- No grading or regrading, no attendance corrections, no new or edited assessments, content, classes, enrolments or live classes.
- Students can still open the session's courses, lessons, recordings and SCORM packages to look back, but nothing they do is recorded: no progress, no submissions, no SCORM results (packages open in SCORM's review mode).
- Its forums stay readable but take no new threads or replies.
- A live class that was never started before its session closed can't be started any more.
- A closed session's dates can't be edited, and **Set active** is offered only for upcoming sessions. The confirmation names the session that will close.
- **Undo for 24 hours.** If the wrong session was made active, the **Super Administrator** can choose **Undo activation** for 24 hours afterwards, as long as nothing has been recorded in the newly active session yet: no lessons opened, work submitted, marks, attendance or live classes. Undo reopens the session that closed, exactly as it was, and puts the other back to upcoming; it is recorded in the audit log. After 24 hours, or once anything has been recorded, the closure is permanent. School administrators don't have Undo. The Super Administrator finds it on the school's Academic Sessions page, after opening the school's workspace. *(Decided 17 December 2026. The working version has it; the public demo doesn't.)*
- Viewing a closed session shows an amber "Records are read-only" banner, and screens hide their editing buttons. Teachers can still open a submission to read it, without the grade fields.

**Work already under way finishes.** A live class that is running when its session closes carries on normally to its end: the teacher keeps the host controls, and its attendance and recording are saved. The platform completes this itself; it is not an exception anyone can use to edit a closed session.

Closing a Vacation Classes batch (Section 49.1.7) follows the same rule.

## 6.6 Moving into the next session

Every session has its own programmes, classes, subjects and class lists (section 7). Before a new session becomes active, it is filled from the one before:

- **Within an academic year** (Semester 1 → Semester 2, Term 1 → Term 2): on the new session, **Copy structure** copies programmes, classes, subjects and teacher assignments from another session. When both sessions are in the same academic year, **Carry students forward** is ticked by default: every current student keeps their class and subject registrations. Graduates and students who have left aren't carried.
- **Into a new academic year**: students aren't copied. Students move up a year group through **promotion** (section 22.4), which also copies the classes if the new session has none yet. The Copy structure dialog says so and links to Promotion & Graduation. An empty upcoming session in a new year shows a **Promote students** button.

**Set active** warns when the session has no students yet while the active one has some, and says whether to carry students forward or promote them first.

Schools that progress by student (section 5) don't carry students forward. Their course registrations come in each semester instead (section 22.4).

---

# 7. Academic Data Isolation

Academic data should be associated with the relevant academic session.

For example:

```text
Student
    ↓
Academic Session
    ↓
Programme
    ↓
Class
    ↓
Subject
    ↓
Enrollment
```

This prevents data from different academic years from being mixed.

Example:

```text
2025/2026
└── SHS 1A
    ├── ICT
    └── Mathematics

2026/2027
└── SHS 1A
    ├── ICT
    └── Mathematics
```

Although the class name is the same, the records belong to different academic sessions.

---

# 8. User Roles

The system should support dynamic Role-Based Access Control.

Default roles:

1. Super Administrator
2. Country Administrator (one country; section 9.2)
3. School Administrator
4. Vacation Classes Coordinator (a country's Vacation Classes workspace only; section 49.1.6)
5. Teacher
6. Student

Future roles can include:

- Headmaster
- Academic Coordinator
- ICT Coordinator
- Parent
- District Officer
- Regional Officer
- Examination Officer
- Librarian
- Accountant
- Content Manager

---

# 9. Role and Permission Management

Permissions should not be hard-coded exclusively around roles.

The Super Administrator should be able to:

```text
Create Role
Edit Role
Delete Role
Assign Permissions
Remove Permissions
Assign Users to Roles
```

**Each user has exactly one role.** Assigning a new role replaces the previous one. A role that is still assigned to users cannot be deleted until those users are reassigned.

Permissions are managed **one role at a time**:

```text
Access Control → Permissions
        ↓
Select a role (e.g. Teacher)
        ↓
That role's permissions, grouped by category (collapsible)
☑ Courses   ☑ Modules   ☑ Content   ☐ Schools ...
        ↓
Save / Discard
```

The page must not show every role's permissions at once.

## 9.1 Permissions take effect everywhere, immediately

Removing (or adding) a permission changes what every user with that role can do, straight away — no exceptions for teachers or students:

- **Pages** — every page needs a permission (below). Without it the page disappears from the menu **and** opening it by its address shows *"You don't have access to this page"*. This covers the teacher and student portals, recordings, the live classroom and the learning area, as well as the school and platform administration pages.
- **Actions** — buttons check their own permission, so a role can keep a page but lose one action: *Schedule live class* (`live_classes.schedule`), *Start class* (`live_classes.start` — rejoining a running class is still allowed), *End Class* (`live_classes.end` — without it the host can only leave), *New assessment* (`assessments.create`), *Edit / Publish / Close submissions* (`assessments.update`), grading (`assessments.grade`), exporting results and gradebooks (`assessments.export`), course sections (`modules.create/update/delete`), content (`content.create/update/delete/publish`), recordings (`live_classes.recordings`).
- **Already signed in** — people who are signed in when their role changes are affected at once: the page they're on, the menu and the buttons update without reloading. A user whose account is disabled is signed out immediately.

| Page | Needs |
|---|---|
| Teacher's classes | `classes.view` |
| Teacher / student subjects | `subjects.view` or `courses.view`; the class at the top of a student's My Subjects needs `classes.view` |
| Teacher courses, analytics; student courses; the learning area | `courses.view` |
| Live classes (teacher and student), the live classroom, class reports | `live_classes.view` |
| Recordings | `live_classes.recordings` |
| Assessments, quizzes, assignments and grades (teacher and student) | `assessments.view` |
| New assessment (New test on the course page) | `assessments.create` |
| Teacher's students | `students.view` |
| Academic Sessions (teacher and student) | `academic_sessions.view` |
| School and platform administration pages | the permission shown for each in the navigation (Sections 51–52) |

Dashboards, messages, forums, calendar, notifications, profile and settings are open to every signed-in user. Presenting (Section 32.2) and the whiteboard are part of the live classroom, so they follow `live_classes.view` and the host's class controls.

## 9.2 Country Administrators

A **Country Administrator** sets up and looks after the schools in **one country**. The platform administrator adds them under **Users → Country Administrators**, choosing the country (a country can have more than one). It is a built-in platform role: it has no school, and its account records the country.

**What a country administrator does, in their country only:**

- adds schools one at a time or by import, with each school's first administrator (the country is fixed to theirs);
- edits schools' official details (section 5.3), adds school administrators, and activates or suspends schools;
- sees the country's schools, school administrators and audit trail, and its national, regional, district and school analytics;
- has their own dashboard: the country's figures, and the schools that need them (waiting to be activated, or with official details missing);
- adds **class materials** (videos, documents and links) to classes in many of the country's schools at once, and deletes only the ones they added (section 25.4).

**What stays with the platform administrator:**

- other countries: their schools, places and analytics are refused, from the menu and by address;
- archiving schools, and paid or platform-wide switches: parent access (section 22.3) and Katon AI Tutor (section 30.3) are shown but can't be changed;
- working inside a school's workspace, which a country administrator never enters;
- roles and permissions, users other than school administrators, the catalogue, content, the learning materials library, Vacation Classes, emails and platform settings.

The limit is by country, not by permission: even if the role were given more permissions, platform-wide pages stay closed to it. The role can't be given in **Role Assignments**, which has no country to choose; it is given where country administrators are added. A user who leaves the role loses the country limit with it.

The top bar shows the country's name. Default permissions: `schools.view`, `schools.create`, `schools.update`, `schools.suspend`, `users.view`, `users.create`, `users.update`, `analytics.national`, `analytics.region`, `analytics.district`, `analytics.school`, `class_materials.manage`, `grading.manage`, `announcements.broadcast`.

---

# 10. Permission Categories

## School Permissions

```text
schools.view
schools.create
schools.update
schools.delete
schools.suspend
```

## User Permissions

```text
users.view
users.create
users.update
users.delete
users.import
```

## Student Permissions

```text
students.view
students.create
students.update
students.delete
students.import
students.export
students.promote
students.transfer
```

## Teacher Permissions

```text
teachers.view
teachers.create
teachers.update
teachers.delete
```

## Academic Permissions

```text
academic_sessions.view
academic_sessions.create
academic_sessions.update
academic_sessions.activate

programmes.view
programmes.create
programmes.update
programmes.delete

classes.view
classes.create
classes.update
classes.delete

subjects.view
subjects.create
subjects.update
subjects.delete
subjects.assign
```

## LMS Permissions

```text
courses.view
courses.create
courses.update
courses.delete

modules.create
modules.update
modules.delete

content.create
content.update
content.delete
content.publish
```

## Live Classroom Permissions

```text
live_classes.view
live_classes.create
live_classes.schedule
live_classes.start
live_classes.end
live_classes.recordings
live_classes.download_recordings   (school and platform admins by default; not teachers — section 34.2)
```

## Assessment Permissions

```text
assessments.view
assessments.create
assessments.update
assessments.delete
assessments.grade
assessments.export
```

## Analytics Permissions

```text
analytics.school
analytics.district
analytics.region
analytics.national
```

## Library Permissions

```text
library.manage
```

`library.manage` lets a role add, edit, show, hide and delete the class library's shared materials (section 25.3). Only the Super Administrator has it by default, because the library reaches every school.

## Class Materials Permissions

```text
class_materials.manage
```

`class_materials.manage` lets a role add class materials to chosen classes and delete them (section 25.4). School Administrators, Country Administrators and the Super Administrator have it by default.

## Announcement Permissions

```text
announcements.manage
announcements.broadcast
```

- `announcements.manage` posts a school's announcements (section 41.4). School Administrators and Vacation Classes Coordinators have it by default.
- `announcements.broadcast` sends announcements to many schools at once (section 41.4.1). Country Administrators, in their own country, and the Super Administrator have it by default.

## SCORM Permissions

```text
scorm.upload
scorm.export
```

**SCORM is managed by the Super Administrator only.** By default only the Super Administrator has either permission:

- `scorm.upload` (add SCORM packages to courses). Teachers and School Administrators don't see SCORM when they add or import content.
- `scorm.export` (export courses as SCORM packages).

Both are deliberately separate from the content permissions, so School Administrators and Teachers never receive them automatically. `scorm.export` matters most: It is deliberately separate from the content permissions so School Administrators and Teachers never receive it automatically — an export takes a whole course, including quiz answer keys, off the platform. It can be granted to another platform role if needed.

---

# 10.1 Sign-in Identities and Usernames

Every person has a **platform username** in addition to the names their school uses. The platform username identifies them uniquely across the whole platform, so other existing products (e.g. the school management and admission systems) can integrate against it.

## Platform username (every user)

- Generated by the system when the account is created — never typed in by an administrator. (Used for sign-in by everyone except school administrators, who sign in with their school code.)
- Unique across the platform, e.g. `KTNC1000417`. The prefix is **KTNC**, from Katon360 Classroom. New accounts are given this prefix. Usernames already issued with the old `cp` prefix keep working, because a platform username never changes.
- **Never changes**, even if the person's school, WAEC code, email or staff ID changes. Integrations should store this value.

## School username (students)

- Generated by the system from the **school's WAEC code**, a running number within the admission year, and the **admission year's last two digits**: `0010712-0001-26`, `0010712-0002-26`, … Numbering restarts for each admission year.
- When the student's Student ID (Section 22.1) already uses the WAEC code, the school username **is** the Student ID, so the two never differ.
- Issued automatically when a student is created or imported at a school that has a WAEC code.
- **Schools in countries without WAEC have no WAEC code**, so their students sign in with the platform username. Nothing is missing and no one is prompted to generate usernames.
- **If a school in a WAEC country has no WAEC code yet**, the student is created with only a platform username and signs in with it.
- When the WAEC code is added later (profile completion prompt, School Settings, or by the Super Administrator), the school administrator is prompted to **generate school usernames** for all students who don't have one. A "Generate usernames" action is also on the Students page for as long as any student is missing one. Students are notified of their new username; their platform username keeps working.

### School username and Student ID

The school username is a **sign-in name**; the Student ID (Section 22.1) is the student's **record number** on documents, lists and imports. They are separate:

| | School username (Section 10.1) | Student ID (Section 22.1) |
|---|---|---|
| Purpose | Signing in | Identifying the student's record |
| Format | `WAECCODE-NNNN-YY` | `SCHOOLCODE-NNNN-YY` |
| School without a WAEC code | Not issued — the student signs in with the platform username | Uses the GES EMIS code or short name as the prefix |
| After the WAEC code is added | Generated by the admin ("Generate usernames") | Unchanged |

## School administrators — school code only

School administrators sign in **only** with their school's **official code** and their own password: the code its education ministry gave it (the GES EMIS code in Ghana, the Código da Escola in Mozambique, the NEMIS school code in Nigeria…) or, where WAEC runs the exams and the school has one, its **WAEC code**. Either works. They are **not** given a generated sign-in number, and their email does not work on the sign-in page once the school has a code.

- A school can have more than one administrator; they all use the school's code, and each one's own password decides which account signs in.
- **Until the school has an official code** (e.g. it was bulk-imported without one, section 5.1), its administrator signs in with their email so they can complete the profile (Section 5.2). As soon as a code is saved, they are told to sign in with the school code from then on.
- The platform-run Vacation Classes workspace has no official code, so its coordinators sign in with their email.

## Staff ID (teachers)

- The teacher's staff ID is **collected from the teacher** (entered by the school when the teacher is added or imported).
- When the school leaves the staff ID blank, the platform generates one: the school's short name with spaces removed, then `STF`, then a number, joined with hyphens (e.g. `KATON-STF-014`). Older IDs that used slashes still work for sign-in.
- Staff IDs are issued by each school, so the same ID can exist at two schools. If a staff ID matches more than one account, the sign-in page asks the teacher to use their email or platform username.

## Signing in

The sign-in page has a single **"Email, username, staff ID or school code"** field and a password:

```text
School administrators → the school's ministry code (GES EMIS, Código da Escola…) · its WAEC code, if any (only)
Students              → school username (WAEC prefix) · platform username · email
Teachers              → staff ID · email · platform username
Everyone else         → email · platform username
```

All sign-in names are case-insensitive. Outside Ghana, the ministry's school code takes the place of the GES EMIS code. The Vacation Classes "I already have an account" sign-in accepts the same names.

## Two-step sign-in

Accounts that reach many schools also need a 6-digit code from an **authenticator app** (Google Authenticator, Microsoft Authenticator and similar) after the password.

- **Required** for the Super Administrator and Country Administrators. The first time they sign in, they set it up before anything else: scan the QR code, type a code to confirm, and keep their recovery codes.
- **Optional** for everyone else, school administrators included: anyone can turn it on under **Profile → Security**, and turn it off again with their password and a code.
- **Recovery codes:** ten codes, shown once when two-step sign-in is turned on. Each works once in place of an app code. Making new ones cancels the old ones.
- **A lost phone:** use a recovery code. If those are lost too, the Super Administrator can reset another person's two-step sign-in (recorded in the audit log), and that person sets it up again at their next sign-in. The platform's operators can do the same for the Super Administrator on the server.
- Codes by text message or email aren't offered: they arrive late on poor networks and are easier to intercept.

## Forgotten passwords and invitations

- **Forgot password?** on the sign-in page emails a link to choose a new password. It works once, for 60 minutes. The page gives the same answer whether or not the email belongs to an account. Choosing a new password signs the account out everywhere else.
- **A student without an email, or with one they can't open, gets a one-time code from their school.** Only the school's administrators can give it out; teachers can't. The student never needs an email:

```text
Forgot password? → I'm a student without an email → chooses their school → types their username or a number they know
        ↓
Every administrator of the school gets an alert in the app and by email
        ↓
An administrator opens the student from the alert and phones the guardian number on record
        ↓
Reset password with a code → print it, or text it to the guardian
        ↓
Student opens /activate, types the username and code → chooses a new password
```

  - **It works in the holidays too**, because the student asks from the sign-in page and the code can go to the guardian's phone. A school should keep guardians' numbers up to date: a wrong number has to be corrected on the student's record before the code is texted.
  - **A student who has forgotten the username can type a number instead**: the JHS index number (or their country's exam number), the 12-digit index number, the Student ID, or the School ID from their school's own system (section 22.1). **The school is chosen first**, from a searchable list of the active schools in the student's country, and a number is only looked up in that school, so it is never searched for across schools. If a number could still mean more than one student there, nobody is alerted. The page therefore tells the student to phone the school if nobody calls within two days.
  - **Asking never sends a code.** Anyone can type a classmate's username or number, so an administrator always checks first. The page gives the same answer whatever is typed, and passes on one request a day for each student (another is allowed once a code has been given out).
  - **A reset code works for 24 hours**, not 14 days. The old password keeps working until the code is used.
  - **After the reset** the student gets a notification naming the administrator who gave out the code, and is told to report it if it wasn't them.
  - The button is always on a current student's page, beside **Email a reset link** when there is an email.
  - Someone registered only for Vacation Classes uses the email they registered with.
- **Show what was typed:** every password box, for signing in, choosing a new password or confirming an action, has a button that shows or hides the password.
- **Invitations:** a new school administrator, country administrator, teacher or parent with an email gets an email with a link to choose their password. It works for 7 days and can be sent again; until then the account shows as *Invited*.
- Emails come from the platform's own address. Accounts with made-up or example addresses are never emailed.

## First sign-in for students without an email

An email address is **optional** for students, and the platform never makes one up. A student with an email is invited by email. A student without one gets a **sign-in slip** from the school:

```text
Students, a class, a student's page, or the end of an import → Sign-in slips
        ↓
Print the slips, and optionally text each guardian
        ↓
Student scans the QR code, or opens /activate and types the username and code
        ↓
Chooses a password → signed in
```

- **On the sign-in page** the button is **First time here, or have a code from your school?**
- **On the slip:** the student's name, class, username, one-time code, a QR code and the address to open.
- **The code** is eight letters and numbers, without easily confused ones such as O and 0. It works **once**, for **14 days** (24 hours when it replaces a forgotten password), and locks after **5 wrong tries**.
- **Typing the code:** it shows in capitals and the dash appears by itself after the fourth character. A pasted code works with or without the dash. The transfer code field (section 22.6) does the same.
- **The platform keeps only a hash of the code.** A lost slip can't be reprinted: issuing a new one cancels the old one. The text message sent to the guardian is logged with the code blanked out.
- **Passwords** have at least 8 characters with a letter and a number. Pupils in a Basic (Primary) class may use a PIN or password of at least 6 characters, also at a school that runs JHS or SHS as well.
- Until the student has chosen a password, the account can't sign in and shows as *Invited*.
- The QR link fills in the form, then the code is removed from the address bar.
- Issuing codes is recorded in the audit log, with the number of students and texts but never a code.

## Where usernames appear

**Wherever a student's name is shown, their username is shown under it** (their school username, or their platform username until the school has a WAEC code). This covers student lists and class rosters, enrolments, submissions and grading, the gradebook, attendance registers, course progress, live-class attendance and reports, vacation registrations, forum posts, messages, and the live classroom's participant list and breakout rooms. Where the name sits inside a sentence (e.g. "Ama Boateng · 0010712-0042-26 · 2h ago"), the username follows the name inline.

- Students list (school and platform username columns, search and export)
- Student and teacher profile pages (a "Sign-in names" card with copy buttons)
- Each user's own Profile page ("Your sign-in names")

## Profile photos and profile pages

Every signed-in person has a **Profile** page from the account menu. They can upload a photo (PNG, JPEG or WebP), replace it, or remove it, and keep their name and phone up to date. The photo shows on their avatar. Each person also has a dedicated profile page (`/profile/{id}`) with their photo, name, username, role and school. People at the same school can open one another's pages. Contact details stay on the person's own Profile page.
- Teachers list (staff ID, platform username and phone with the country code and no plus sign, search and export)
- Super Admin Users directory (platform username, search and export)

---

### 10.1.1 One student, one account

A student may register for Vacation Classes before their school joins the platform. When the school adds them later, they must not end up with two lives on the platform. **What identifies the person is their account** (its platform username never changes); the school and Vacation Classes each keep their own student record on it.

**When the school adds a student** (one at a time or from a file), the platform looks for a Vacation Classes account that belongs to no school yet:

| What agrees | What happens |
| --- | --- |
| The whole index number (12 or 14 digits), the name and the date of birth | The school's record is added to that account. The email, password, Vacation Classes, recordings, receipts and badges stay, no slip or invitation is needed, and the student is told by notification and email |
| The index number only, or the name, date of birth and guardian's phone | A new account is made, with a note that the student may have another one |
| Only the email | A new account is made without the email, with a note |

Notes never stop a file from being imported. The rule is strict because a school can give its students new passwords: a wrong match would hand it someone else's account. Email or phone alone never decides, since families share them. Outside Ghana there is no platform-wide index number, so there the student always joins the accounts themselves.

**The student joins the two accounts themselves** when the school couldn't. Neither the username nor the index number is needed:

- At their first sign-in with the school's account they are asked once: "Have you used Katon360 Classroom before?" They can say no, or do it later from **Profile**.
- They enter the email (or username) and password of the Vacation Classes account. Being signed in to one and knowing the other's password proves both are theirs. A forgotten one is reset by email first.
- Everything moves to the school's account, which keeps its username and password. The other account's email is taken over where the school gave none, its old username still signs in, and its password stops working.
- Refused: staff accounts, accounts that belong to another school (that is a transfer, section 22.6), and a school account that already has Vacation Classes.

**A student who forgets their index number** can copy it from their Profile, if they or their school gave it.

---

# 11. Super Administrator

The Super Administrator has complete platform-level control.

## Super Admin Capabilities

- Manage schools
- Create schools
- Edit schools
- Suspend schools
- Create school administrators
- Manage all users
- Manage roles
- Manage permissions
- View all programmes
- View all classes
- View all subjects
- View platform activity
- View national analytics
- View regional analytics
- View district analytics
- View school analytics
- View live classes
- View recordings
- View system logs
- Manage platform settings

---

# 12. Super Admin Dashboard

```text
Good Afternoon, Administrator

Platform Overview

┌─────────────────┐
│ Countries       │
│ 3               │
│ GH · NG · CI    │
└─────────────────┘

┌─────────────────┐
│ Schools         │
│ 1,284           │
└─────────────────┘

┌─────────────────┐
│ Students        │
│ 485,320         │
└─────────────────┘

┌─────────────────┐
│ Teachers        │
│ 18,430          │
└─────────────────┘

┌─────────────────┐
│ Active Users    │
│ 362,810         │
└─────────────────┘
```

After sign-in, the Super Administrator and a Country Administrator open this dashboard.

The **Countries** card counts the countries with at least one active school and lists their codes. It opens Country Analytics. The "Students by country" chart below compares enrolment across countries and links to Global Analytics.

Additional cards:

- Live Classes Today
- Courses
- Assessments
- Assignments
- Platform Storage
- Monthly Active Users

---

# 13. School Administrator

School administrators belong to a specific school.

They can manage:

- School profile
- Academic sessions
- Students
- Teachers
- Programmes
- Classes
- Subjects
- Subject enrolments
- Live classes
- Assessments
- Grades
- Attendance
- School analytics

They cannot access another school's data.

---

# 14. School Administrator Dashboard

After sign-in, a School Administrator opens this dashboard.

```text
School Dashboard

Academic Session
2026/2027 — Semester 1

Students              Teachers
2,430                 82

Classes               Subjects
56                    174

Live Classes Today    Active Students
18                    1,982
```

---

# 15. Teacher

Teachers should be able to:

- View assigned classes
- View assigned subjects
- Manage course content
- Create modules
- Create lessons
- Upload files
- Add external resources
- Create assignments
- Create quizzes
- Create assessments
- Schedule live classes
- Conduct live classes
- View students
- Grade students
- Export grades
- View performance analytics

---

# 16. Student

Students should be able to:

- View enrolled classes
- View enrolled subjects
- Access course materials
- Attend live classes
- Watch recordings
- Submit assignments
- Take quizzes
- View grades
- Participate in chat
- View announcements
- Track learning progress

---

# 17. Programme Management

Programmes should belong to a school and academic structure.

Examples:

```text
General Arts
General Science
Business
Home Economics
Visual Arts
Agricultural Science
STEM
```

### Programme Fields

```text
Programme Name
Programme Code
Description
School
Academic Session
Status
```

### 17.1 Programme & Subject Catalogue

Programmes and subjects come from a **catalogue** maintained by the Super Administrator, so names and codes are consistent across schools (which also makes national analytics comparable).

**Each country has its own catalogue.** Ghana's SHS programmes are not Nigeria's.
- The catalogue page has a country picker.
- Schools see only their own country's catalogue.
- A code only has to be unique within one country: Ghana and Nigeria can both have `GSCI`.
- A school's catalogue request is added to its own country's catalogue when approved.

**Codes are made automatically.** When someone types the name of a programme or subject, its short code appears: the first four letters of one word (Robotics → `ROBO`), a letter and three letters for two words (General Science → `GSCI`), and the first letters of three to five words (Religious and Moral Education → `RME`). Small words such as *and* and *of* don't count.
- A made code is never one that a programme or subject in that country's catalogue already has: a number is added (`ROBO2`).
- The person can type their own code instead. A code already used for the same kind of entry is refused.
- It works the same in the add form, in a file, in a school's request and when a request is approved.

**Each subject says which kinds of school teach it** (Basic, JHS, SHS and so on). One that names none is for every school.
- When a school adds subjects, it sees those of its own categories. It can tick **Also show subjects taught at other kinds of school**. A school whose categories have no subjects yet (TVET, for now) sees the whole list.
- The Super Administrator sees **Taught at** on the catalogue page, can filter by it, and sets it on each subject.
- A subject added from a file or by approving a request is for every school until this is set.

**Ghana's subjects** are those on the Ministry of Education's curriculum site, as listed at edumawu.com/curriculum-resources in December 2026: 65 subjects, 58 of them taught at SHS. The site gives Basic learners only the Ghanaian languages, so the other Basic subjects come from its teachers' section. The 12 Ghanaian languages are offered at JHS too. TVET subjects aren't published there yet. Subjects no longer on the list (such as Cost Accounting and Picture Making) can't be newly chosen; schools that already offer one keep it, with its marks and materials, under the name they have.

Schools do not type programmes or subjects in freely. Instead they **select the ones they offer** from the catalogue:

```text
School Admin → Programmes → Add programmes
        ↓
Tick the programmes offered at this school
☑ General Science
☑ General Arts
☑ Business
☐ Visual Arts
        ↓
Added to the current academic session
```

The same applies to subjects.

### 17.2 Catalogue Requests

If a programme or subject the school offers is not in the catalogue, the school administrator **submits a request**:

```text
School requests "Robotics" (subject)
        ↓
Super Admin reviews the request
        ↓
Approve → added to the catalogue (and to the requesting school)
Decline → with a reason
        ↓
Requester receives a notification of the outcome
```

Request fields: type (programme / subject), name, suggested code, description, reason, requesting school, requester, status (Pending / Approved / Declined).

---

# 18. Class Management

Administrators should be able to create classes.

```text
Class Name
Programme
Academic Session
Year group
Class Teacher
Capacity
Status
```

Example:

```text
SHS 1A
General Science
2026/2027 — Semester 1
Form Teacher: Mr. Mensah
Capacity: 50
```

**Capacity** is at most the platform administrator's limit, set in Platform Settings → Class sizes: one limit for schools (200 at first) and a larger one for Vacation Classes workspaces (1,000 at first), because those classes are taught online to students from many schools. The platform administrator can raise either limit. A class already above a lowered limit keeps its capacity but can't be made larger.

**Year group** is chosen from the school's own year groups (School Settings → Year groups, section 22.4). A class that still has a year group the school has since removed keeps it until it is moved to another year group.

**Picture.** A class may have a cover picture, chosen when it is created or edited (PNG, JPEG or WebP). The browser cuts it to 16:9 from the middle and shrinks it before it is sent, and it can be changed or removed later. It shows beside the class in the Classes list, on the class's page (whole, at 16:9, beside the Students, Subjects, Level and Status figures; above them on a phone) and on the teacher's My Classes cards. A class without one shows its first letters instead. Copying a session's structure (section 22) carries the picture over, and the old picture is deleted only once no class uses it.

---

# 19. Subject / Course Management

Subjects represent the academic courses students take.

Example:

```text
ICT
Mathematics
English Language
Biology
Physics
Chemistry
Economics
Government
```

### Subject Fields

```text
Subject Name
Subject Code
Description
Programme
Academic Session
```

Subjects are selected from the platform catalogue (see 17.1); subjects not in the catalogue are requested (see 17.2).

**Picture.** A subject may have a cover picture, chosen when the subject is edited, in the same way as a class picture (section 18). It shows beside the subject in the Subjects list, on the teacher's My Subjects cards and on the student's subject cards on My Subjects and the dashboard. On those cards it stands at the left with rounded corners, as tall as the card, and the name, details and progress bar line up beside it. A subject without a picture, or whose picture can't be loaded, shows the first letters of its name on its colour instead.

---

# 20. Teacher Assignment

Administrators should be able to assign teachers to subjects.

On the Add teacher and Edit teacher forms, **Specialisation** takes each field as a tag: a comma or Enter ends one, Backspace in the empty box removes the last, each tag has its own remove button, and repeats are dropped. It is still saved as one comma-separated text (`ICT, Mathematics`), the same as the teacher import.

```text
Subject:
ICT

Teacher:
Mr. Eric Dzontoh

Classes:
☑ SHS 1A
☑ SHS 1B
☐ SHS 1C
```

---

# 21. Student Subject Registration

Students can be registered for subjects within a class.

Administrators can:

```text
Register Individual Student
Register Entire Class
Bulk Register Students
Remove Registration
```

Example:

```text
SHS 1A

☑ ICT
☑ Mathematics
☑ English
☑ Physics
☐ Economics
```

---

# 22. Student Management

Administrators should be able to:

- Create students
- Edit students
- View students
- Import students
- Export students
- Assign students to classes
- Register students for subjects
- View student activity
- Generate WAEC-prefixed school usernames for students who don't have one (spec section 10.1)

**Year group and class** are two details: the year group is SHS 1, the class is SHS 1 Science A. The students list shows both, filters by a whole year group or by one class, and exports both; the student's page lists each, and a report card adds the year group when the class's name doesn't say it.

## 22.1 Student ID and index number

Every student has a Student ID. Students can also have the number from their junior high exam and the ID from their school's own system. **Both are optional: a school that has them adds them, and one that doesn't leaves them empty.** What is asked for depends on the school's level and country:

| School | Junior high exam number | Student ID |
|---|---|---|
| Basic School (Primary) in Ghana | Not asked for | Generated |
| JHS in Ghana, or a Basic School with JHS classes | Optional; no 12-digit index number is made from it | Generated |
| SHS in Ghana | Optional; with the admission year it makes the 12-digit index number | Generated |
| TVET in Ghana | Optional | The school's own number, or generated |
| College, University (any country) | Not asked for | The institution's **own student number**, required |
| Basic School (Primary) outside Ghana | Not asked for | Generated |
| JHS and SHS outside Ghana | Optional, under the country's own name; no 12-digit index number is made from it | Generated |
| TVET outside Ghana | Optional, the same way | The school's own number, or generated |

**Schools with several categories** follow the student's class: at an SHS with TVET, a student placed in SHS 1 gets a generated Student ID and a student in Year 1 can have the school's own number. The Add Student form puts **Class** first and its fields follow it. Until a class is chosen, only what every category needs is required. Imports at these schools need a class on every row.

The fields:

| Field | How it is set | Example |
|---|---|---|
| **Student ID** | Generated by the platform, **read-only**, unless the institution uses its own student numbers (table above). Format `SCHOOLCODE-NNNN-YY`: the school's WAEC code (its EMIS code or short name until it has one), the student's auto-generated number within the admission year, and the admission year's last two digits. | `0030501-0001-26` |
| **JHS index number** | Optional. Entered by the admin: the student's BECE index number from JHS, **10 digits**, or **14 in special cases**. Numbers only: letters are refused, never dropped. Outside Ghana **each school gives its own name for it**: *Name of the junior high exam number*, optional, on the Add School form, on the profile a school completes at its first sign-in and in School Settings (asked of schools with JHS, SHS or TVET). Vacation Classes coordinators set theirs in Settings. The student form, lists, exports and registration form then use that name; left empty, it reads *National exam number* (*Numéro matricule* in Côte d'Ivoire). Schema: `schools.exam_number_name`; server: `PATCH workspace/profile`, `POST` and `PATCH schools`, and `PUT vacation/exam-number-name`. The numbers can have letters and digits, up to 30 characters. | `0012345678` |
| **School ID** | Optional. The ID the student already has in the school's own management system, up to 40 characters. Used once in each school; another school may use the same one. Not asked for where the institution's own number is already the Student ID (colleges, universities, TVET). Staff who see students' private details see it. A transfer leaves it behind, because it belongs to the old school. | `SIS-0042` |
| **Admission year** | Entered by the admin: four digits, from 1990 up to next year. | `2026` |
| **Index number** | Derived, **read-only**: the JHS index number followed by the last two digits of the admission year — **12 digits**: 1020304050 admitted in 2026 is `102030405026`. A 14-digit number is complete already, so no year is added. | `102030405026` |

- The Add/Edit Student form shows the Student ID and index number filling in live as the admission year and JHS index are typed.
- **A student's page shows one of the two:** the index number, which already holds the JHS index number and the admission year. Where there is no index number (JHS, outside Ghana, or a JHS index number without an admission year), it shows the JHS or exam number instead.
- The index number is **unique across the platform**. Saving a student whose index number is already registered shows "Already registered to *Name (School)*", which also catches a student being added twice or registered at two schools.
- **Without an index number**, a student with the same name, date of birth and guardian phone as one already registered is shown as a **possible duplicate**. Twins and shared phones are real, so a person decides; it isn't blocked.
- Student lists, the user directory and imports **search and match by index number** (and by exam number, School ID or Student ID), so a student can be found and mapped between schools, vacation batches and imports with one number.
- **Add Student** is in the side menu under Students, and as a button on the Students page, on the Import Students page (*Add one student*) and in an empty students list. All open the same form (`/school/students?add=1`), for people with `students.create` while the academic session is open.
- The Add Student form is a mobile-first dialog: it scrolls within the screen, groups fields into Student / Admission & identification / Contact, and keeps **Save** pinned at the bottom on phones.

## 22.2 Numeric-only fields

Every field that holds a number accepts **only digits** — letters and symbols typed or pasted are dropped as they are entered (the phone shows a numeric keypad):

- Digits only: index numbers, admission years, IDs, codes, card numbers, CVC, durations, counts, limits
- Decimal: marks, prices, percentages (one decimal point)
- Signed decimal: numeric answers in assessments (a leading minus is allowed)
- Phone: digits, spaces and a leading `+`


## 22.3 Parents and Guardians

Parents and guardians can sign in and follow their children ("wards"). This is decided **per school by the Super Administrator**, because it suits some levels and not others:

- **Where it is set:**
  - in the **Add School** wizard (School step, **Parent access** switch);
  - later on the school's page under Schools, in the School profile card.
- **Defaults:** on for schools that run Basic or JHS, alone or with other categories. Off for schools with only SHS, TVET, college or university students, who are expected to manage their own learning. Imported schools take their categories' default.
- **Who can change it:** only the platform. School administrators can't, so it can't be switched on or off without the platform agreeing.
- **Turning it off:** parents can no longer sign in, and the parent pages disappear from the school's menus. Parent accounts and links are kept, so turning it back on restores them.

**School administrators** (where parent access is on):
- **Student → Parents & guardians** adds a parent with name, email, phone and relationship (mother, father, guardian, other). The name and phone start from the guardian already on the student's record.
- Until an account is added, the card shows that recorded guardian's name and phone, says they have no account to sign in with yet, and offers **Create account**.
- **The email is optional.** With one, the parent receives an invitation to set a password. Without one, a phone number is needed, and the parent gets a **sign-in slip** (section 10.1): their platform username and a one-time code, shown once to print and, if ticked, texted to their phone. The slip opens as soon as the parent is added.
- The key button beside a parent gives a new code later, also when they have forgotten their password. The code works for 14 days before their first sign-in and 24 hours after it.
- Without an email, a parent of the school with the same name (in any order or capitals) and the same phone is the same parent.
- A parent who already follows a brother or sister is **reused**, so one sign-in covers all their children at the school.
- Unlinking a parent from their last child disables the account.
- **Students → Parents & Guardians** lists every parent account, its children, status and last sign-in.
- The permissions are `guardians.view` and `guardians.manage` (school administrators have both by default).

**Parents** sign in with their email or platform username and land in the **Parent** portal: Dashboard, My Children, Messages and Notifications. For each child, in the school's active session, they see:
- **At a glance:**
  - learning progress;
  - average score and grade;
  - live-class attendance;
  - work due, with overdue or missed work flagged;
  - when the child last signed in.
- **Subjects:** each subject's teacher and how much of the course is completed.
- **Grades:** each marked assessment with its score, WAEC grade and the teacher's feedback.
- **Work:** every assignment, quiz and test, marked to do, overdue, submitted, graded or missed.
- **Live classes:** coming up, and for each class held whether the child attended, joined late, left early (in the room for less than three quarters of the class) or missed it, with minutes attended.
- **Activity:** lessons completed, work handed in and live classes joined, newest first.

**Messages:** parents message their children's teachers and the school's administrators, and can ask a teacher for a meeting, choosing one of the teacher's free times (section 41.2.2).

Apart from messages, parents only ever **read**. They can't:
- see other students, class forums or teaching pages;
- change work, grades or attendance.

A parent opening any other portal's page gets "You don't have access to this page".

**On phones** the parent pages fit the screen with no sideways scrolling: the child's tabs wrap onto two rows, grades and live-class attendance show as one row per item instead of a wide table, and dates under "Due next" and "Next live classes" go under the title. The school's **Parents & Guardians** list does the same, one row per parent.

### 22.3.1 Contacts the school left out

A school can register students without a phone number for the student or for their parent or guardian. On the working version, a student with any of these missing is asked for them **every time they sign in, until they are given**: the parent's or guardian's name and phone, and the student's own phone.

- Only what is missing is asked for. "-", "N/A" and all zeros count as missing.
- **Not now** closes it until the next sign-in, or until the browser tab is closed. A student doing an assessment is never interrupted.
- A student without a phone, such as a primary school pupil, ticks **I don't have my own phone** and their parent's or guardian's number is used. Typing that number as their own is refused, so it is never a mistake.
- Names are saved in capitals and phones as digits with the country code (section 23.1).
- **A guardian's name or phone the school recorded can't be changed here.** The school phones that number to check who someone is (section 10.1). Only the school changes it.
- The school sees the details on the student's page, and the audit log records that the student gave them.

Vacation Classes have no parent portal. There, guardians are kept informed by the SMS alerts in section 49.1.8.

## 22.4 Promotion, repeating and graduation

At the end of each academic year, students move up a year group, repeat it, graduate or leave. Last year's records never change: a student who was in **2A1** in 2026/2027 and is promoted to **3A1** has a class place in each year's session, and both stay on their record. Their **Class history** card (on the student's page) lists the class they were in each session.

This section applies to schools that progress **by class** (section 5). Vacation Classes run in batches and have no promotion.

### 22.4.1 Year groups

Each school has an ordered list of year groups in **School Settings → Year groups**, lowest first. Students who complete the **final year** graduate. A school has **only one final year: its last year group**.

| Category | Default year groups | Final year |
|---|---|---|
| Basic School | Basic 1 – Basic 6 | Basic 6 |
| JHS | JHS 1 – JHS 3 | JHS 3 |
| SHS | SHS 1 – SHS 3 | SHS 3 |
| TVET | Year 1 – Year 3 | Year 3 |
| College, University | Level 100 – Level 400 | Level 400 |

A school with several categories starts with all their year groups in one list, and the last of them is its final year. At a Basic + JHS school, Basic 6 moves on to JHS 1 and JHS 3 is the final year. At an SHS + TVET school the list runs SHS 1 – SHS 3, then Year 1 – Year 3, so Year 3 is the final year; the school reorders or removes year groups to suit how it runs.

Administrators can add, rename, reorder and remove year groups:
- The last year group shows **Final year**. To make another year group the final year, move it to the bottom.
- When the school's categories change, its year groups follow. If the list was never edited it becomes the new default list, keeping any year group that current classes use. If it was edited it is kept, and the new category's year groups are added at the end.
- Renaming a year group renames it on the classes of the active and upcoming sessions; closed sessions keep the name they had.
- A year group can't be removed while classes in the active or upcoming sessions use it.
- **Use the default year groups** puts back the categories' list.

Class forms offer only the school's year groups (section 18).

### 22.4.2 Promoting students

**Academic → Promotion & Graduation** (permission **students.promote**, which School Administrators have) walks through four steps.

1. **Sessions.**
   - **Promote from:** normally the last session of the year that's ending. It can be closed already, since promotion only reads it.
   - **Into:** an upcoming session of a later academic year that has no students yet in any of its sessions, normally its first term or semester.
   - If the new year doesn't exist yet, the page links to Academic Sessions to create it. If the target session has no classes, **Copy classes** copies last year's programmes, classes, subjects and teacher assignments into it.
2. **Classes.** Each class of the old year is matched to a class one year group up: the same programme and the same stream, read from the class name (2A1 → 3A1, SHS 2B → SHS 3B, JHS 1 Gold → JHS 2 Gold). If only one class of that programme exists at the next year group, it is used. The administrator can change any match. Classes in any final year show **Graduates**. A class whose year group isn't on the school's list gets a warning, because it has no next year group.
3. **Students.** One class at a time, every current student is listed with an outcome:
   - **Promote** (the default below the final year): to the matched class.
   - **Repeat:** to the class in the same year group next year with the same stream. The administrator can pick another.
   - **Graduate** (the default in a final year, and only offered there).
   - **Leave the school:** the student is marked withdrawn and can't sign in. Their account stays open if they still study elsewhere on the platform, such as Vacation Classes.

   Any student can be sent to a different class. Students who already graduated or left don't appear.
4. **Review.**
   - Counts of students promoted, repeating, graduating and leaving.
   - How many students each new class will have, with a warning above its capacity.
   - For graduates: the graduation date (default: the end of the old session), the cohort (default "Class of 2027") and how long they keep alumni access.
   - Students left without a class are listed, and **Apply promotion** stays disabled until each has one.

Applying:
- places students in their new classes;
- registers them for the new class's core subjects and for the electives they took last year (matched by catalogue code). A student with no registrations last year gets all the class's subjects;
- marks graduates and leavers.

It is recorded in the audit log.

**Undo.** The page lists every promotion. Until the target session becomes active, **Undo** removes the class places and registrations the promotion created, and makes its graduates and leavers current students again. After that the new year's records are real records and change one at a time. Only one promotion can be applied into an academic year, and the page only offers years whose sessions have no students yet; undo it to run it again.

### 22.4.3 Graduation

Final-year students graduate in the promotion. They can also graduate earlier, since SHS 3 and JHS 3 students usually leave after WASSCE or BECE, before the year ends:
- A final-year class's page has **Graduate class**.
- It asks for the graduation date, the cohort and alumni access, with every current student of the class ticked.
- Graduated students keep their place in the class list with a **Graduated** badge, and promotion leaves them out.

**Alumni access** is chosen per graduation: **30 days**, **3 months** (the default), **1 year**, or **no access after graduating**. Until it ends, a graduate:
- signs in to their **last session**, with a banner saying when they graduated and until when they can look back;
- can open their courses, grades and recordings, but nothing they do is recorded: no submissions and no lesson progress;
- remains followed by their parents, who see that last session.

When it ends, the graduate can't sign in ("Your access ended on …, after you completed school") and their parents no longer see them.

The student's page shows the graduation date, cohort and alumni access. **Reinstate** (permission **students.promote**) undoes a graduation or a leaving made by mistake; the student then needs a class in the session they return to.

**Moving on to another school.** A person's account belongs to the platform and their student record to the school. When a JHS graduate is admitted to an SHS on Katon360 Classroom, the SHS creates its own student record for the same person, found by their BECE index number (section 22.1). The JHS record stays as it was. A student who moves school before finishing is transferred instead (section 22.6).

### 22.4.4 Universities and colleges

Schools that progress **by student** (section 5) don't promote classes together:
- Students register for courses every semester. A course can mix year groups, including students retaking it.
- A student moves up a year group (Level 100 → 200) when their credits and results allow. They may be on probation, retake courses or defer.
- Programmes last three to six years. A student graduates when they complete their programme's requirements.

For these schools, Katon360 Classroom is the learning platform, not the student records system. Course registrations, each student's level and graduations come from the university's records system at the start of each semester, and the Promotion & Graduation page explains this instead of showing the steps. Their Student IDs are their own student numbers; the BECE index fields don't apply.

**Prototype:** the registration import for universities and colleges isn't built yet.

## 22.5 Changing class during a session

Sometimes a student moves class part-way through a session, for example from 2A1 to 2A2, or to another programme. Promotion (section 22.4) is for moving up between years; this is for moves within one.

**Change class** on the student's page (permission **students.update**, while the session isn't closed) asks for:
- the new class (classes in the same year group are listed first, each with its size and capacity);
- the student's **first day in the new class**: today by default, not in the future and not before the session started. In a session that has ended but isn't closed yet, it is at most the session's last day. Before the session starts there is no date, because nothing has happened yet;
- a reason (optional), kept with the move.

What happens:
- The student has one class at a time. Their class place moves to the new class.
- They're registered for the new class's core subjects, and for its electives they already take (matched by catalogue code, as in promotion). Registrations in the old class end on the day of the move.
- **Work before the move stays with the old class.** The old class's gradebooks keep the student, marked "Moved to 2A2 on 12 Nov 2026". Their scores there can no longer be changed, and work due after the move shows as *n/a*.
- **Work due before the first day doesn't count in the new class.** The new class's gradebooks mark the student "In this class from 12 Nov 2026" and show earlier work as *n/a*, not zero. The student's grades, the student's page and the parent portal leave it out too.
- The student's grades page and their page's Subjects tab list subjects from both classes, each with the dates it covers.
- The student is told ("You've moved class"), and the move is recorded in the audit log.
- **Class history** shows the move: "2A1, then 2A2 from 12 Nov 2026".

**Assign to class** on the Students list does the same for every selected student who already has a class this session.

## 22.6 Transfers between schools

A student who leaves for another school before finishing is **transferred**. The student has one account, with the same sign-in, username, password and messages. Each school keeps its own student record, and neither school can change the other's.

### 22.6.1 Transferring out

**Transfer out** on the student's page (permission **students.transfer**, which School Administrators have) asks for:
- **Moving to:** a school on the platform, or the name of a school that isn't. A school chosen from the platform is the only one that can use the code; with a name typed in, any school on the platform can;
- the **transfer date**: not in the future. Work due from this day no longer counts at this school;
- a reason (optional, seen only by this school);
- whether to **share a transcript** (on by default): for each session at this school, the class, a percentage and grade per subject, and live class attendance. Nothing else is shared.

Then:
- The record becomes **Transferred**: read-only, and kept in the school's lists and gradebooks with its work. It can't be edited or reinstated. The Students list can be filtered by status.
- The student can't sign in until the new school admits them. Signing in says "You're transferring to … You can sign in again, with the same username and password, once they admit you." An account still in use elsewhere on the platform, such as Vacation Classes, stays open.
- The school gets a **transfer slip** to print. It shows the student's name, Student ID and last class, the new school, the transfer date and a one-time **transfer code** (like ABCD-2345). The code works for 60 days and is shown only once.

The student's page then shows a **Transferred out** card: where they're going, the date, whether a transcript was shared and the code's state. Until the new school uses the code:
- **New code** gives a new slip, and the old code stops working. Use it for a lost slip, an expired code or a locked one.
- **Cancel transfer** makes the student a current student again, able to sign in as before.

Once they are admitted, the card says where and when.

### 22.6.2 Admitting a transfer student

**Admit transfer student** on the Students list (permission **students.transfer**, while the session isn't closed) asks for the code on the slip and the student's **date of birth**. Five wrong dates of birth lock the code, and the sending school must issue a new one. A code issued for another school, cancelled, already used or expired is refused with the reason.

The school then sees the student's name, gender, date of birth, last class, transfer date, guardians and, if shared, the transcript. It chooses:
- a **class** in the session being viewed;
- the student's **first day**, within that session: today, or the session's first or last day when today is outside it. Work due before it doesn't count against them, as in section 22.5. To admit a student into the next term after this one has ended, view that session first (Academic → Academic Sessions).

Admitting:
- creates the school's own student record for the same person, with a new Student ID and school username. The admission year and JHS index number carry over. The index number moves to the new record when the school uses index numbers;
- registers them for the class's core subjects and the electives they took at their last school (matched by catalogue code);
- links the same parent accounts to the new record. Parents then follow the new school, and the old record leaves their list;
- moves the account to the new school and opens it again. The student is welcomed, and their parents are told;
- removes any class place the old school had already made for a session that hasn't started;
- is recorded in the audit log of both schools.

A student returning to a school they left before gets their old record back, not a second one.

The new record has a **Transferred in** card: the previous school, when they left it, their last class there and the shared transcript, which doesn't change.

---

# 23. Bulk Student Import

## 23.1 Super Administrator imports

The Super Administrator can import from Excel too, under **Import Data**: Students, Teachers, Classes, Subjects and Programmes. **Every import starts by choosing the country** (Ghana by default).

- **Students:** the Super Administrator picks the school (a searchable list of that country's schools, by name, WAEC or EMIS code) and the academic session. Then the same columns, checks and preview as the school's own import below.
- **Teachers:** the Super Administrator picks the school in that country. The columns are `title, first_name, middle_name, last_name, gender, email, phone, staff_id, specialization`; `middle_name` may be left empty.
  - Each teacher is invited by email.
  - A blank staff ID is generated in the school's pattern (e.g. `RSHS-STF-014`).
  - The phone column includes the country code without a plus sign and has no spaces (e.g. `233245550110`).
  - Emails already on the platform, staff IDs already used at the school, and repeats within the file are duplicates, which count as mistakes.
  - Subjects and classes are assigned afterwards (section 20).
- **Classes:** the Super Administrator picks the school and the academic session, then uploads the same file as the school's own class import (section 23.3). The page lists the programmes and subjects the school offers in that session, with **Add programmes** and **Add subjects** to choose more for it from its country's catalogue (section 17.1). Classes can be imported once the school offers a programme.
- **Programmes:** the columns are `code, name, description`. They go into **that country's catalogue only**, never directly into a school, and that country's schools then choose from it (section 17.1). A code or name already in that country's catalogue is a duplicate.
- **Subjects:** the columns are `code, name, category (core / elective), programme_codes, description`. They also go into that country's catalogue only. `programme_codes` lists the programmes from the same country's catalogue that an elective usually belongs to (e.g. `GSCI; STEM`); codes not in that catalogue are flagged.
- **One at a time:** the Programmes and Subjects pages also have **Add one programme** and **Add one subject**, the same form as the catalogue's (section 17.1).
- A `code` left empty is made from the name (section 17.1), and the preview shows it.

Every import has a **Download template** button and accepts common header variants (e.g. *Surname*, *Programme Code*).

**A file is taken whole or not at all.** Every row is checked before anything is written. If any row has a mistake, the upload is refused, nothing is imported, and every mistake is listed with its row, column and what was typed (it can be downloaded). The person corrects the file and uploads it again. Removing a row from the preview, or saying a possible duplicate is a different person, also settles that row. Notes that need no correction (such as restored leading zeros) don't refuse a file. The server applies the same rule, whatever the page sends. Question spreadsheets follow it too; question papers in Word or text still leave out the questions that couldn't be read.

**Small files are imported at once.** Students and teachers files of up to 50 rows are written while the page waits. Larger ones wait in line and are written in the background; the page says so and shows how far they are.

**Cells are tidied before they are checked and kept,** and the preview shows them as they will be saved:

- **In capitals:** names of students, teachers, guardians, administrators and schools, school addresses, Student IDs, School IDs, staff IDs, school codes, referral codes and who they are for, and programme and subject codes.
- **As typed:** school short names, programme and subject names, descriptions, specialisations and usernames. Emails are kept in lower case.
- **Phone numbers are digits only,** with the country code, no plus sign and no spaces: `+233 24 555 0110`, `024 555 0110` and `245550110` are all kept as `233245550110` at a school in Ghana. A number with the wrong count of digits for its country is a mistake.
- **Template columns:** phone numbers, index and student numbers, IDs and codes are Text columns in the Excel templates, so Excel keeps a first 0 and shows long numbers in full. The import pages for students and teachers say that phone numbers can be typed with or without the country code or the first 0.
- A name with no letters, or holding an email, a phone number or a formula, is a mistake.

**Only files downloaded from Katon360 Classroom can be uploaded.** This covers every Excel file that brings in records: schools, students, teachers, programmes, subjects, question spreadsheets, referral codes and vacation group registrations.

- Each template is an Excel file with a hidden sheet that says what it is for (e.g. `katon360_template_students`). Nobody filling it in sees the sheet, and Excel does not list it under **Unhide**, so it can't be deleted by mistake. It stays when the file is saved again.
- A CSV file has nowhere to hide this, so templates are Excel only, and a CSV is refused with a message to use the Excel template. The first templates (24 Dec 2026) had a last heading instead of the hidden sheet; those files, Excel or CSV, are still accepted.
- A file without the hidden sheet is refused, with a message to download the template and copy the rows into it. A template for something else is refused too, and the message names what it is for.
- The hidden sheet keeps out other lists and mix-ups. It is not a security control, so every row is still checked by the server.
- Word and text question papers, and files teachers share as course materials, are not affected.

## 23.2 School import

Supported formats:

```text
Excel (.xlsx)
```

Workflow:

```text
Choose File
      ↓
Check Every Column
      ↓
Preview Every Row
      ↓
Correct the Cells Listed, If Any
      ↓
Import
      ↓
Create Students
```

**Nothing is saved before Import is pressed.** The preview shows every row, with its row number in Excel and every column that has something in it.

**Each column takes one kind of data, and a file with the wrong kind is refused whole** until it is corrected (every import, section 23.1):

| Column | Takes |
|---|---|
| Names | Letters (with spaces, hyphens, apostrophes and full stops). No digits |
| JHS index number in Ghana | Numbers only: 10 digits, or 14 in special cases |
| Admission year | Numbers only: a four-digit year |
| Phones | Numbers only, a length its country uses |
| Date of birth | A date |
| Gender | M or F |
| Email | An email address |

**Every mistake names its cell.** A refused file lists the cell as Excel names it (such as H7), the row, the column, what was typed and what to correct. The same cells are red in the preview, and the list can be downloaded. A group's list for Vacation Classes (section 49.1.4.1) works the same way.

**The columns and checks follow the school's level and country** (section 22.1), and so does the template:

| | Required | Optional |
|---|---|---|
| SHS in Ghana | first and last name; for a row with no JHS index number and no School ID, also gender, date of birth and guardian phone | JHS index number (then the admission year is needed too), School ID, class, guardian name, email |
| Basic and JHS in Ghana; Basic, JHS and SHS elsewhere | first and last name, gender, date of birth, guardian phone, class (once the school has classes) | admission year, School ID, guardian name, email; the exam number at JHS and SHS |
| TVET in Ghana | first and last name | the rest, including the school's own `student_number` and the JHS index number |
| TVET elsewhere | first and last name, gender, date of birth, guardian phone, class (once the school has classes) | `student_number`, exam number, admission year, guardian name, email |
| College, University | `student_number`, first and last name | gender, date of birth, admission year, class, guardian name and phone, email |

Dates may be `2015-04-12` or `12/04/2015`, always **day first**. Where no index number is used, a row matching a registered student's name, date of birth and guardian phone, or another row in the file, is a **possible duplicate**: the file waits until the administrator chooses **Import anyway** or removes the row. Emails already in use are duplicates. Students imported without an email get their sign-in details on a slip (section 10.1).

The School Administrator can also import teachers, under **Teachers → Import Teachers** (permission **teachers.create**). The file uses the same columns, checks and template as the Super Administrator's teacher import (section 23.1): `title, first_name, middle_name, last_name, gender, email, phone, staff_id, specialization`. The phone is digits only, with the country code. Each teacher is invited by email. A blank staff ID is generated. Duplicate emails and staff IDs are mistakes. Subjects and classes are assigned afterwards (section 20). The Teachers list has an **Import** button for the same page.

Where there is no `student_number` column, Student IDs are generated on import (Section 22.1). JHS index numbers that lost their leading zeros in Excel (7–9 digits) are padded back to 10 digits with a warning; a full 12-digit index number is accepted when it ends with the row's admission year, and trimmed to the JHS index; a 14-digit one is kept whole and needs no year. The template's column is `jhs_index_number` in Ghana and `exam_number` elsewhere; the school's own ID goes in `school_id`. "N/A", "none" or a dash counts as empty. An exam number or School ID already used at the school, or twice in the file, is a duplicate. Common header names are recognised too (e.g. *BECE Index Number*, *JHS Index*, *Year of Admission*, *Surname*, *DOB*). The preview shows the derived 12-digit index number for every row that has one.

Example validation:

```text
12 records require attention

3 × JHS index number must be numbers only
4 invalid Classes
3 already registered on the platform (matched by index number)
2 duplicate index numbers within the file
```


## 23.3 Class import

A school's classes can come from an Excel file: **Classes → Import** for the School Administrator, **Import Data → Classes** for the Super Administrator (permission **classes.create**). The file goes into one academic session, which must be open.

| Column | Required | Takes |
|---|---|---|
| `class` | Yes | The class name, not used by another class of the session or row of the file. "SHS 1A" and "shs-1a" are the same |
| `year_group` | Yes | One of the school's own year groups (section 22.4) |
| `programme` | Yes | A programme the school offers in the session, by name or code |
| `capacity` | Yes | A whole number, up to the platform's limit (section 18) |
| `class_teacher` | No | The staff ID of a current teacher |

- The template has drop-down lists of the school's year groups, programmes and teachers' staff IDs, and a sheet of teachers' names beside their staff IDs. The students template has a list of the session's class names in the same way.
- The file is checked, shown and taken whole or not at all, like every import (section 23.1). At most 1,000 classes in one file.
- Subjects and their teachers are assigned to each class afterwards (section 20).
- Vacation Classes year groups are not imported (section 49.1.4).

---

# 24. LMS Structure

The LMS should use the following hierarchy:

```text
Subject
│
└── Course
    │
    ├── Module
    │   ├── Lesson
    │   ├── File
    │   ├── Video
    │   ├── Assignment
    │   └── Quiz
    │
    ├── Assessment
    │
    └── Live Class
```

---

# 25. Course Modules / Sections

Teachers can create sections such as:

```text
Module 1 — Introduction to ICT

Module 2 — Computer Hardware

Module 3 — Computer Software

Module 4 — Networking
```

Each module can contain multiple content items.


Courses are organised **Moodle-style**: a course is a list of **sections** (e.g. "Week 1 — Introduction", "Topic 2 — Hardware"), each holding lessons, files, videos, links, assignments, quizzes and live classes.

- Teachers add, rename, reorder (drag or move up/down) and delete sections and items.
- **What sections are called**: Section, Module, Topic, Week or Unit, one word for the whole course. The teacher **must choose it when adding the first one**; after that the Add dialog starts on the course's word, and it can be changed there or with **Call them** above the list.
- **Titles are in capitals and start with the next number** ("MODULE 3 — ALGEBRA"). The teacher writes the rest, or a title of their own.
- **Publishing** — each section and each item is **Published**, **Draft** (hidden from students) or **Scheduled** (published, but visible only from a chosen date and time). A draft or scheduled section hides everything inside it. Badges show the state to the teacher; students only see what is released.

## 25.2 Learning Outcomes and Learning Indicators

Teachers write **learning outcomes** and **learning indicators** for **each lesson** — text lessons, videos, documents, links and SCORM packages (assessments, live classes and recordings don't have them).

- **Learning outcomes**: what learners will be able to do after the lesson (e.g. "Learners can explain the four parts of a computer system").
- **Learning indicators**: how the teacher will see that learners have achieved them (e.g. "Name two input and two output devices").
- Written in the lesson's **Add / Edit content** form, one per line. The platform records when they were last saved and by whom.
- **Never shown to students** — not on the lesson, the course, exports to students, or anywhere in the student portal. Teachers and administrators see them on the lesson page ("Only teachers and administrators see this"), and the course outline marks each lesson **Outcomes and indicators**, **Outcomes only** or **No outcomes**. The course's Content tab reminds the teacher how many lessons still need them.

**Administrators track who has written them** — *Learning Outcomes* for the **School Administrator** (their school, the session being viewed) and the **Super Administrator** (every school's active session, with a school filter):

| Shows | |
|---|---|
| Summary | Lessons; share with outcomes and indicators; outcomes only; not added; teachers complete vs still to finish |
| Per teacher | Lessons, done, outcomes only, not added, % complete, status (**Complete**, **In progress**, **Not started**), last updated |
| Per lesson (select a teacher) | Opens in a side panel (full screen on phones): course, section, lesson, status, how many outcomes and indicators, when updated — school administrators can open the lesson |

Both lists search, filter by status and export to Excel/CSV. A lesson counts as complete when it has at least one outcome and one indicator.

## 25.3 Class library: shared learning materials by subject and year group

The Super Administrator publishes **learning materials once, for a subject in a year group**, for example **Core Mathematics · SHS 1**. **Every class in that year group that takes the subject, in every school**, then gets them inside its own course, so students feel they're part of the class, not on a separate site.

**How it's organised**

- **Subject** (from the catalogue, section 17.1) → **year group** (Basic 1–6, JHS 1–3, SHS 1–3) → **topics** → **materials**.
- Materials can be text lessons, videos, documents or links, the same types as course content (section 26). They open in the same viewer, and in the app rather than a new tab.

**What students see**

- In their subject's course, **after the teacher's own sections**, a **Class library** heading introduces the topics: "Learning materials from Katon360 Classroom for every SHS 1 class taking Core Mathematics."
- Each topic appears like a course section, labelled **From Katon360 Classroom**. The library also shows in the course index, under its own heading.
- Library items **count towards the student's course progress**, and are marked complete the same way as other items.
- A course shows the library for its subject and its class's year group only. A class whose year group can't be recognised gets no library.
- Library documents follow the school's document download setting (section 5.3), the same as the teacher's own documents. In a closed session the library can still be read but records no progress.

**What the Super Administrator does** (Content → **Learning Materials**)

- Choose a **subject and year group**. The page shows who it reaches: the number of schools, classes and students in active sessions.
- A **country** list comes first when the Super Administrator works in more than one country, because each country has its own catalogue. Country administrators don't keep the library (section 9.2); they add class materials to chosen classes instead (section 25.4).
- Documents upload with their progress shown and are checked like teachers' documents (section 26) before any class can open them.
- **Add, edit, reorder and delete topics and materials**, and **show or hide** either. A hidden topic or material disappears from every class at once.
- A list shows what's already in the library for each subject and year group, and selecting one opens it.
- Changes are recorded in the audit log.
- Managing the library needs the **library.manage** permission, which only the Super Administrator has by default (section 10).

**What teachers and school administrators see**

- In the course workspace's **Content** tab, a **Class library from Katon360 Classroom** note lists the topics and the number of materials, with **Preview as a student**.
- The library complements the teacher's own sections; it doesn't replace them. Teachers can't edit it.

## 25.4 Class Materials: videos, documents and links for chosen classes

School administrators, and country administrators for many schools at once, give **chosen classes** materials to watch, read or open: a video, a document (a PDF, Word or Excel file, an image or a text file) or a link. Unlike the class library (section 25.3), which reaches every class in a year group, class materials go to the classes picked.

**Adding a material**

- **Type:** a **video** is a link (YouTube, Vimeo or a video file's address), because video files are too large to upload; a **document** is uploaded, with its progress shown, and is checked like teachers' documents (section 26) before anyone can open it; a **link** is any web address.
- **Title** (required) and a short **description**.
- **Classes:** one or more, ticked from a list grouped by year group, with **Select all** for a year group. Only classes in the active session are listed.
- **Subject** (optional): a subject from the country's catalogue (section 17.1). A material with a subject also shows inside that subject's course for the classes chosen.
- A school administrator adds materials under **Class Materials** in their menu, for their own school's classes.
- A country administrator adds them under **Class Materials** in theirs: first the **schools** (one, several or every school in the country, with a search), then the **classes** in those schools, grouped by school, with **Select all** for a year group across every chosen school (for example, every SHS 1 class). The Super Administrator does the same, choosing the country first.

**Who sees them**

- **Students** see the materials of the class they're in, on a **Class Materials** page in their menu. It opens on their **subjects**, each with how many materials it has; only subjects with materials are listed, and materials of no subject, such as a timetable, are under **General** at the end. Opening a subject shows a **folder for each type** it has: Videos, PDF files, PowerPoint slides, Word documents, Excel sheets, Images, Text files, Other files and Links, each with how many are inside. Opening a folder shows its materials, newest first, and the phone's Back button goes back one step. The first screen has a search and a filter by type through every subject; inside a subject or a folder the search looks through that one only. When no material has a subject, they are listed at once. Each opens in the platform's viewer (section 27): videos play in the page, documents open in the document viewer and follow the school's document download setting (section 5.3), links open in the external resource viewer.
- **Teachers** see the materials of the classes they teach or are class teacher of, on a page of the same name: one list, newest first, with a search, a filter by type and each material's classes shown.
- When a material has a subject, students and teachers also find it in that subject's course, under a **Class materials** heading after the course's own sections. Class materials don't count towards course progress.
- **School administrators** see every material for their school's classes: their own and the country's.
- Each material shows who added it: **Your school** or **From the country office** (with the country's name).

**Changing and deleting**

- Whoever added a material changes it: a school administrator changes their school's materials, a country administrator their country's. A school can't change a country material's title, file or address.
- A **country administrator deletes only the materials the country added**. Deleting one takes it out of every school's classes. They can't delete or change a school's own materials, and don't see them.
- A **school administrator deletes their school's materials**, and can also **delete a country material from their school**: it leaves all their school's classes, while other schools keep it. The country administrator sees how many schools and classes still have it.
- Taking a class off a material works the same way: a school administrator can take any of their classes off a country material.
- Every change is recorded in the audit log, with who did it.
- Adding and deleting class materials needs the **class_materials.manage** permission (section 10). Teachers and students only view them.

---

# 26. Content Types

Teachers should be able to add:

- Text lesson
- Video
- **Document**: any uploaded file the platform can show (see below)
- Assignment
- Quiz
- Assessment
- External link
- Live class
- Recorded class
- **SCORM package** (SCORM 1.2 and SCORM 2004): added by the **Super Administrator** only, see 26.2
- **Interactive video**: a video lesson with questions at moments in the video, see 26.3

**Assignments, quizzes and assessments in a section.** *Add content* offers **Assignment**, **Quiz** and **Test, project or exam** beside the lessons. Each places one of the course's own assessments in the section (tests, projects and examinations share one kind of item, shown as Assessment once placed):
- the teacher picks one of that kind that isn't in the course yet (drafts are marked "(draft)"), or chooses **Create a new quiz** (assignment, test), which opens the builder with the course chosen; when it's saved it lands in that section and the teacher goes back to the content they came from;
- an assessment is in the course **once**; another school's, or another course's, can't be placed, and a SCORM package's grade item never is;
- students see the item only once the assessment is **published** (a draft stays the teacher's), whatever the item's own visibility says;
- opening the item shows **Open the quiz** (assignment, assessment), which goes to the assessment's own page: questions, due date, submissions and marks stay there;
- it isn't marked complete by hand: it is **complete once the student hands in the work**, and it counts in the course's progress like any other item;
- its title, description and visibility can be changed; deleting the item takes it out of the course but keeps the assessment and its marks;
- a SCORM export puts it in its section, not again in the closing "Assessments" group.

**Numbered titles.** In *Add content*, each type starts the title with its kind and the next number in the course: "Lesson 3 — ", "Video 2 — ", "Document 1 — ", "Link 1 — ", "Quiz 4 — ", "Assignment 2 — ", "Test 1 — " (a SCORM package is an "Activity"). The teacher writes the rest, or a title of their own. Choosing another type changes the start, and *Create a new quiz* (assignment, test) opens the builder with the title typed so far. Items from before this were numbered once, in course order and in open sessions only; one a teacher had numbered keeps its number, and the old titles are in the audit log ("Titles numbered").

**Formatting text.** Wherever a teacher writes text that students read (a text lesson, a section summary, the instructions of an assignment, quiz or assessment, an announcement, a forum post or reply), the box has a formatting toolbar as in a word processor, as in lmsNew: bold, italic, strikethrough, heading, subheading, bullet and numbered lists, quote, link, equation, undo and redo. Text pasted from Word or a web page keeps its bold, italics, headings, lists and links. Maths is typed as `$x^2$` (it turns into the equation as the closing `$` is typed) or built with the equation button, which opens the equation dialog of the live classroom board; double-clicking an equation changes it. The text is saved as Markdown, the format the platform already shows and exports (headings `##` and `###`, `-` and `1.` lists, `>` quotes, `**bold**`, `*italic*`, `~~struck~~`, `[links](https://…)`, LaTeX maths), so lessons written before keep showing as they did, and SCORM export and Katon AI Tutor read the same text. Links open only web addresses, email addresses and the platform's own pages. Underline, colours and fonts are not offered. Plain text boxes (marking feedback, outcomes, question text) are taller than before. Question text stays a plain box, because blanks are typed as underscores.

**Documents.** PDFs, slides, e-books, worksheets and handouts are all one type, **Document**. The teacher uploads the file and the platform works out what it is, labelling it in the course with its own icon:
- PDF;
- Word document (.docx);
- Spreadsheet (.xlsx, .csv);
- Slides (.pptx), shown slide by slide in the viewer like Word and Excel files, with no download and no other app. The old .ppt format isn't accepted: save it as .pptx or PDF;
- Image;
- Text file.

The file picker offers only formats the platform's viewer can show, and other files are refused with a message, so students never get a file that can't be opened. A document counts as complete once the student opens it.

On real data the file goes straight to storage, with its progress shown while it uploads. The platform then checks it: what the file really is (from its contents, not its name), its size against the platform's upload limit and, where scanning is switched on, viruses. Until the checks pass nobody can open it, and a refused file is deleted. Files open through short-lived links, so a copied link stops working after a few minutes.

**What is refused or cleaned** (every upload on real data: documents, class materials, submissions, chat and live class files, photos, logos and question pictures):
- a file that isn't what its name says, is empty, damaged or didn't arrive complete;
- Word, Excel and PowerPoint files with macros or another program inside, or that unpack to an unreasonable size;
- SVG pictures that contain a program or load something from elsewhere;
- pictures that are damaged or have more than 50 million pixels.

A photo is written again before it is kept, so the place and the phone it was taken with are never passed on. An animated GIF or WebP is kept as it was sent. The person is told in a plain sentence why a file was refused.

**Opening a document never runs code in it.** A Word file can carry a whole web page or a link that runs code. The viewer still shows the page, but nothing in it can run or act as the reader, and only web and email links work.

**How much can be sent.** One person can have 30 uploads under way and send 5 GB a day; the platform's own staff have no daily limit. A school can be given a total amount of space (no limit unless one is set): when it is full, new files are refused with a message, and nothing already kept is lost. Uploads that were never finished are cleared after a day. A file that was sent but never used is cleared when the same person uploads again, a day or more later. A class recording is never cleared either way.

**Video or External link?**
- A **Video** plays in the platform's video player (an MP4 link, YouTube or Vimeo), can carry interactive questions (section 26.3), has an estimated duration, and counts as complete when watched.
- An **External link** shows any web page inside the classroom (with "Open in new tab" when the site blocks that) and counts as complete once opened.

Future support:

- Interactive HTML
- H5P
- AI-generated learning content

## 26.2 SCORM Conformance

The platform **always follows SCORM**: it is a SCORM-conformant LMS for **SCORM 1.2** and **SCORM 2004 (2nd–4th Edition)**, and everything it teaches can leave it as a SCORM package. This is a standing requirement for every course, content and tracking feature.

### Import (Content Aggregation Model)

- **Only the Super Administrator adds SCORM packages** (permission `scorm.upload`, section 10). Teachers and School Administrators never see SCORM when they add or import content: it isn't offered in *Add content*.
- In **Super Admin → Content → Courses**, each course has **Add SCORM**. On real data the page first asks which school, then lists that school's courses in its active session. The Super Administrator:
  - picks the section (a course with no sections gets one called "Interactive lessons");
  - uploads the package: a `.zip` exported from Articulate Storyline/Rise, iSpring, Adobe Captivate, H5P, Moodle or any SCORM authoring tool;
  - sets the title, visibility and whether it counts in the gradebook.
  
  The Super Administrator can also add packages from a course's page after entering a school.
- **Teachers still work with packages already in their courses.** A package appears in the course like any other item, and teachers can:
  - publish, unpublish, move or delete it;
  - write its learning outcomes;
  - see its Learner results and grades.
- The platform reads the package's **`imsmanifest.xml`** (at the root, or inside a single top folder): the SCORM version, the default organization, and every launchable lesson (**SCO**, or asset) with its launch file, `xml:base` paths and parameters.
- Per-SCO settings are honoured: **mastery score** (1.2 `adlcp:masteryscore`), **completion threshold** and **scaled passing score** (2004), and **launch data** (`adlcp:datafromlms`).
- The upload is rejected with a clear message if the file isn't a zip, has no manifest, has no launchable lessons, or a launch file is missing. It is also rejected when it unpacks to an unreasonable size. Programs for a computer or a server found in a package (such as .exe or .php) are left out; lessons never need them.
- **A package can't be replaced**, by anyone. To use a newer version, add it as a new item, then delete the old one. Its title, visibility, section and gradebook switch can still be changed.
- On real data the package is unpacked in the background after the upload; until that finishes, a learner who opens it sees that the lesson is being prepared, and the player opens it on its own when it's ready. Package files are served from the platform's own address through a link that expires, so packages run in the player without a separate content server.

### Play (Run-Time Environment)

- Packages open **in the platform's own player** (spec section 27.1): the package runs in a frame beside a list of its lessons with each one's status. Nothing opens in a new tab.
- The player exposes the standard run-time API the package discovers by walking up its parent windows: **`API`** (SCORM 1.2: `LMSInitialize`, `LMSGetValue`, `LMSSetValue`, `LMSCommit`, `LMSFinish`, `LMSGetLastError`, `LMSGetErrorString`, `LMSGetDiagnostic`) and **`API_1484_11`** (SCORM 2004: `Initialize`, `GetValue`, `SetValue`, `Commit`, `Terminate` and the error calls).
- The full **CMI data model** is supported, with read-only/write-only rules, data types, ranges and the standard **error codes** of each version: learner id and name, credit, mode, entry, location/bookmark, lesson/completion and success status, score (raw/min/max, and scaled in 2004), progress measure, session and total time, exit, **suspend data**, launch data, learner preferences, comments, **objectives** and **interactions**.
- The learner id is the student's **platform username** (Section 10.1); the learner name is sent as "Last, First".
- **Status rules applied by the LMS:** the mastery score sets passed/failed (1.2); the completion threshold and passing score set completion and success (2004); a 1.2 lesson that finishes without a status is completed.
- **Resume:** when a learner leaves with `exit = suspend` (or closes the page), their location and suspend data are restored with `entry = resume` next time. Otherwise the next launch starts a new attempt.
- **Time** reported by the package is added to the learner's total time.
- Teachers and administrators open packages in **browse mode**: they can go through the content, but nothing is recorded.
- **SCORM 2004 navigation:** when a SCO ends with a navigation request (`adl.nav.request` = continue, previous, or `{target=ID}choice` / `jump`), the player moves to that lesson; `adl.nav.request_valid.*` answers whether continue, previous or a given target is possible.

### Track and report

- Every commit saves the learner's run-time data for that SCO. A SCORM item counts as **complete in the course** only when the package reports every lesson completed or passed — there is no manual "Mark as complete" for SCORM items.
- **Gradebook:** a SCORM item can **count in the gradebook** (a switch the Super Administrator sets when adding it, on by default). It then has a linked grade item out of 100; each student's **best** package score is recorded there automatically and appears in the gradebook, grade reports and the student's Grades. Teachers can still change a grade; a better score from the package later replaces it. The score is the average of the package's lessons that report one. On the student's Assessments list the item opens the package, and scores already earned are carried over when grading is switched on later. The grade item follows its lesson: it takes the lesson's new name, is hidden from students while the lesson is (a closed grade item stays closed), and goes, with its grades, when the switch is turned off or the lesson or its section is deleted.
- Under each SCORM item teachers see **Learner results**: every student in the class (name, with username under it) with status (Not started, In progress, Completed, Passed, Failed), score, time spent and last activity, with search and export.

### Export

- Any course can be downloaded as a **SCORM 1.2** or **SCORM 2004 4th Edition** package, so its content can move to any SCORM-conformant LMS.
- **Only the Super Administrator can export** (permission `scorm.export`, section 10). The **Export SCORM** button appears on each course in Super Admin → Content → Courses, and on a course's page for users who hold the permission. School Administrators and Teachers don't see it. Every export is recorded in the audit log.
- Each section becomes a group in the manifest and each item a SCO that reports completion and time through the standard API: text lessons as pages, videos embedded, documents included in the package, links embedded. Imported SCORM packages are carried over unchanged.
- **Quizzes and assessments become self-marking SCORM quizzes**, whether they sit in a section or only on the course's Assessments tab (those form an "Assessments" group). Auto-marked question types (multiple choice, multiple select, true/false, fill-in, numeric, matching, ordering, drag words) are marked exactly as on the platform; each quiz reports its score (raw 0–100, and scaled in 2004), pass/fail against a 50% pass mark (also written as the 1.2 mastery score), and one **interaction** per question (type, weighting, the learner's response, the correct response and the result) in each version's response format. Written answers (short/long answer, essay, file) are recorded as responses but aren't scored inside the package. Live classes are listed with a note that they happen on the platform.
- **Interactive videos** (section 26.3) export as the video followed by a self-marking quiz of its questions (polls are left out), because a SCORM player can't stop the video at each moment.
- Exports are checked by importing them back into the platform (round trip): the manifest is read, every lesson launches, and quiz scores flow into the gradebook.
- On real data the server builds the package in the background: the dialog shows how many items are done and the download starts by itself when it's ready. The download link works for half an hour and the package is kept for a day; after that, export the course again.

### Standing rules

- New content types and course features must keep working inside SCORM packages and be representable when a course is exported.
- Progress, completion and scores from SCORM content feed the same course progress and reports as native content.
- In production, packages are unpacked to object storage and served from a separate content domain; the prototype keeps them in the browser and serves them through a service worker.

---

## 26.3 Interactive Video

Teachers can put questions, polls and checkpoints at moments in a video lesson. The video stays an ordinary video: its questions are kept separately, as timestamped questions belonging to the lesson, and the video file is never changed. One video can therefore carry different questions in different courses, and a lesson can get new questions without touching the answers already given.

Interactive questions work with **uploaded video files**, **YouTube videos** and **Vimeo videos**. With Vimeo, playback speed and hiding Vimeo's own controls depend on the video owner's Vimeo plan. Either way, clicks on the picture go to the platform's controls, and a seek made in Vimeo's player still stops at an unanswered required question.

### Question types

- **Multiple choice:** one correct option.
- **True / False.**
- **Multiple select:** several correct options. Partly right answers earn part of the points, exactly as in quizzes (section 37), but only a fully right answer counts as correct.
- **Poll:** no right answer. Students' answers are kept so the teacher sees how the class feels. Polls earn no points.
- **Short answer:** a few words, reviewed by the teacher. The teacher can note what they're looking for (only staff see it). Answers are kept so they can be marked with AI help later.

### Settings for each question

- The **moment in the video** (from 0:00 to the end).
- **Type**, **heading** ("Quick check" when empty), **question** and **extra instructions**.
- **Options** and which are correct.
- **Explanation**, shown with the feedback.
- **Points.**
- **Required** or optional. A required question must be answered before the student can go past that point; an optional one has **Skip**.
- **Allow another try**, with **attempts allowed** (2–5 or unlimited).
- **Show feedback:**
  - on: right or wrong, the explanation, and the correct answer once no tries are left;
  - off: "Answer recorded".
- **Pause the video:** on by default. Off shows the question beside the playing video.
- **Carry on playing after answering:** the video resumes by itself, with no Continue button.
- **Where it appears:** the middle, the bottom or the right-hand side of the video.
- **Concept or outcome checked**, used to flag students who keep missing it (below).

### Rules for the whole video

- **No skipping past required questions:** on by default. Students can always go back; going forward stops at the first required question they haven't answered, which then appears.
- **Complete when they have watched** 50%, 75%, 90% (default) or 100% of the video, **and** answered every required question. Only the parts actually played count, so skipping to the end isn't watching.

### Teacher: the Interactive Video Editor

Open it from a video lesson's menu in the course (**Add video questions** / **Edit video questions**), or from **Edit questions** on the lesson's page. The teacher:

1. plays the video and pauses where a question belongs;
2. chooses **Add at 0:00** (the current moment) and a type, or types a time and chooses **Add at time**;
3. fills in the question on the right; problems (no question, fewer than two options, no correct answer, a time after the end, negative points) show as they type, and saving refuses until they are fixed;
4. adjusts:
   - **drag a marker** along the timeline, or select it and use the arrow keys (Shift for 5 seconds);
   - the list's **arrows** reorder questions;
   - questions can be **duplicated** or **deleted** (with a confirmation);
5. uses **Preview** to try the student experience with the unsaved changes; nothing answered there is recorded;
6. uses **Save draft** to keep working later, or **Cancel changes** to go back to the last save;
7. uses **Publish**.

**Versions.** Editing a published video starts a **draft** (version 2, 3…). Students keep the published questions until the draft is published. Publishing:
- archives the previous version with all its answers, still viewable in Results;
- lets students keep their place in the video.

**Discard this draft** throws the changes away. **Stop showing questions on this video** returns students to the plain video.

**Suggested questions (AI-ready).** For a video with a transcript, **Suggest questions** drafts questions from what is said, each with the moment and the line it came from. The teacher:
- chooses **Add to draft** (then checks and edits it, and it's marked "Suggested");
- or chooses **Dismiss**.

Suggestions never reach students on their own: they only appear once the teacher has accepted them and published the draft. Today's suggestions come from simple rules on the transcript; an AI model will produce them later through the same review steps.

Only the course's teacher, or school staff who may edit content, can change a video's questions. A closed academic session's videos can't be changed (section 6.5).

### Student: watching

- The video plays in the platform's own player, with:
  - play / pause and a seek bar that shows each question as a marker;
  - volume, speed (0.5× to 2×), captions and full screen;
  - keyboard shortcuts: Space or K play / pause, the arrow keys go back or forward 5 seconds, M mute, F full screen, C captions.
- **Resume:** a student who leaves comes back where they stopped ("Resuming from 2:35", with **Start over**). Refreshing the page loses nothing.
- **At a question** the video pauses and the question appears. Two questions close together appear one after the other, and a question at 0:00 appears as the video starts.
- **After answering:**
  - right: "Correct!" with the explanation, then **Continue video**;
  - wrong with tries left: "Not quite. Review the explanation and try again", how many tries are left, **Try again**, and **Continue without retrying**;
  - wrong with no tries left: the correct answer and **Continue video**.
- Results are shown with words and icons as well as colour, are read out by screen readers, and move the keyboard focus to the question and then to the feedback.
- **On phones** the question appears under the video's controls instead of over the picture, so the controls stay usable.
- Under the video the student sees how many questions they've answered, their score and how much they've watched. When complete, the lesson is marked complete in the course and the student sees **Worth reviewing** for any concept they keep getting wrong.
- **If the connection drops while answering,** the answer is kept and **Try sending again** sends it once. A double click or a resend never uses up an extra attempt.
- **Scores are worked out by the platform** from the teacher's correct answers. What the browser sends is never trusted for right/wrong or points.

### Teacher: Results

Under the video on the lesson's page:
- **Students, Started, Completed, Average watched, Average score.**
- **How the class did on each question:** percent correct, with **Difficult** on questions fewer than 60% got right.
- **Opening a question** shows:
  - correct and incorrect percentages, and the share right first time;
  - the first answers per option;
  - the **most selected wrong answer** (the likeliest misconception);
  - the **students struggling**: wrong more than once, or still wrong after their last try.
- **Short answers:** the teacher reviews each one with points and feedback, and the student is notified.
- **Students:** each student's watched %, questions answered, correct answers, score, status and last activity.
- Earlier versions can be picked to see their answers.

### Learning records

Every answer, skip, review, start and completion is also recorded as a learning event: who, what, the concept it checks, right or wrong, the score and how long the answer took. These feed later mastery tracking and spaced-review recommendations. For now the platform only uses them to flag a concept answered wrongly twice in a row, with no right answer since.

---

# 27. External Resource Viewer

Teachers can add:

```text
Resource Name
URL
Description
```

The platform should attempt to display supported external resources inside the application.

If embedding is blocked:

```text
This resource cannot be displayed inside the classroom.

[Open in New Tab]
```

**Video links.** A YouTube or Vimeo link plays in the provider's player inside the classroom, whichever form the teacher pastes:
- YouTube: `youtube.com/watch?v=…`, `youtu.be/…`, Shorts, `/embed/…`, and links with a start time (`?t=42`);
- Vimeo: `vimeo.com/…` or `player.vimeo.com/video/…`.

The platform keeps the link exactly as typed and builds the player address when showing it. YouTube and Vimeo players are sent the page's origin, which they need in order to play (without it YouTube shows "error 153"); other sites are sent nothing. "Open in New Tab" opens the original link.


### 27.1 In-platform document viewer

Every file opens **inside the platform by default** — lesson files, assignment submissions (when a teacher grades them, or a student views their own), and any other attachment. Clicking a file never jumps straight to a new browser tab or a download. From the viewer's toolbar the user can **choose** to open it in a new browser tab, or download it to open in another app (Word, Acrobat, Excel…).

- **PDF** — page by page, zoom, page navigation (rendered with pdf.js)
- **Word (.docx)** — laid out as a document. A page a little wider than the viewer is made smaller to fit. On a phone the text is laid out again to the width of the screen, so nothing is cut off, and a button shows whole pages instead
- **Excel / CSV** — as a table, with sheet tabs
- **Images** and **plain text**
- **PowerPoint (.pptx)** — opens **one slide at a time**, as in a slide show: the slide fits the viewer (and the screen, in full screen), with Previous and Next buttons and the slide's number, swiping on a phone, and the arrow keys (or Page Up and Page Down) on a computer. A button shows **all slides** one under another, and back; both keep the slide the person was on. The slides' words show first and each picture fills in as it arrives, those of the slide on screen first and then the next one's, so a large file doesn't have to finish downloading before it opens. A video or sound in a slide is downloaded only when someone presses its button, which says how large it is. Files that other programs make and that list parts they don't have open too, and a chart without a title shows none

PDF, Word, PowerPoint and image files can be **zoomed** in the viewer: two fingers on a phone, the zoom buttons, or Ctrl and the mouse wheel. Only the document grows, not the page around it, and what was under the fingers stays there. On a zoomed slide one finger moves around the slide; the next slide opens at its normal size.

These are also the only formats a teacher can upload as a **Document** (section 26); other files are refused, so every document opens here.

"New tab" and "Download" appear only when the school allows document downloads (Section 5.3); teachers and administrators always have them. Files that aren't lessons (e.g. a submitted assignment) open in a large in-app viewer window over the current page, so the teacher can read the work and go straight back to grading.

---

# 28. Teacher Dashboard

```text
Good Afternoon, Teacher

My Classes
────────────────────

SHS 1A — ICT
42 Students

SHS 2B — ICT
38 Students

SHS 3A — ICT
45 Students
```

Upcoming classes:

```text
10:00 AM
ICT — SHS 1A

[Join Class]
```

---

# 29. Course Workspace

```text
ICT — SHS 1A

45 Students

[Overview]
[Content]
[Assessments]
[Grades]
[Live Classes]
[Analytics]
```

Teachers open a course from **My Subjects** and build its lessons in the **Content** tab. There is no separate Content page in the teacher's menu; its old address (`/teacher/content`) opens My Subjects.

---

# 30. Student Learning Dashboard

```text
Welcome Back, Student

Learning Progress

██████████████░░ 78%

Continue Learning

Introduction to Networking

[Continue]
```

Upcoming:

```text
Live Class
ICT — SHS 1A
Today — 2:00 PM

[Join Class]
```

**In each subject** the dashboard shows two figures side by side: how much of its lessons the student has done, and their **average mark** with its grade. The average is the same one as on the Grades page (section 39), and appears once some work is marked. Lessons done, marks and flashcard mastery (section 30.4) are three separate measures and are never added into one.

### 30.0 My Subjects

**My Subjects** is the one page for a student's class, subjects and progress; there is no separate My Classes or Learning page in their menu, and those old addresses (`/student/classes`, `/student/learning`) open it.

- At the top: their **class**, its programme, the class teacher and how many students it has, with their **overall progress** across all subjects.
- Then a card for each subject they are registered for: the picture, the teacher, how much is completed, a link to the **next lesson**, and **Ask Katon AI Tutor** where the school has it. A class that is live shows on its card with a button to join. A subject still waiting for a teacher says so.

### 30.1 Learning area

Opening a subject takes the student to a **focused learning area** (`/learn/…`) **without the app sidebar**: the course's sections and their content, a progress bar, and previous/next navigation between items, with a way back to the dashboard. Only released content appears (Section 25).

### 30.2 Live indicators

When a live class is running, a pulsing **LIVE** badge shows on the subject's card and course, and on **Live Classes** in the sidebar, so students can join in one tap.

- **At the top of the student's dashboard**, a red panel names each running class (subject, topic, teacher) with a **Join class** button. It is there as soon as the student signs in, before the rest of the dashboard has loaded, and goes when the class ends.
- **On phones**, where the side menu is out of sight, the menu button carries the same red mark.
- **On any other page**, a student gets one short message per class with a **Join** button.
- **A student in both a school and Vacation Classes** sees a class running in either one, whichever is open (section 49.1.1).
- Teachers see the mark for their own classes, school staff for every class in the school, and the Super Administrator for every school. Parents see none.
- On the server, open pages ask for the running classes every half minute (`GET live-classes?status=live`), so a class shows within about 30 seconds of starting.

Upcoming lists show only classes that are live or still to come — a class whose time passed without starting is not shown as upcoming (it's reported as *not held*, section 40.1).

### 30.3 Katon AI Tutor

Students get a tutor for **each subject they are registered for** in the session: **Katon AI Tutor** in the student menu (`/student/tutor`), and **Ask Katon AI Tutor** on each subject card. There is one chat per subject. **Ask Katon AI Tutor** also asks the first question for them, so nobody faces an empty chat: to explain the lesson they have reached and check that they understood it or, with no lesson left to do, for a practice question. A student new to the tutor answers its first questions (section 30.3.1) before it is asked. It is asked once for each press, not when the page is loaded again, and not when it is already the last thing they asked. The student picks a subject from the list (a menu on phones), and the tutor answers about that subject only.

**Who has it.** The Super Administrator turns it on per school, on the school's page under Schools (**Katon AI Tutor** switch, next to Parent access). The school can't change it. When it's off, students don't see it, and their chats are kept.

**What the tutor knows.** Only what the student can see in that subject:
- the published lessons that are open to them, in course order, with each lesson's text. This includes **SCORM packages**: the tutor reads the words on the package's pages, including slides the package draws with JavaScript (strings in its scripts written as HTML). Other script data is never read, so an answer key kept in a package's code can't reach the tutor;
- the subject's work that counts for them (the class window in section 22.5 applies), with its questions and options.

It never sees teachers' learning outcomes and indicators (section 25.2), other students, or other subjects.

**Hints, not answers, on open work.** For work that is still open, including work the student has handed in that isn't marked yet, the tutor explains the topic, gives a way into the question suited to its type (rule out options, write down what you're given, plan the paragraphs…), asks a guiding question and links the lesson to read again. It does not give the answer. This rule is applied when the tutor's knowledge is put together: the answers to open work are never given to it, so no wording of a question can get them out.

**Full answers once work is closed or marked.** When the work is closed, or has been marked for this student, the tutor goes through it: the correct answer, the student's own answer and whether it was right, a line from the lesson that explains it, and the teacher's feedback. For written answers the teacher marks by reading, it points to the feedback instead. A SCORM activity's questions are inside the package, so the tutor teaches from its pages and lists what it covers.

**What students can do.**
- **Explain a topic:** the tutor answers from the matching lesson, quotes it, links it, and ends with a question to check understanding.
- **Help with my work:** name the work and the question number, or paste the question.
- **Quiz me:** practice questions from closed or marked work (the tutor checks the answer, including A/B/C/D), or from the lessons' headings when there are none (the tutor shows what the lesson says, to compare).
- A question from another subject isn't answered: the tutor names the subject it belongs to ("That is a Biology question") and goes back to the current one with a next step. The simple answers used without AI say "I can only help with your ICT lessons", with links to lessons to ask about.
- **Start over** deletes the subject's messages; what the student told the tutor (section 30.3.1) is kept.

Replies point to lessons and work as links. Chats are private to the student; teachers and administrators don't read them. A chat belongs to its session: in a closed session it can be read but not continued (section 6.5).

**Engine.** The tutor is built so the engine can change without changing the page. In the prototype a **stand-in** answers on the device from the student's lessons, by matching words, and no AI model is connected. In production the page sends only the subject, the message and the chat so far to the Laravel API. The API checks the student is registered for the subject, builds the tutor's knowledge itself from the database with the same rules (it never trusts what the browser sends), and asks the model. The model replies in the student's language; the stand-in replies in English.

**Which model answers.** Students see only "Katon AI Tutor". The platform administrator sees the model in Platform Settings → Katon AI: connected or not, the main model, the backups, what wrote the latest reply, and how many of the last 50 replies an AI model wrote. When the model fails, simple answers from the lessons are used instead, and the card says so. The API key and the chats are never shown.

**General subject knowledge.** A switch on the Katon AI card, on at first, for every school. On: when no lesson covers a question about the subject, the tutor explains it from general knowledge of the subject, and is told to say that it isn't from the student's lessons. Off: it says the lessons don't cover it and points to the closest one. Either way it stays within the subject and gives hints only on open work. The simple answers used without AI always come from the lessons.

#### 30.3.1 Getting to know the student first

Before the tutor starts in a subject, it asks the student a few quick questions, on a **Before we start** card in place of the chat:

- **How do you like things explained?** Step by step, with everyday examples, or short and to the point.
- **What do you want help with most?** Understanding my lessons, my assignments and homework, getting ready for exams, or going further than my class.
- **How do you feel about this subject?** I find it hard, it's okay, or I'm confident.
- **Anything in this subject you find hard?** Optional, in their own words (up to 300 characters).

The first two are asked once and used for every subject; the last two are asked once per subject. The student must answer the first three to start. **About me** in the chat's header shows the answers again to change; the change is used from the next message.

The card also lists what the tutor will use from the platform, so the student sees everything it knows about them:
- their year group;
- lessons finished in the subject, and the next one;
- their marked work in the subject: the average mark and how many pieces it comes from;
- the questions they got wrong in work that is closed or marked;
- work due in the next two weeks (or up to a week overdue) that isn't marked yet, and whether they've handed it in.

It says what the tutor doesn't see: their full name (only the first name is used), contact details, and marks in other subjects. The hints-only rule still applies: none of this carries the answers to open work.

**How the tutor uses it.**
- The chat opens with the tutor's message, not the student's: where they stand (lessons finished, average mark, questions missed, what's due soon, what they said they find hard) and a first step that fits what they want: their next lesson, hints on their work, or practice.
- **Step by step** numbers the points of an explanation; **short** gives fewer points and no second lesson; **everyday examples** asks the student for an example from daily life and checks it.
- Practice (**Quiz me**) starts with the questions they got wrong.
- When they find the subject hard, hints start with "one small step at a time".

### 30.4 Flashcards

**Flashcards** help students remember definitions, formulas and vocabulary: a question on one side, the answer on the other, with an optional hint. Any of them can hold formulas: the **Equation** button opens the same equation editor as assessment questions, LaTeX can be typed between dollar signs, and the card shows the formula as students will see it. Either side can have a picture (a labelled diagram, a map, a circuit), and a side with a picture needs no words. Teachers and students have a **Flashcards** page in their menu. It runs on the platform's server, so the in-browser demo doesn't have it.

**Decks.** A deck is a set of up to 300 cards in one course.
- **Class decks** are made by the course's teacher, for the whole course or one of its sections. A new deck is a draft; **Show to students** makes it visible to everyone registered for the subject. The teacher sees how many students have studied each deck, not what each one answered.
- **Students' own decks** are for the subjects they're registered for, up to 50 in each. Only the student sees them: not their teacher, nor the school.
- Cards are written on one page and saved together. Changing a card's words or its place keeps students' progress on it; deleting a card deletes that progress.
- **Pictures** are shrunk in the browser, like question pictures. One save takes at most 20 new ones, and a deck holds up to 150. Students enlarge a picture by tapping it. A picture is deleted with its card.
- **Suggest cards with AI** drafts 5, 10 or 15 cards from the text lessons and SCORM packages ticked. Nothing is saved: the person reads the suggestions, unticks the ones they don't want, corrects the rest in the editor and saves them. So a person has always checked a card before students see it. It is offered where the school has Katon AI Tutor (section 30.3) and a model is connected, at most 10 times an hour for each person. Only the lessons' text goes to the model, never a name. Students can use it for their own decks, from the lessons open to them.
- Making, changing, publishing and deleting class decks need the same permissions as other course content (`content.create`, `content.update`, `content.publish`, `content.delete`).

**Studying.** **Study now** takes the cards due from every deck; **Study this deck** takes one deck's.
- The student reads the question, asks for the hint if they want it, shows the answer, and says how well they knew it: **Again**, **Hard**, **Good** or **Easy**. Each button says when the card will come back. On a keyboard, Space shows the answer and 1 to 4 choose.
- A new card known once comes back the next day (**Easy**: after four days). Each time it's known the gap grows, to at most a year, or less where the deck says so. **Again** starts the card over, and it comes back in the same go.
- A deck gives at most 20 new cards a day unless its settings say otherwise, and a subject 20 in all, or as many as its highest deck. There are at most 50 cards in one go. Cards due for review come before new ones. A day starts at midnight in the school's time zone.
- The page shows how many cards there are to review today, how many are new and how many were answered. A card is **known well** once its gap is three weeks or longer.
- **Mastery.** The student's dashboard has a **Flashcard mastery** card: the share of all their cards that are known well, how many they're still learning and haven't studied yet, the same for each subject, and **Study now** when cards are due. It adds up the class decks and their own, and appears once there is a card to study. The bar shows cards being learned in a second colour, because no card can be known well in its first weeks. Each deck on the Flashcards page has the same bar. It says how well the cards are remembered; it isn't a grade.
- **Days studied in a row.** The Flashcards page and the mastery card show how many days in a row the student has answered at least one card, in any subject. Today counts once a card is answered; until then yesterday's count stands, with a reminder to study today. A day without studying starts it again, also when there was nothing to study.
- **Cards that keep being forgotten.** After a card has been forgotten 8 times (the deck's setting), the student sees **You keep forgetting this card** while studying it, and finds it listed on the deck's page. The mark goes once the card is known well. Only the student sees it.
- **Setting a card aside.** While studying, **Set aside** leaves a card out **until tomorrow** or **until I bring it back**. The deck's page lists the cards set aside, with **Bring back**. A card keeps its progress meanwhile, and other students still get it.
- **Study settings** are part of a deck's details, so the teacher chooses them for a class deck and the student for their own: new cards a day (5, 10, 20, 30 or 50; usually 20), the longest wait between reviews (1, 2, 3 or 6 months, or 1 year; usually 1 year) and how many times a card is forgotten before it's marked (4, 6, 8 or 12; usually 8).

**What flashcards don't do.** They aren't marked, don't count in grades or course progress, and send no notifications. In a closed academic session (section 6.5) decks can be read, but not changed or studied.

---

# 31. Live Classroom

The virtual classroom should provide a modern video-learning experience.

```text
┌───────────────────────────────────────────────┐
│ ICT — SHS 1A                    45 Students  │
├───────────────────────────────────┬───────────┤
│                                   │           │
│                                   │ Live Chat │
│                                   │           │
│          VIDEO AREA               │ Messages  │
│                                   │           │
│                                   │           │
├───────────────────────────────────┴───────────┤
│ 🎤  📹  🖥  ✋  👍  💬  👥  ⚙                 │
│                                               │
│                 End Class                     │
└───────────────────────────────────────────────┘
```

---

# 32. Live Classroom Features

## Video

- Teacher video
- Student video
- View modes (the **View** button in the classroom header; each person chooses their own view):
  - **Speaker** — the teacher, pinned member or shared content large, with a strip of everyone else
  - **Gallery** — all members as equal tiles; if something is being shared, a banner offers to show it
  - **Focus** — the main view only, no strip
- View filters: **Hide members without video**, **Hide self view**
- **Pin** any member to the main view (pin button on their tile; unpin from the tile or the View menu). Pinning only changes your own view.
- **The teacher stays in the main view when others talk.** Only a pin or shared content replaces them. Whoever is talking shows moving sound bars and a green edge on their own video, wherever it is.
- Picture-in-picture
- Fullscreen

On phones and tablets the Chat, People and Polls panels open over the video with a **Back to class** button, and the classroom toolbar (with End Class / Leave) stays visible underneath, so the class is always one tap away. Escape also closes the panel.

### Camera background

The teacher can change what's behind them on camera — from the class toolbar (**Background**) or from the lobby before starting:

- **None**, **Light blur** or **Heavy blur**;
- a picture that comes with the platform (**Katon Classroom**, with the platform's logo on the wall, **Classroom**, **Chalkboard**, **Library**, **School blue**, **Plain grey**);
- **their own picture** (uploaded, shrunk and remembered).

- A live preview shows the camera with the effect exactly as students will see it; the change applies straight away, without leaving the class.
- The choice is remembered for the teacher's next class.
- The effect runs on the teacher's device (a small person-detection model); the camera with the new background is what's sent to the class and recorded.
- **Only the teacher stays in front.** Things hanging or standing behind them, such as a shirt on a hanger, are left out of the picture unless they overlap the teacher closely. A raised hand that comes apart from the arm in the picture stays.
- **The real room is never sent by accident.** The background is on the camera before the class sees it, and changing from one background to another never shows the room in between. If the device can't run the effect, or it stops working, the camera goes off and the teacher is told; they can choose **None** to use the camera without a background.
- The picture keeps moving for the class when the teacher looks at another tab.
- A slower device runs the effect at fewer frames a second instead of stalling.
- The picker says that a background can miss things, and shouldn't be relied on to hide something private.
- **On a phone held upright** the Katon Classroom picture has its own upright version, with the logo across the top above the teacher's head. If the phone is turned during class, the picture follows; the class sees a heavy blur, never the room, for the moment it takes.
- **The main view shows the whole of a person's video**, with black at the sides or above and below when the shapes differ, so a logo or anything held up is not cut off. Small tiles still fill their box.
- In production the processed camera track is published to the live video provider (LiveKit supports this as a track processor).

### Video quality and slow connections

On the working version, **Video quality** (the sliders button in the classroom toolbar) lets each person choose separately what they send and what they receive. The choice is kept on that device.

| You send | Picture | At most |
|---|---|---|
| **Automatic** | HD for the teacher, Standard for students; lower on a slow connection or a weak device | |
| **Data saver** | 320 × 180, 15 frames a second | 150 kbps |
| **Standard** | 960 × 540, 20 frames a second | 600 kbps |
| **HD** | 1280 × 720, 25 frames a second | 1.2 Mbps |
| **Full HD** (teacher only) | 1920 × 1080, 30 frames a second | 2.5 Mbps |

Smaller copies are sent beside the full picture, only while someone needs them, so a small tile never costs a full picture's data.

| You receive | What comes in |
|---|---|
| **Automatic** | What fits the size each video is shown at. The main view can have the full picture; small tiles ask for less as more cameras come on |
| **Data saver** | The teacher and shared screens, small; other tiles show initials |
| **Standard** | A medium main video and small tiles |
| **HD** | The best picture each person sends |
| **Audio only** | No video at all. The whiteboard, chat and polls still work |

- **Pinning a student sharpens them.** Their full picture is asked for when they fill the main view, and dropped again when they go back to a small tile. The gallery shows a small class in bigger tiles.
- **When a connection stays poor** (about 15 seconds) and receiving is on Automatic, video pauses and sound carries on, with a message and **Show video now**. A shared screen keeps coming in, and a student's own camera pauses too; the teacher's does not. Video comes back by itself after the connection has been good for half a minute, and waits longer each time it fails again soon after.
- **Weak connection** shows as a small signal icon on that person's tile, and on your own Video quality button.
- **Large classes**: a student who didn't choose otherwise in the lobby comes in with the camera off when 25 or more people are in the room, and is told so. The microphone is off for students as before.
- **A shared screen** keeps its sharpness so text stays readable, and gives up frames instead.
- **Before class**, the lobby's **Check my camera and connection** says whether the connection is good enough for video and what to do if it isn't. It doesn't count as joining.
- **Connection details** (in Video quality) shows what is really sent and received, and what is holding it back. **Copy details for support** copies the numbers, without anyone's name.

### Picture-in-Picture (PiP)

Picture-in-picture must be available:

- **During a live class** — the teacher's (or active speaker's) video can pop out into a floating PiP window so students and teachers can take notes, open course materials or switch browser tabs without losing the class.
- **When watching any video on the platform** — recorded live classes, lesson videos and other video content.

```text
Live Class / Video Player
        ↓
[Picture-in-Picture] button
        ↓
Video floats above other windows and tabs
        ↓
[Back to tab] returns to the classroom / player
```

Where the browser does not support native picture-in-picture, the button should be hidden or the platform should fall back to an in-page floating mini-player.

## Audio

- Mute/unmute
- Speaker controls
- Individual participant mute controls for host
- **Someone near me is in this class** (working version): two devices in one room make a loud, high noise, because one's microphone hears the other's speaker. This toolbar button turns off the class sound (voices and a video being played) and the microphone on that device together, and a bar explains it, with **Turn sound back on**. Until then the microphone can't be turned on there. Afterwards the sound is back and the microphone stays off until the person turns it on. It is used on one device; the other hears and speaks for both.

## Communication

- Live chat
- Private chat — future
- Reactions — shown as one small tray in the corner of the stage, grouped by emoji with a count (e.g. 👍 5 ❤️ 2), fading after a few seconds. Reactions never float across or cover the lesson.
- Raise hand
- Announcements

## Teaching

- Screen sharing (with the shared screen's sound — see 32.1)
- Play a video for everyone — YouTube, Vimeo or a video link, in step on every screen (32.3)
- File sharing
- Polls
- Quiz
- Whiteboard
- Presentation sharing

## The main stage is the teacher's and is shared with everyone

Whatever the teacher puts on the main stage appears on every student's screen at the same moment:

- **Whiteboard** — every pen stroke appears for students **as it is drawn** (strokes, not images, so it's light on mobile data). Only the new part of a stroke is sent while the pen moves, and a student whose screen missed the board when the teacher came in asks for it again. The board is 16:9 on every screen so drawings line up exactly. Students see "Whiteboard · view only".
  - **Flip chart pages** — the board works like a flip chart or slides. A strip of page thumbnails under the board (teacher) shows every page: tap one to go to it, **New page** adds a blank page after the current one, and the current page's ⋮ menu offers **Duplicate**, **Move left / right** and **Delete** (with a confirmation if the page has content). Pages keep everything written on them, so the teacher can always go back.
  - **Pin a page / write privately** — by default students see whichever page the teacher is on. **Pin for students** keeps that page on students' screens while the teacher moves to other pages and writes on them **privately** — nothing on those pages is sent to students. When ready, **Show this page to students** puts a page on their screens, and **Unpin — students follow my page** returns to following. Thumbnails mark the page students see (green eye) and private pages (crossed eye), and the board shows "Private — students see page 1 (pinned)" while the teacher is on a private page. Deleting the pinned page returns students to following the teacher. All pages with content are saved to the course at the end of class.
  - **Write on PDFs and pictures** — the whiteboard's **PDF** button (teacher) puts a document on the board to annotate:
    - **Upload** a PDF or picture (PNG, JPG — e.g. a worksheet, past questions, a photo of a textbook page), or **pick a PDF already in the course**.
    - For a PDF, choose the **pages** (up to 40 at a time). **Portrait pages** can go on the board as **top and bottom halves** (bigger, easier to write on; a little overlap so no line is cut) or as the **whole page**. Landscape pages (slides) fill the board.
    - Each page becomes a flip chart page with the document underneath; by default the new pages are **private** (students stay on the page they see) until one is shown.
    - Everything works on top: pen, **highlighter** (see-through, bright colours), shapes, text, equations and graphs. The **eraser removes only writing — never the document**. Undo and "Clear page" also leave the document in place.
    - Students see the document and every mark live when the page is shown to them; students who are allowed to draw can annotate too.
    - Annotated PDF pages are kept in saved flip charts, added to the course at the end of class, and included in the PDF download — with the annotations on the document.
    - The board label shows which document and page is open (e.g. "hardware-worksheet.pdf · page 1 (top)").
  - **Save the flip chart for reuse** — the whiteboard's **Flip chart** menu (teacher):
    - **Save flip chart…** keeps every page with content (private pages included) as **editable pages** under a name, in **Live Classes → Flip charts**. After saving (or opening a saved one), **Save changes…** updates it, or **Save as new** keeps both.
    - **Open a saved flip chart…** lists the teacher's saved flip charts (first-page preview, pages, subject, when saved). Its pages are **added after the current page** — by default **kept private** (students stay on the page they see now until a page is shown) — or **replace the board**. They stay fully editable: keep writing, add pages, then save again.
    - **Add pages to the course now** adds the pages as images to the course's latest section, without waiting for the end of class.
    - **Download as PDF** — one landscape page per whiteboard page, formulas and graphs included. Every page has a footer below the board, never over the writing: the logo and the platform's name (from Platform Settings), the school's country and the subject, and the page number. A saved flip chart with no subject shows the country alone.
    - When ending the class, *Save the whiteboard as a flip chart for reuse* (or *Save changes to the flip chart "…"*) is ticked by default whenever the board has content.
  - **Flip charts library** — **Live Classes → Flip charts** (teacher) shows saved flip charts as cards with a first-page preview: view all pages, rename, duplicate, download as PDF, add to any course they teach, or delete (pages already added to courses stay). Flip charts belong to the teacher and can be reused across classes, subjects and sessions.
  - **Presenting on the board vs drawing** — the toolbar's **Whiteboard** button (an easel; it reads **Board & PDFs** when PDFs are on the board and **Hide board** while it's showing) only shows or hides the board. Drawing is controlled by the board's own tools:
    - **Pointer** — look and click without drawing. Imported PDFs open with the pointer, so tapping a page never draws by accident.
    - **Laser pointer** (teacher) — students see a glowing red dot where the teacher points; it fades when the teacher stops moving it.
    - **Pen** — tapping the pen again puts it down (back to the pointer); the board and the presentation stay on screen.
    - **Hide board** goes back to what was showing before the board opened — the lesson presentation or the screen share — instead of the teacher's video, and keeps every page (a message says so). Opening the board no longer stops a screen share.
  - Tools: pointer, laser pointer, pen, **highlighter**, **shapes** (line, arrow, rectangle, circle/ellipse, triangle — drag to draw), **text** (tap the board, type, Enter), **pictures**, **select and move**, **graph plotter**, eraser, colours, size, undo (your own last item), clear page and download page. On phones the tools sit in a strip above the board so they never cover it.
  - **Text** — the **T** tool: tap where it should go, type, press Enter. Tapping text already on the board with the T tool opens it for changing in place; emptying it removes it.
  - **Pictures** — the picture tool adds a photo, diagram or screenshot (JPG, PNG, GIF, WebP) to the page. A picture can also be **pasted** (Ctrl + V, e.g. a screenshot) or **dragged in** from the computer, where it lands at the drop point. It arrives centred at a sensible size and selected, ready to move and resize. Pictures sit on the page **under the writing**, like a document: pen and highlighter go on top of them, and the eraser never removes them. They are kept in saved flip charts, page downloads, the PDF and the pages saved to the course.
  - **Select and move** — the arrow tool picks up any item on the page — text, a formula, a picture, a graph, a shape or a pen drawing — and drags it to a new place. A selected item has a dashed frame and its actions:
    - **Resize** a picture or graph by dragging its corner handle (pictures keep their proportions);
    - **Edit** text in place;
    - **Delete** (or the Delete key); Escape lets go of it;
    - picking a **colour** or **size** while an item is selected changes that item.
    - Items can't be dragged right off the page. Every move, resize, edit and delete reaches students live. The teacher can move anything on the board; a student who has been allowed to draw (or who is in a breakout room) can move and delete their own items.
  - **Equations and formulas (LaTeX)** — the **∑** tool: tap where it should go, then type LaTeX or start from symbol buttons (fraction, root, powers, subscripts, ±, ×, ÷, ≤, ≥, ≈, ∞, Greek letters, ∑, ∫, limits, vectors, degrees, growing brackets, matrices) and ready-made formulas — maths (quadratic formula, Pythagoras, series, integrals, simultaneous equations), physics (Newton's second law, equations of motion, E = mc², Ohm's law, gravitation, waves) and chemistry (`\ce{2H2 + O2 -> 2H2O}`, equilibria, ions). A live preview shows exactly what goes on the board; mistakes (e.g. a missing brace) are explained and must be fixed first. Text typed with the text tool can include maths between `$…$` (e.g. "Speed: $v = \frac{d}{t}$ in m/s"). Formulas are rendered by MathJax as vector shapes, so they're sharp at any size, identical on every screen, and kept in saved board images; MathJax loads only when a board uses maths.
  - **Graph plotter** — *Plot a graph* takes up to four functions of x (e.g. `2x + 1`, `x^2 - 4`, `sin(x)`, `1/x`; powers, brackets, implicit multiplication such as `3(x+1)`, sin cos tan sqrt abs ln log exp, pi, e) and/or lists of coordinates (`(1, 2) (3, 5)` or one pair per line), with options to join points and show their coordinates. Axes, grid, tick labels and a key are drawn automatically; the range fits the data (or is set by hand). A live preview shows the result; the graph goes on the left half, right half or whole board. Graphs are stored as their definition, so they stay sharp at any size and on every screen. Expressions are parsed safely (no code execution) and gaps/asymptotes aren't joined.
  - **Who can draw** (whiteboard tools): *Only me*, *Everyone*, or **ask one student to answer** — only that student can draw until the teacher picks someone else or *Only me*. The student is told "Your turn — answer on the board"; everyone else sees "*Name* is answering". Several specific students can be allowed from their ⋮ menu in Participants (*Let draw on whiteboard*); a pen icon marks them in the list. Students who may draw get the same tools (except clear, pages and download).
  - **Saved to the course** — when the class ends, each whiteboard page is added to the course (latest module) as an image, "Whiteboard — *class title* (page n)".
- **Presentation** — the lesson the teacher presents appears for everyone.
- **Screen share** — the teacher's screen (with sound, section 32.1) appears for everyone.
- **Video** — a YouTube, Vimeo or video-file link the teacher plays for the class (section 32.3), playing on every screen in step with the teacher's.
- Stopping any of them takes everyone back to the teacher's video. Students watching in Gallery view are switched to the shared content and told what the teacher opened.
- **Late joiners and reconnects** get the current stage — including the whole board so far — as soon as they join.
- When the teacher ends the class, every student's screen goes to the class-ended page.

Production: stage changes and strokes travel on the video provider's data channel; screen share is a video track. The prototype relays them between browser tabs (sign in as the teacher in one tab and a student in another), relays screen share as still frames, and — when no teacher tab is open — a simulated teacher presents, then draws a diagram on the whiteboard stroke by stroke and briefly lets students draw.

## Pause and continue

**Pause for a break** — the teacher taps **Pause** in the toolbar and picks 5, 10, 15, 20 or 30 minutes.

- Everyone sees "Class paused — back in 9:32" with a countdown; chat and the toolbar stay usable, and everyone's mic and camera are turned off.
- The REC badge shows **PAUSED**: the break is cut from the recording, and **attendance minutes stop counting** — nobody is credited or marked late for the break. Class length in reports leaves breaks out.
- The teacher can add 5 minutes or **Resume class** at any time; when the time is up students see "Break's over — the teacher will resume shortly".
- Students opening the lobby during a break see "Paused for a break — back about 10:45. You can join now."

**End and continue later** — **End Class** offers *End class* or *End and continue later*:

- Continue later makes this sitting **Part 1** and schedules **Part 2** (date, time and length chosen by the teacher) with the same title, member permissions and removed members.
- Students are notified when it continues; the class reports link Part 1 ↔ Part 2.

## Breakout rooms

The teacher taps **Breakouts** in the toolbar:

1. **Set up** — number of rooms (with "about N students each"), room names, and how students are placed: **Automatically** (shuffled, with Reshuffle), **Manually** (pick a room per student) or **Let them choose**. Time in rooms: 5–30 minutes or no limit; *Bring everyone back when time is up* (30-second countdown, one-minute warning); *Students can go back to the main room on their own*.
2. **Open rooms** — students are moved into their room. Each room has **its own whiteboard that everyone in the room can draw on**, and shows only its members. Students who choose see a list of rooms to join; students who arrive late go to the smallest room.
3. **While rooms are open** the teacher sees every room: members (who's talking), whiteboard activity, **Needs help** flags (students tap **Ask for help**), a **Broadcast** box that messages every room, **+5 min**, and a list to send unplaced students to a room. **Join** takes the teacher into a room (students see "Teacher is here"); **All rooms** goes back to the overview.
4. **Close rooms** — everyone gets a 30-second countdown and returns to the main room. Each room's whiteboard is saved to the course ("Group 3 whiteboard — *class title*").

Time in a breakout room counts as time in class. The recording covers the main room; the class report lists each breakout round (groups and duration).

## Classroom Management

- Participant list
- Attendance
- **Mute a member** — tap the green mic on their row (or Mute in their ⋮ menu)
- **Turn off a member's video** — tap the green camera on their row (or Turn off video in their ⋮ menu)
- **Mute all** — asks first: *Mute me too* (off by default, so the teacher keeps talking) and *Let members unmute themselves*
- **Stop all video** — turns off every member's camera once; they can turn it back on if video is allowed
- **Members can turn on their video** (on/off) — off stops every member's video and keeps it off; members see the video button locked ("Video off by teacher")
- **Members can unmute themselves** (on/off) — off keeps members muted; they see "Muted by teacher" and are prompted to raise their hand. The host can still mute anyone at any time.
- **Remove from class** (with confirmation) — the member leaves immediately and **can't rejoin, even from the lobby**, until the host taps **Let back in** in the Removed list (or the toast's undo). Their attendance up to removal is kept. Removals and member permissions are saved on the live class, so they survive the teacher reloading or rejoining.
- Lock classroom
- Waiting room (members let back in go through it when it's on)

## 32.2 Presenting

**Present** (in the class toolbar) opens a picker. The teacher chooses what to show:

| Source | Formats |
|---|---|
| A lesson from this course | The course's text lessons (drawn onto 16:9 pages; long lessons flow onto several pages) |
| A document from this course | The course's PDFs and pictures. On the server these files open from a short-lived address, and the board draws them so the teacher can write on them. |
| A file from the computer | **PDF, JPG, PNG, GIF, WebP** |
| A video | **Play a video** opens the video pop-up (section 32.3) |

- PowerPoint, Word and Excel files are presented by **saving them as PDF first** (File → Save as → PDF) — or, to show them in their own app, by **sharing the screen** (a button for this is in the picker). Phones and tablets can't share their screen (Section 32.1), so on those devices teachers present a lesson or document instead.
- For a PDF the teacher chooses the pages (up to 40 at a time) and whether tall pages are shown whole or as top and bottom halves.
- What is presented opens **on the board, shown to the class straight away** (students follow the teacher's page), so everything the board does works while presenting:
  - **Turn pages** with the page strip under the board;
  - **Annotate**: pen, highlighter, shapes, text and equations on top of the page — the eraser never removes the document;
  - **Laser pointer** (teacher): a red dot that follows the mouse (or finger) and appears on every student's screen on the same spot, on the page it is pointing at; it disappears when put away or after a moment without movement;
  - **Zoom** (everyone, each on their own screen): zoom in/out buttons from 100% to 300%, Ctrl + mouse wheel or a trackpad pinch, and drag the zoomed page with the Move tool (students just drag). Zooming never changes what others see.
- Clicking **Present** again stops presenting and returns the stage to the teacher's video. The presented pages stay on the board (and can be saved as a flip chart, section 32).

### Full screen and pop-ups

The class's **Fullscreen** button makes the whole page full screen, so every menu and dialog — Pause, Present, PDF, Flip chart, "Who can draw", breakout room settings — opens and works in full screen too.

## 32.1 Screen Sharing with Sound

**Phones and tablets.** Mobile browsers (Android Chrome, iPhone/iPad Safari) don't let *websites* capture the screen — only installed apps can, using the phone's own screen-recording permission. So on a phone or tablet (including iPads, which present themselves as Macs) the **Share screen** button opens an explanation — *"Screen sharing isn't available on phones and tablets"* — with one-tap alternatives, **Present the lesson** and **Open the whiteboard**, and a note to join from a laptop or desktop to share the screen. This is decided by the device, because some mobile browsers expose screen sharing and then refuse it. On computers, a failed attempt says what happened: cancelled or blocked (with the macOS screen-recording permission hint), or not supported by that browser. Screen sharing from a phone becomes possible when Katon360 Classroom ships as an installed app (Android and iOS) using the video provider's mobile SDK (Section 67).

When the teacher shares their screen and plays a video (YouTube, a media player, a slide with embedded video, any application), **students must both see the video and hear its sound**.

- The screen share captures the **picture and the sound** of what is shared. The sound is sent to students as its own audio track, alongside the teacher's microphone, so students hear both the video and the teacher talking over it.
- Screen-share sound is sent without voice processing (no echo cancellation, noise suppression or automatic gain), so music and video sound are not distorted.
- When sound is being shared, the share is optimised for smooth motion (video playback); a share without sound is optimised for sharp text (slides, documents, code).
- The teacher sees a **"Sharing sound"** badge with a live level meter on the shared screen, so they can confirm the video's sound is reaching the class.
- If the browser shares no sound, the teacher sees a **"No sound shared"** badge and a message explaining how to share it again with sound.
- The teacher's own preview of the share is muted, so they don't hear the video twice. Teachers should use headphones while playing video sound, so their microphone doesn't pick the sound up from their speakers.
- The recording of the class includes the screen-share sound.

What the browser can share with sound:

```text
What is shared            Chrome / Edge (desktop)                 Firefox, Safari
─────────────────────     ───────────────────────────────────     ───────────────
A browser tab             Yes — tick "Share tab audio"            No sound
Entire screen             Yes on Windows and ChromeOS — tick      No sound
                          "Share system audio"
A single app window       No sound (browser limitation)           No sound
```

So to play a video from a desktop application with sound, the teacher shares their **entire screen** (Windows/ChromeOS) or opens the video in a **browser tab** and shares that tab. Phones and tablets cannot share their screen from the browser.

**For a YouTube or Vimeo video, or a video file online, there is a better way: Play video (section 32.3).** It needs no screen share, works from phones and tablets, and students get the video at full quality with its own sound.

## 32.3 Playing a Video for Everyone

The teacher can play a video for the class without opening it in another tab and sharing that tab.

**Starting a video**

- **Play video** in the class toolbar (teacher) opens a pop-up, *Play a video for the class*. It is also offered in the **Present** picker and in the phone and tablet explanation for screen sharing.
- The teacher pastes a link: **YouTube** (watch, youtu.be, Shorts, embed and live links), **Vimeo**, or a direct link to an **MP4 or WebM** file. The pop-up recognises it at once and shows what it found — a YouTube preview picture, the kind of video and the start time — or explains what's wrong with the link. A link with a start time (e.g. `?t=90` or `&t=1m30s`) starts there.
- The course's own video lessons are listed underneath and start with one tap.
- **Play for everyone** puts the video on the main stage and it **starts playing straight away** on the teacher's screen and every student's screen. It replaces a screen share or presentation that was showing.

**Students watch it in their own player, in step with the teacher**

- Each screen plays the video from YouTube, Vimeo or the file's address itself, so students get it at full picture quality with its **own sound**, and the teacher's internet connection doesn't have to carry it.
- Only the teacher's actions are sent to the class: **play, pause and moving to a point**. Students' players follow at once. Every moment each player checks it is still in step, and one that has drifted more than two seconds (for example after buffering) is moved back into step. The teacher's real position is sent every few seconds, so a pause to buffer on the teacher's side doesn't leave students ahead.
- **Students who join late** start at the point the class has reached.

**Captions**

- The **captions** button is in the bar under the video. The teacher's turns captions on or off **for everyone**; a student's own button changes only their screen, and their choice stays until the video is closed.
- Captions come from the video itself: YouTube's written or automatic captions, and Vimeo's. They show in the reader's language when the video has it, otherwise in English, otherwise in the first language there is.
- A video without captions says "This video has no captions." when the button is pressed, where the player can tell. A direct MP4 or WebM link has none.

- Students can't pause, skip or seek — clicks on the picture don't reach the player. They see *Playing* or *Paused by the teacher*, a progress bar and the time, and they can change **their own volume or mute** (only on their screen).
- If a browser refuses to start a video with sound before the person has tapped the page, the student sees **Tap to watch with the class**, and one tap joins in at the right point.

**The teacher's controls** — under the video: play/pause for everyone (clicking the picture does the same), back and forward 10 seconds, a seek bar that moves everyone to that point, the time and length, the teacher's own volume, and **Stop video**, which takes everyone back to the teacher's video. The toolbar button reads **Stop video** while a video is playing.

**With the rest of the class**

- Opening the **whiteboard** pauses the video where it is; **Hide board** goes back to it, ready to carry on.
- **Pausing the class** for a break pauses the video too.
- Sharing the screen or presenting a document stops the video.
- A video whose owner doesn't allow it to be played on other sites shows that message, with **Close the video** for the teacher.

Production: play, pause and seek travel on the live video provider's data channel, like whiteboard strokes. The video itself isn't relayed or re-recorded: each device plays it from its source. The prototype relays the teacher's actions between browser tabs of the same browser.

---

# 33. Live Class Workflow

```text
Schedule Class
      ↓
Students Receive Notification
      ↓
Pre-Class Lobby
      ↓
Teacher Starts Class
      ↓
Students Join
      ↓
Live Video
      ↓
Chat / Poll / Screen Share / Reactions
      ↓
Teacher Ends Class
      ↓
Recording Processing
      ↓
Recording Saved
      ↓
Recording Added to Course
```

## 33.1 Scheduling a live class

The **Schedule live class** window (a wide dialog) collects:

| Field | Notes |
|---|---|
| Course | Only when the teacher has more than one course |
| Topic | Required |
| Description | Optional — what the class covers and anything students should prepare. Shown in the pre-class lobby and in live class lists. |
| Date | Required |
| Start time | Required |
| End time | Required; must be after the start time. Moving the start time keeps the same class length. |
| Length shortcuts | 30 min, 45 min, 1 h, 1 h 30 min, 2 h — set the end time from the start time |
| Waiting room | Admit students manually |

A class must be at least 10 minutes and at most 6 hours, and cannot start in the past.

**Start now.** The course's own teacher, with the "Start live classes" permission, can choose **Start now** instead of **Schedule for later**. The date and times go away, the length stays, and the class starts at once for that full length. Students get only the "has started" message, and the teacher goes to the lobby to check their camera and enter.

The course's **Schedule live class** button is in the page actions only; the Live Classes tab doesn't repeat it.

### Changing a scheduled class

Until the teacher starts it, a class can be changed. In the teacher's live class lists (the course's Live Classes tab and the Live Classes page), each of their classes that hasn't started — Scheduled, Due now or Not held — has **Reschedule**. It opens the same window as **Change live class**, filled in with the class's topic, description, date, times and waiting room (the course can't be changed). **Save changes** keeps the same rules as scheduling. If the date, time or length moves, every student in the class is notified of the new time ("Live class rescheduled"); changes to the topic, description or waiting room alone are saved without a notification. Both are written to the audit log. Once the class has started, ended or been cancelled, it can't be changed. Rescheduling needs the "Schedule live classes" permission and an open academic session.

### Status in live class lists

The status follows the clock, not only the stored state, so a class that is due can always be started from the list:

| Status | When | Action |
|---|---|---|
| Scheduled | More than 15 minutes before the start | Teacher: **Reschedule** |
| Starts in N min / Due now | From 15 minutes before the start until the planned end, while not started | Teacher: **Reschedule** and **Start class** (opens the lobby to start). Students and staff: **Open lobby** (wait for the teacher) |
| Live | The teacher has started it | Teacher: **Return to class**. Others: **Join** |
| Not held | The planned end passed without the class being started | Teacher: **Reschedule**. **Report** |
| Ended | The teacher ended it, or its time was up | **Recording** and **Report** |

The planned length (end − start) is shown as the times are chosen, and the lobby shows the class as "4:00 PM–5:30 PM · 90 min".

### When the class ends

- A live class **ends by itself at its planned end**: the scheduled end time, pushed back by any breaks the teacher took and any time they added. The class header counts down to it.
- **Everyone is warned.** In the last 5 minutes a bar under the header says "This class ends by itself in 4:32"; it turns red in the last minute. The teacher also hears two soft notes at 5 minutes and at 1 minute, in case they are sharing another window. No warning shows during a break.
- **The teacher can add time** on that bar: **5, 10, 15 or 30 minutes**, as often as needed, up to 6 hours in all. It is also under **Class controls → Add time to this class** at any point (working version). Students are told: "The teacher added 10 minutes. The class now ends at 5:45 PM". Only the teacher who hosts the class can add time.
- **Added time is kept apart from the planned length** (`live_sessions.extended_minutes`). A student who leaves at the end first planned isn't marked as leaving early, and no text goes to their guardian about it. The teacher's hours count the time really taught.
- Time added in the very last moment counts: the server checks again before it ends a class.
- At the end the recording and attendance are saved exactly as if the teacher had pressed **End class**. To carry on another time the teacher uses **End class → continue later** (Part 2).
- It ends on time even if the teacher isn't there: in production a server job ends classes whose time is up; the prototype does it from any open page.

### If the teacher's connection drops

- **Students stay in the class.** Nobody is removed, and the class keeps running and recording.
- Students see "Mr. Dzontoh lost connection. Stay in class — they'll be back as host. The class ends at 5:35 PM."
- **Nobody else is ever made host.** The subject teacher is always the host: when they rejoin (from the same or another device) they come straight back as host, with their whiteboard as it was.
- If the teacher doesn't return, the class still ends at its planned end.

### One session per person

- A person can be in a class from **one device or browser at a time**.
- If they open the class somewhere else while already in it, the lobby warns: "You're already in this class on Chrome on Windows (since 4:36 PM). If you join here, that session will close."
- Joining anyway **closes the older session**, which shows "This session closed because you joined the class on …". A student's time in the older session is kept in their attendance; a teacher's whiteboard carries over to the new session.
- In production the live video provider enforces this across devices (a second connection with the same identity replaces the first).

### On the platform's server

Live classes run on the platform's server, with their video on LiveKit (LiveKit Cloud by default). The server is the record of each class; the video room follows it.

- **Who is who.** The course's teacher is the class's **host**. Students registered for the course's subject and class are **members**. School staff with "View live classes" (and platform staff) are **observers**: they join unseen and can't publish. Parents, other teachers and students outside the class can't open it.
- **Tokens.** Joining asks the server, which hands out a LiveKit access token only to someone who may be in the room now: never to a removed person, and to a student only once let in when the waiting room is on. A member's token allows the microphone and camera only as the host's controls allow (**Students can unmute**, **Students can turn on video**); changing a control updates everyone already in the room.
- **Waiting room.** While a student waits, their lobby asks the server every few seconds; the host sees who is waiting (anyone who stopped asking for 45 seconds has left) and admits or turns away each one, or admits everyone. A student turned away sees "The teacher didn't let you in to this class."
- **Removal.** A removed person leaves the room and can't come back until the host lets them back in; the class's next part keeps them out too.
- **Breaks.** The host takes a break of 5, 10 or 15 minutes (1 to 60 on the server); the class's end moves back by the break, and breaks don't count towards anyone's attendance.
- **Attendance** comes from the video room: LiveKit tells the server when each student joins and leaves. Each stretch is kept; when the class ends, every registered student gets a record: **present**, **late** (first joined more than 10 minutes after the class started, breaks not counted) or **absent**, with their minutes. The host and school staff see the register during the class and after it.
- **Ending on time.** A server job ends classes at their planned end every minute, whether or not anyone is in them.
- **Notifications.** Students are told when a class is scheduled, rescheduled, cancelled, continued later (Part n) and when it starts (also by email where they allow it). Live classes also show on the school calendar (section 42) for those who see them.
- Until the platform's video service is set up, classes can still be scheduled, started, managed and ended, and the pages say there is no video or audio yet.
- **The video room** (LiveKit, through its browser client): the lobby shows the camera and lets each person choose to come in with the microphone and camera on or off (the teacher comes in with both on, students with the camera on and the microphone off, unless they change it; in a large class the camera is off too). In the room: **Speaker** and **Gallery** views, pinning, everyone's tiles with their microphone and hand shown, moving sound bars and a green edge on whoever is talking (the main view stays on the teacher unless the viewer pins someone, with **Unpin** on the main view); **Mute**/**Unmute**, **Start video**/**Stop video**, the teacher's **Share screen** (with the screen's sound where the browser allows); **Raise hand**, reactions, chat and the teacher's announcements (bubbles as in Messages: your own on the right, others on the left with initials and name; chat lives only as long as the class); picture-in-picture and fullscreen; **Hide panel** folds the side panel away to give the video its space, and the teacher opens the class controls again from the button at the edge or **Class** in the toolbar, both of which count the students in the waiting room; **People** with the teacher's **Mute**, **Lower hand** and **Remove from class** on each person. When the teacher turns off "Students can unmute", the button reads "Muted by teacher". If the browser blocks sound, a button turns it on. Joining from a second device closes the first session ("You joined this class somewhere else"). If the video can't connect or the connection is lost, the class carries on and the teacher keeps the waiting room, controls and ending.
- **Recordings** (section 34): as soon as someone is in the room, the server asks LiveKit to record it (speaker layout, MP4) straight into the platform's file storage; when the class ends and LiveKit has finished, the recording appears in the library and the class is told. No browser saves it, so closing one, or losing the internet, loses nothing. A class normally has one recording (each part of a continued lesson has its own). If everyone leaves or loses their connection, LiveKit stops; when people come back a new recording starts by itself, titled "{class} (recording 2)". If the recording can't be started, the class goes on, the teacher sees "This class isn't being recorded right now" above it and gets a notification, and the server keeps trying. A recording LiveKit finished without its message reaching the server is picked up by a check every five minutes; one that never arrives is given up on 6 hours after the class, and the teacher is told. Breaks are not cut out of the recording. A recording plays from a short-lived signed address, good for its length plus an hour (at least 30 minutes, at most 8 hours); asking for one counts a view (once an hour per person). The download address is given only to those section 34.2 allows; everyone else gets the watch-only player with the moving watermark. Recordings older than the platform's retention period (Platform Settings) are deleted, with their files, by a daily job. Recording needs the platform's files on S3-compatible storage; until then the library says recording isn't set up.
- **Accountability reports** (section 40.1): teachers' delivery and students' attendance for this week, this month, the term or semester in use, or the academic year, in the school's own time zone; and each class's own report. School staff with "View live classes" see every teacher and student; a teacher sees their own delivery and the students in their own classes; a student sees only their own attendance (on their Live Classes page). A class's report is for its teacher and school staff.
- **The main stage on the video service**: the whiteboard with its flip-chart pages (private and pinned pages, the laser pointer, PDFs and pictures to write on, who can draw), presenting a lesson, a course document or a file from the computer on the board, playing a video for everyone, polls and breakout rooms all run in the real classroom. They travel on the video room's data channel; only the teacher sets the stage, and a student's writing is accepted only where they may draw (the class board when allowed, or their own group's board). Each picture on the board (a PDF page, a photo) is sent once and the board refers to it, so turning pages doesn't resend it; someone who joins late gets the board as it is, pictures included. Poll votes go to the teacher's screen, which shows the class the results. Polls live only as long as the class.
- **Breakout rooms on the video service**: while rooms are open, each person lets only their own group (and the teacher, and staff observing) receive their camera and sound, and the video service enforces it, so a group hears only itself. The teacher hears the group they're visiting, and nobody while looking over all the rooms. Each closed round (when, how many groups) is kept on the server and listed in the class report. The recording covers the main room; groups in their rooms aren't recorded.
- **The whiteboard saved to the course.** Ending the class (or ending it to continue later) adds each whiteboard page with something on it to the course's latest section as a picture, titled "Whiteboard — {class} (page n)", for students to look back at; a ticked box also keeps the board as a flip chart (or saves changes to the one it was opened from). Closing breakout rooms adds each group's board the same way ("{group} whiteboard — {class}"). The whiteboard's **Flip chart → Add pages to the course now** does it at any time. A course with no section yet gets nothing, and the teacher is told.
- **The whiteboard is kept while the teacher writes.** The teacher's screen sends each page to the server a few seconds after it changes, and a picture of the page once the writing settles. A teacher whose browser closed gets the whole board back when they return, in the same or another browser or device. If the class ends without the teacher saving it (it ends by itself, school staff end it, or their own save fails), about a minute later the server adds the pages to the course and keeps the board as a flip chart, and tells the teacher. A breakout group's board isn't kept this way.
- **Saved flip charts** (Live Classes → Flip charts, and the whiteboard's Flip chart menu): each teacher's own, kept on the server with every page still editable. Pictures on a page (and a page's PDF page or picture underneath) are uploaded once, as the school's files (PNG, JPEG, GIF or WebP, 2 MB each; bigger ones are made smaller first), and the page refers to them; a picture no saved flip chart uses any more is deleted with the last one. A flip chart keeps up to 100 pages. Opening one in class brings its pages back with their pictures; the class sees them as with any page. In the library: view the pages, rename, duplicate (the copy shares the pictures), download as PDF, add to a course, delete. Nobody else, school staff included, sees a teacher's flip charts.
- **Files in class** (the room's **Files** panel): the teacher shares a worksheet, reading or picture (PDF, Word, Excel, CSV, text or a picture; no SVG) with the class while it runs, up to 50 a class, and can take one back. Everyone in the class, and school staff observing, sees the list and opens or downloads each file from a short-lived address; a new file shows a count on the Files button and tells students "The teacher shared a file". Files are checked like any upload and open only once they pass.
- **Camera backgrounds** for the teacher (the camera's **background** button in the room, and **Background** under the camera in the lobby before joining): none, a light or heavy blur, a picture that comes with the platform, or the teacher's own picture, as in the demo. It is applied to the camera the class receives, and the teacher's choice is remembered in their browser and put back in their next class. If the device can't run the effect, the camera stays off and the teacher is told.

---

# 34. Live Class Recording

When the teacher ends the class:

```text
Class Ended

Processing Recording...

████████████████░░ 82%
```

After processing:

```text
Recording Ready ✓

ICT — SHS 1A
25 September 2026
Duration: 01:24:32

[Watch Recording]
[Download]
```

Recordings should automatically be associated with:

```text
School
Academic Session
Class
Subject
Teacher
Live Session
Date
Recording
```

**Recording quality.** Classes are recorded at 1280x720 with 15 pictures a second and clear voice sound, about 0.6 GB for an hour. Writing and slides stay readable, files stay small, and students use less mobile data. The server's settings can raise or lower it.


### 34.1 Recording library

Recordings are shown as **thumbnails** (a video card with the subject name and colour, class, title, date and length) in a grid, for students, teachers and administrators. They play in the platform's own player with picture-in-picture; downloads follow the school's setting (Section 5.3).

### 34.2 Who can download recordings

Live class recordings are **watch-only by default for students and teachers**: no download button, download disabled in the player, and a moving watermark with the viewer's name.

| Viewer | Can download a class recording when… |
|---|---|
| Student | the school allows student recording downloads (Section 5.3) |
| Teacher | the school allows teachers to download (Section 5.3), **or** a school administrator turned on **Allow downloading class recordings** on that teacher's profile (Teachers → the teacher), **or** the teacher's role has the **Download class recordings** permission |
| School administrator, Super Administrator | always (their roles include **Download class recordings**) |

Granting or removing a teacher's permission is recorded in the audit log. Videos a teacher uploads as lesson content are theirs and stay downloadable for them.

---

# 35. Assessment System

Teachers should be able to create:

- Assignments
- Quizzes
- Class tests
- Projects
- Examinations
- Other assessments


Quizzes, assignments, tests, projects and examinations are all **assessments** and live together under **Assessments** in the navigation (with filters by type), for teachers, students and administrators.

---

# 36. Assessment Builder

```text
Create Assessment

Title
Description
Subjects & classes   (one or more; one copy per class)

Assessment Type
○ Quiz
○ Assignment
○ Test
○ Project
○ Examination

Total Marks
Duration
Due Date
```


### 36.1 Builder features

- **Numbered titles** — a new quiz, assignment, test, project or examination starts with its kind and the next number in the course ("Quiz 3 — "). The number follows the type and the classes ticked (with several classes, the one that has the most), and a title the teacher writes themselves is left alone. Titles from before this were numbered once, in open sessions only; the old ones are in the audit log ("Titles numbered").
- **Images** — a question can have a picture (upload or link), and **multiple-choice / multiple-select options can be pictures** too (with or without text). Images can be enlarged.
- **Maths** — question text and options support LaTeX between `$…$` (inline) or `$$…$$` (display), rendered with KaTeX, with a live preview in the builder and the same rendering for students. The question, option and answer fields **show the maths drawn**, imported questions included, and change to the LaTeX only while the teacher is typing in them. Teachers don't have to write LaTeX: **Equation** opens an equation editor where maths is typed as it looks, like Word's (`/` makes a fraction, `^` a power, the arrow keys move between the parts), with symbol buttons and ready-made formulas. With the cursor inside an equation already in the text, **Equation** opens that equation to change it. **Edit as LaTeX** shows the LaTeX for anyone who prefers it; chemistry (`\ce{…}`) is written there.
- **Several classes at once** — when a teacher creates an assignment, quiz or assessment and teaches more than one class, **Subjects & classes** lists their courses by subject, with a tick box for each class and one for all of a subject's classes. Each class ticked gets its own copy, with its own submissions and marks. If some copies can't be saved, the message names the classes that were not saved.
- **Shuffling** — *Shuffle questions* gives each student their own question order; *Shuffle answer options* gives each student their own option order for multiple choice / multiple select. The order is fixed per student (the same if they reload), and marking is unaffected.
- **Import questions** — four ways in, each with its own guide and template:
  - **Spreadsheet** (Excel), one question per row. Columns: `type, question, marks, options, answer, tolerance, image`. Options are separated by `|` (choices; items in the right order for ordering; `term=match` pairs for matching; extra wrong words for drag-words). A `|` or `=` inside an equation doesn't split it.
  - **Word document** (.docx) written like an exam paper: numbered questions (`1.`, `Q1`, or Word's own numbering), lettered options (`A.`, `(b)`), `Answer: B`, and optional `Marks:`, `Type:`, `Explanation:` lines; `[2 marks]` in the question also sets the marks. The type is worked out from what is written (options → multiple choice or multiple select, `term = match` options → matching, `True`/`False`, `___` gaps → fill in the blank, a number → numeric, no answer → essay). **Equations made with Word's Insert > Equation come in as equations**, and pictures in the document come in with their question or option. Old MathType objects and EMF/WMF drawings can't be read; the import says how many were left out.
  - **Text file** (.txt) and **Paste**, in the same exam-paper layout. Maths is written in LaTeX between dollar signs; **Build an equation** makes it in the equation editor and copies it to paste in.
  - The keywords can also be written in French, Portuguese or Spanish (`Réponse`, `Resposta`, `Respuesta`, …).
  - A **Marks** box sets the marks for questions that don't give their own. Before anything is added, a preview shows how many questions were found, how many are ready and how many have problems, with each question as students will see it (equations drawn, the correct option ticked) and its problems explained. Questions with problems are left out.
- **Question bank** — **Add from question bank** brings in questions kept from before, chosen by hand or picked at random, and **Save to bank** keeps a question, or all of them, to use again (section 37.3).

### 36.2 Saving, publishing and closing

- **Save as draft** keeps the assessment to the teacher; **Publish** opens it to the course's students. A draft can be edited and published from its page; a published assessment can be closed with **Close submissions**, after which nobody can hand work in.
- **Total marks** are the sum of the questions' marks. An assessment with no questions (an assignment handed in as a file, for example) takes the total the teacher gives.
- Every question is checked before anything is saved, and a problem names the question ("Question 3 needs its correct option chosen.").
- **An assessment is fixed once work is handed in:** after the first submission it can't be edited, so every student is marked against the same paper; the teacher makes a new assessment instead. An assessment that takes its scores from a SCORM package (section 26.2) is changed with the package, not in the builder.
- **Pictures** in questions and options are PNG, JPEG, GIF or WebP, up to 2 MB each, and are kept with the school's files.
- Teachers see the assessments of the courses they teach; school staff with `assessments.view` see the whole session's.

### 36.3 Taking an assessment

- **Each student gets their own copy.** With shuffling on, the questions and the options come in the student's own order, the same every time they open it. The copy never holds the answers: ordering items arrive already mixed up, matching arrives with its right-hand side mixed up, and drag-the-words arrives as a word bank.
- **Timed quizzes:** the timer starts when the student presses Start quiz and is kept by the platform, so leaving or reloading the page doesn't restart it. When time runs out the answers given so far are handed in; after that (with a minute's allowance for a slow connection) the quiz can't be handed in.
- **Handing in happens once.** Objective questions are marked the moment the work arrives; when every question is objective, the work is graded at once ("Auto-marked."). Written answers and files wait for the teacher. Work handed in after the due date is marked late; once the teacher closes submissions, nobody can hand in.
- **Files** handed in are PDF, Word (.docx) or pictures (PNG or JPEG), the kinds a teacher can open and mark on (section 37.2).
- **Results:** the student sees the marks each answer earned straight away. The correct answers are shown once the work is graded **and** the due date has passed or submissions are closed, so they can't be passed to classmates who are still working.

---

# 37. Question Types

Future-ready question builder:

```text
Multiple Choice
True / False
Short Answer
Long Answer
Essay
Matching
Fill in the Blank
File Submission
```


### 37.1 Supported question types

| Type | How students answer | Marking |
|---|---|---|
| Multiple choice | Pick one option | Automatic |
| Multiple select | Tick all that apply | Automatic (all correct, none wrong) |
| True / False | Pick one | Automatic |
| Fill in the blank | Type into each gap (`______`) | Automatic; several accepted answers per gap |
| Numeric | Type a number | Automatic, within a ± tolerance |
| Matching | **Drag** each term onto its match (or tap to pick) | Automatic |
| Ordering | **Drag** items into the right order | Automatic |
| Drag words | **Drag** words into the gaps in a sentence (with extra wrong words) | Automatic |
| Short answer | Type a short answer | Teacher (model answer shown) |
| Long answer / Essay | Write at length | Teacher |
| File upload | Upload a file | Teacher |

Dragging works with mouse, touch and keyboard.

### 37.2 Marking uploaded work

When a student hands in a **PDF or a picture** (a photo of written work, for example), the teacher marks it on the document itself:

- In the submission, **Mark on the document** opens the student's file page by page, with the comments beside it.
- **Tools:**
  - **Comment:** click a spot, or drag across an area, then write the comment. Comments are numbered in reading order (page, then top to bottom);
  - **Tick** and **Cross:** click to put one on the page; click it again to remove it;
  - **Select:** look around without adding anything;
  - **Comment on this page** above each page adds a comment without pointing at a spot (also the way to comment with the keyboard).
- Marks are saved as they are made. A comment left empty is dropped.
- The overall **score and feedback** are given as before. The submission shows how many comments and ticks or crosses there are.
- **The student** sees the marks once the work is graded: their result shows "Your teacher marked your work on the document" with **See the marks**, which opens the same view, read only. The grading notification says so and opens the assessment.
- Word, slides and other files can't be marked on the document. They open in the viewer, and the teacher uses the feedback box.
- Documents are marked on their first 40 pages.
- In a closed session the marks can be seen but not changed (section 6.5).
- Grading needs `assessments.grade`, in a course the teacher teaches. Staff who may only view assessments open the work read only.
- A file handed in opens once its checks have finished; until then the buttons wait and say so.

### 37.3 Question bank

Questions teachers keep to use again. The teacher's **Question Bank** is under **Assessments** in the menu; school staff with `assessments.view` have a **Question Bank** page of their own.

- **By subject, not by course.** A question belongs to its subject at the school, so it is there for every class that takes the subject and stays when a new academic session starts.
- **What describes a question:** its subject, topic, year group (or any), difficulty (easy, medium, hard) and starting marks. Every question type in section 37.1 can be kept, with its pictures and equations.
- **Ways in:** write one on the page; import a spreadsheet, a Word or text question paper, or pasted questions (section 36.1); **Save to bank** on a question in the assessment builder, or **Save questions to bank** for all of them, there or on the page of an assessment that was already given. Questions taken from an assessment already given bring its results with them.
- **Never the same question twice.** A question the teacher already has in that subject isn't added again, and the message says how many were there already. Spacing, capital letters and marks don't make a question different; another answer or picture does.
- **Private or shared.** A question is the teacher's own until they share it. A shared one can be used by the school's other teachers of the subject, but only its owner changes or deletes it. School staff with the assessment permissions see every question, as they do every assessment, and can change and delete them.
- **Finding questions:** search, and filters for subject, topic, year group, difficulty, question type and *Only my questions*. Several can be ticked to share, stop sharing, set the topic or difficulty, or delete.
- **Into an assessment:** **Add from question bank** in the builder opens on the course's subject.
  - *Choose questions:* tick as many as needed, across filters and pages. Ones already in the assessment are marked and can't be ticked.
  - *Pick at random:* so many easy, medium and hard ones, or any, for a topic, year group and type. The same question is never picked twice. *Only questions the class hasn't had* (on at first) leaves out bank questions that are in another of the class's assessments. When fewer are found than asked for, the message says how many.
- **Copies.** An assessment takes a copy, pictures included. Changing or deleting the question in the bank never changes an assessment, and changing it in the assessment never changes the bank. A copy that is reworded no longer counts as the bank's question; one with only its marks changed does.
- **How it did:** each question shows how many assessments used it and the share of the marks students earned on it, over all marked answers.
- Permissions: `assessments.view` to see the bank, `assessments.create` to add, `assessments.update` to change and share, `assessments.delete` to delete.

---

# 38. Gradebook

Teachers should see:

| Student | Assignment | Quiz | Test | Total |
|---|---:|---:|---:|---:|
| John Mensah | 18 | 8 | 42 | 68 |
| Ama Boateng | 20 | 10 | 45 | 75 |
| Kojo Mensah | 15 | 7 | 38 | 60 |

Actions:

```text
[Export Excel]
[Export CSV]
[Print]
```

## 38.1 On real data

- The gradebook is on the teacher's **Gradebook** page, the school's **Grades** page (class, then subject) and a course's **Grades** tab. The server sends each published or closed assessment, the students of the class (with when they joined or left it) and their scores; the sums are the same as in the demo.
- A teacher or administrator with *Grade assessments* can **type a score** into a cell (0 to the assessment's total) while the session is open. A typed score is saved as a graded mark and recorded in the audit log ("Grade updated"). Clearing a cell removes a typed score; where the student handed work in, it goes back to waiting for marking ("Grade removed" when nothing was handed in).
- A student who **moved to another class** this session stays in the old class's gradebook, read-only, with their marks from before the move; work due after the move doesn't count for them there. Scores can only be typed for students currently in the class.
- **Exports** (Excel and CSV) are built in the browser and recorded in the audit log as "Grade exported" with the course and format.
- A SCORM package that counts in the gradebook has its own column, filled from the package (section 26.2).
- Students see their own **Grades** page (section 39) from the server: each subject this session, any class they left part-way through with its marks up to the move, the performance bars and the overall average.

## 38.2 Grading schemes

A percentage is shown as a grade in the school's **grading scheme**: in the gradebook (its Grade column, grade distribution, pass rate and exports), on student and parent pages, in transcripts sent with a school transfer, and on assessment results.

- **Two kinds.** *Grade bands*: each band starts at a lowest percentage and has a grade (up to 20 characters), a remark and whether it passes; a score gets the band of the highest lowest-percentage it reaches. From 2 to 20 bands, each with a different grade and lowest percentage, and one starting at 0% so every score has a grade. *Marks out of a top mark*: the percentage is shown as a whole mark out of the top mark (2 to 100), passing from the pass mark (above 0, no more than the top mark).
- **Per country.** Each country has a scheme. **Ghana** uses the WAEC bands (A1 Excellent from 80%, B2 Very Good 70, B3 Good 65, C4 Credit 60, C5 Credit 55, C6 Credit 50, D7 Pass 45, E8 Pass 40, F9 Fail below 40). **Mozambique** uses marks out of 20, passing from 10. A country with no scheme of its own uses the WAEC bands.
- **Who sets them.** The Super Administrator sets any country's scheme, and a country administrator their own country's, under **Academic → Grading Schemes** (permission *Set grading bands*, `grading.manage`). A school administrator with that permission can switch their school to its own scheme in **School Settings → Grading** ("Use our own grading"); switching it off puts the school back on its country's scheme.
- **What changes.** Schemes change how grades are shown, never the scores or percentages kept. A change shows at once everywhere, including for work already marked.
- **Audit.** Each change is recorded as "Grading scheme updated" with the country or school and the grades it now uses.
- **Data.** `grading_schemes` (one per country or per school: kind, top mark, pass mark) and `grading_bands` (lowest percentage, grade, remark, passing), in `database/schema.sql`. On the server, `GET`/`PUT`/`DELETE grading` for the school on screen and `GET`/`PUT countries/{country}/grading` for platform staff.

## 38.3 Report cards

At the end of each term or semester, every student gets a **report card** (a terminal report) for that session. It is one printed A4 page (two when a student takes many subjects): the school's own logo, name and contact details (section 5.3), then a band in the school's primary colour with the report's name and the session. A colour too pale to read on paper is darkened. The report is headed **Semester Report** or **Terminal Report**, by the kind of session, and **Vacation Classes Report** in Vacation Classes.

```text
                        [Logo]  ACCRA ACADEMY
                 P.O. Box 1, Accra · 030 200 0000 · info@school.edu.gh
TERMINAL REPORT                                               2026/2027 · Term 1

Name: John Mensah        Student ID: 0030504-260001     Class: 2A1
Attendance: 58 of 62 days                 Next term begins: 12 Jan 2027
Position in class: 4th of 42 (only when the school shows positions)

Subject          Class (30)  Exam (70)  Total  Grade  Position  Remark     Teacher's comment
English              24.0       52.5     76.5   A1        3rd    Excellent  Reads widely; keep it up.
Mathematics          21.0       44.1     65.1   B3        9th    Good       Show all working.
Integrated Science   26.4         —      88.0   A1        1st    Excellent  No examination this term.
...
Overall average: 71.4%

Conduct: Respectful     Attitude: Hardworking     Interest: Music, football
Class teacher's remark: A steady term. More effort in Mathematics.
Head's remark: Good work. Keep it up.

[Signature]  Mrs A. Owusu, Headmistress                 [Stamp]      [QR]  Check: R-7H3Q-9XWD
```

**What it shows.**

- **Each subject** the student took this session (each course they were registered for), with its teacher:
  - **Class score**: everything that isn't an examination (quizzes, assignments, tests and projects), as a percentage of their marks, scaled to the school's class share (30 by default).
  - **Exam score**: the examinations (assessment type *Examination*), scaled to the rest (70 by default).
  - **Total** out of 100, and the **grade** and **remark** from the school's grading scheme (section 38.2). A subject with no examination this session shows "—" for the exam, and its total is the class score as a percentage. A subject with no marked work at all shows "No marks".
  - The **subject teacher's comment**.
  - Work only counts while the student was in that class (section 22.5), as in the gradebook. As in the gradebook, a piece of work counts once it is marked, or once its assessment is closed, when work never handed in counts as 0.
- **Overall average**: the average of the subject totals (subjects with no marks are left out).
- **Positions**, only when the school turns them on (School Settings → Report cards → **Show positions**, off by default): the student's place in each subject among the students of their class taking it, and overall by average. Equal totals share a place (1st, 2nd, 2nd, 4th). The card says "of 42".
- **Attendance**: days present out of school days this session. While class registers aren't kept on the platform, the class teacher types both numbers; once they are (section 40), they're filled in from the registers (present and late count as present) and the class teacher can still correct them.
- **Conduct**, **attitude** and **interest**: short words or phrases from the class teacher (60 characters each).
- **Class teacher's remark** and **head's remark** (up to 500 characters each).
- **Next term begins**: one date for the class, set by the class teacher or the administrator.
- The **head's signature and name**, the **school stamp**, and the **QR code with its check code** (section 38.5).

**In Vacation Classes** (section 49.1.7) a batch has the same reports, prepared and published the same way by the coordinator, with these differences:

- It carries the **Vacation Classes logo** and colour, never a school's, and is signed by whoever signs for Vacation Classes (section 49.1.1).
- It names the student's **home school**, as given when they registered.
- **Live classes attended** ("18 of 20") takes the place of attendance. It is filled in from the live classes; the class teacher can type other numbers.
- It has a **coordinator's remark** in place of the head's, and no date for the next term. Conduct, attitude and interest are left out when nobody filled them in.
- Reports must be published **before the batch is closed**; the close dialog says how many aren't.

**School Settings → Report cards** (people who can change School Settings):

- **Class share**: how much of the total the class score is worth, from 0 to 100 in steps of 5 (default 30; the exam gets the rest). 0 means the exam alone; 100 means class work alone.
- **Show positions**: off by default.
- Changing these changes report cards that are still being prepared, never published ones.

**Preparing them** (**Academic → Report Cards**, `/school/report-cards`, and the teacher's **Report Cards** page):

1. Pick the **class** (the session on screen). The page lists its students with each subject's total and grade worked out live from the gradebook, and which comments and remarks are still missing.
2. **Subject teachers** write a comment for each of their students in their subject (one box per student, with the student's total and grade beside it).
3. The **class teacher** (section 22, the class's *Class teacher*) fills in conduct, attitude, interest, their remark, attendance and the next term date for their class.
4. Someone with **Prepare and publish report cards** (`report_cards.manage`; School Administrators have it) writes or checks the head's remarks and **publishes** the class's cards (all, or the students they tick). A missing comment or remark doesn't block publishing; the page warns first.

**Publishing** freezes the card: the scores, grades, positions, average and names are saved as they are that day, and later changes to marks don't move them. Each published card gets its own check code. Students see their own published cards on their **Grades** page, and parents on their ward's page (section 22.3); both can print them or save a PDF.

**Correcting a published card.** An administrator with `report_cards.manage` can **withdraw** a published card with a reason. Its check code then shows as "Withdrawn" on the check page, and the card goes back to being prepared. Publishing it again gives it a **new** check code; the old one stays "Withdrawn".

**Printing.** One card, a whole class (one student per page), or the students ticked. The printed card is the same as the one the student sees.

**Closed sessions.** Cards can be prepared and published after the session has ended, until it is **closed** (section 6). After that they can only be read and printed.

**Audit.** "Report cards published" (class, session and how many), "Report card withdrawn" (student and reason) and "Report card settings updated" are recorded.

**Data.** `report_cards` (one per student per session: status, the class teacher's entries, the head's remark, attendance, next term date, and once published the average, position, class size and check code), `report_card_subjects` (one per subject: the teacher's comment, and once published the scores, grade, remark, position and names as printed), `report_card_withdrawals` (the old check codes of withdrawn cards), and the school's settings in `school_document_settings`, in `database/schema.sql`. On the server: `GET report-cards` (the classes and courses the reader prepares cards for), `GET report-cards/classes/{class}` (the sheet), `PUT report-cards/classes/{class}/students/{student}` (entries and the head's remark), `PUT report-cards/classes/{class}/next-term`, `POST report-cards/classes/{class}/publish`, `GET`/`PUT report-cards/courses/{course}` (subject comments), `GET report-cards/{card}` (one card as printed, with the letterhead, signature and stamp), `POST report-cards/{card}/withdraw`, `GET me/report-cards` and `GET`/`PUT report-card-settings`. Cards print from `/report-cards/{card}` and a class's from `/report-cards/print?class=` (with `&students=` for the ticked ones).

## 38.4 Certificates

Schools give students certificates: one landscape A4 page, framed in the school's primary colour, with the school's own logo and name (section 5.3), the student's name, the words, the head's signature, the stamp, the date and a QR code with a check code (section 38.5). An award is headed *Certificate of Award*, with its own title below. A Vacation Classes certificate carries the **Vacation Classes logo** and colour and its coordinator's signature. There are four kinds:

| Kind | When it is given | Wording (the school can't change it) |
|---|---|---|
| **Course completion** | Automatically, when a student has finished every lesson in a course (section 30) and, if the school has set a **pass mark for certificates**, their total in it reaches that mark. Checked again whenever their work is marked, so a later mark can earn it. | "has successfully completed *Mathematics, SHS 2*" |
| **Final-year completion** | Automatically, when a student **graduates** (section 22.4.3), dated with the graduation date. Administrators can also give one to an earlier graduate who has none. | "has completed *SHS 3* at *Accra Academy*, Class of 2027" |
| **Award** | Given by staff (below), with their own title and wording: best student, most improved, a competition, a prize. | The title and up to 300 characters the giver writes |
| **Vacation Classes completion** | When a batch is **closed** (section 49.1.7), if the coordinator leaves *Give each student a certificate* ticked, to every student still in a class; or afterwards with **Batches → Give certificates**. One per student and batch. | "has completed the *December 2026* Vacation Classes in *Mathematics, Science*" |

- **Who gives them.** Course and final-year certificates are given by the platform. Awards are given by anyone with **Give and withdraw certificates** (`certificates.issue`): School Administrators to any student, and teachers to students in their own courses. **School Settings → Report cards → Pass mark for certificates** (blank by default: finishing the lessons is enough).
- **Where they show.** Students see theirs on a **Certificates** page (and a count on their Grades page), and parents on their ward's page. They can print each one or save a PDF. Staff see a student's certificates on the student's page and all of a school's under **Academic → Certificates**.
- **Withdrawing.** Whoever gave an award, or a School Administrator for any certificate, can **withdraw** it with a reason. The student no longer sees it, and the check page shows it as "Withdrawn". A withdrawn course or final-year certificate isn't given again automatically; an administrator can **give it again**, with a new check code.
- **One of each.** A student has at most one course certificate per course and one final-year certificate; awards have no limit.
- **Notifications.** The student (and, with parent access, their parents) is told in the app and by push when they receive a certificate.
- **Audit.** "Certificate given" and "Certificate withdrawn" (kind, student, title, reason).
- **Data.** `certificates` (kind, student, course, title, wording, the names as printed, who gave it, when, the check code, and when and why it was withdrawn), in `database/schema.sql`. On the server: `GET certificates` (the school's, or a teacher's own students'), `GET certificates/students?q=` (whom the reader may give an award to), `POST certificates` (an award, or a final-year certificate by hand), `GET certificates/{certificate}` (as printed, with the letterhead, signature and stamp), `POST certificates/{certificate}/withdraw`, `POST certificates/{certificate}/reissue` and `GET me/certificates`. Pages: **Academic → Certificates** (`/school/certificates`), the teacher's **Certificates**, the student's **Certificates** (`/student/certificates`), and one certificate at `/certificates/{certificate}`, printed on a landscape page. Course certificates are checked whenever a lesson or class library material is completed and, with a pass mark set, whenever work is marked or a quiz marks itself.

## 38.5 Checking a document

Every report card and certificate carries a **QR code** and a **check code** such as `R-7H3Q-9XWD` (R for report card, C for certificate; letters and digits that can't be mixed up, such as no O and 0, no I and 1).

- Scanning the QR code opens the platform's **check page** (`/check/R-7H3Q-9XWD`), which anyone can open without signing in. Typing the code on `/check` does the same.
- The page shows the school's name and logo, the kind of document, the student's name, the class or course, the session, the date it was given and whether it is **Valid**, **Withdrawn** (with the date) or **Not found**. For a report card it also shows the overall average, so an altered printout can be spotted. It never shows the signature, the stamp, the student's ID or the rest of the marks.
- The check page is limited to 30 checks a minute from one address, so codes can't be guessed in bulk.
- On the server: `GET check/{code}` (no sign-in; the code may be typed in lower case or without dashes). Pages `/check` and `/check/{code}`, outside the signed-in area.

## 38.6 Badges

A student earns a badge for each **quiz, test or examination** they pass: **Bronze** from 50%, **Silver** from 70% and **Gold** from 85% of the marks. Assignments and projects don't earn one.

- **Worked out from the marks.** Nobody gives a badge out and nothing is stored, so work marked before badges existed counts too, and correcting a mark raises, lowers or removes the badge. Only work the student may see counts (section 37), so never a draft, and never work due before they joined the class or after they left it (section 22.5).
- **Where they show.** The student's **Badges** page (`/student/badges`) has a count of each kind and every badge from all their sessions, newest first, with the subject, the kind of work, the percentage and the date it was marked. Their Grades page says how many they have. When a quiz marks itself, the student is told straight away which badge they earned.
- **Not a certificate.** A badge has no check code and isn't printed; certificates are in section 38.4.
- **On the server.** `GET me/badges`. The same rule is in `lib/badges.ts` for the demo.

---

# 39. Student Performance

Teacher view:

```text
Student Performance

John Mensah

Assignments     82%
Quizzes         76%
Tests           71%

Overall         76%
```

Class performance:

```text
Average Score       68.4%
Highest Score       94%
Lowest Score        32%
Pass Rate           78%
```

---

# 40. Attendance

Attendance should be supported for:

- Physical classes
- Live classes
- Course activities

Live class attendance can automatically capture:

```text
Student
Join Time
Leave Time
Duration
Attendance Status
```

Example:

```text
John Mensah
Joined: 10:02 AM
Left: 11:17 AM
Duration: 75 minutes
Status: Present
```

### Leaving and rejoining

A student who leaves (or loses connection) and rejoins before the class ends keeps **every stretch** they spent in the room, in one attendance record:

```text
John Mensah
In the room: 10:02–10:20, 10:26–11:17
Joined: 10:02 AM (first join)     Left: 11:17 AM (last leave)
Time in class: 69 minutes (time away not counted; breaks not counted)
Status: Present · rejoined 1×
```

- **Joined** is the first join and **Left** the last leave; **time in class** adds up only the stretches in the room, minus any breaks (Section 32).
- **Late** is judged on the first join (more than 10 minutes after the teacher started, not counting breaks) — rejoining never makes a student late.
- Stretches recorded on the student's own device (when they leave, rejoin, switch device, or are still in class when it ends) and what the classroom saw are combined; ending the class never overwrites them.
- The class report's timeline shows each stretch and "rejoined N×".


### 40.1 Live class accountability reports

Every live class records **when it was scheduled, when the teacher actually started and ended it, and who attended for how long** (each join and leave, so reconnections are counted; breaks are excluded, section 32).

- **Teachers' delivery** (school and platform *Live Classes → Reports*): classes due, **held**, **not held** (the time passed without the teacher starting), cancelled, delivery rate, on-time rate (started within 5 minutes), average late start, total and average minutes taught against planned, and attendance in their classes — for **this week, this month, this term/semester or this academic year**, with a trend chart.
- **Students' attendance**: classes expected and attended, late, attendance rate, total minutes, **average minutes per class**, average share of each class attended, and **average minutes per week** — for the same periods, filterable by class; students see their own on their live page.
- **Class report** (`/live-report/…`) for each class: scheduled / started / ended times, length, lateness, a timeline bar per student showing when they were in the room, parts (Part 1 / Part 2), breaks and breakout rounds.
- Everything exports to Excel/CSV.

---

# 41. Notifications

Notifications should support:

```text
New Assignment
New Quiz
New Course Material
Upcoming Live Class
Live Class Starting
Assignment Graded
New Announcement
Recording Available
```

## 41.1 Notification and Message Icons

Every authenticated page must show, in the top navigation bar:

```text
🔔 Notifications  (unread count badge)
💬 Messages       (unread count badge)
```

- The **notification icon** opens a dropdown of recent notifications with "Mark all as read", "Delete all" and "View all". Each notification has a bin button that deletes it.
- **Deleting notifications.** Everyone can delete one with its bin button, in the bell or on the Notifications page, or all of them with **Delete all**, which asks first. On the page, with a filter chosen, it reads **Delete all shown** and deletes only those. It never deletes a notification that arrived after the list was last loaded. A notification sent to the whole school goes from that person's list only; everyone else keeps it. Deleted notifications can't be brought back. Emails, texts and the announcement or work they were about are not touched.
- The **message icon** opens a dropdown of recent conversations and forum activity with "Open messages". Parents have it too. Muted and hidden chats don't add to its count.

## 41.2 Messages (Katon Chat)

Messages are powered by **Katon Chat**, and the Messages page looks and works like it. People message each other within the same school and role boundaries as the rest of the platform:

- **Students** message the teachers who teach them.
- **Teachers** message the students they teach, those students' parents and the staff of their school.
- **Parents** (where the school has parent access, section 22.3) message their children's teachers and the school's administrators.
- **School administrators** message the staff and parents of their school.
- **Platform staff** (the Super Administrator and Country Administrators) message the administrators of schools in their countries, and those administrators can answer.
- Nobody can message anyone in another school.

**The page** fills the screen in three parts:

- **Chats** on the left, newest first:
  - the heading **Messages** ("Powered by Katon Chat") with **New message** on its own row under it, then a search box and a **Filter** (All chats, Unread, Muted, Hidden);
  - each chat shows the person's initials (**first name and last name**, never the middle name or a title, here and everywhere a person has no photo) with their presence dot (green **Online**, amber **Away** after 5 minutes, grey **Offline** after an hour), the time or day of the last message, a one-line preview and the unread count.
- **The conversation** in the middle:
  - across the top: the person, their presence and role, then **Audio** (staff only), **Meetings**, **Katon AI · Catch me up**, the translation choice ("Original (no translation)" or a language), the mute bell and **Details (i)**. Where there is no room, labels fold into icons and translation and mute move under **More**;
  - messages are bubbles, as in WhatsApp: **your own on the right** (light blue), **the other person's on the left** (white, with their initials on the first of a run). Each bubble ends with its time, and yours with double ticks that turn blue once read. In a group chat the first bubble of a run also names the sender. Each day starts with a date marker such as "Thursday, 10 December";
  - calls and meeting requests sit on the side of whoever made them, like messages: a call is a card ("Outgoing call 5:59 PM · 2:49", **Details**, and a green button to call again);
  - the composer: **+** (attach a file, share a picture, schedule a meeting), bold, italic, code, code block, list, link, emoji, **Katon AI** (improve my message: tidy capitals and punctuation, or make it more formal), **Tips** and the paperclip. "Enter to send · Shift+Enter for a new line · \*\*bold\*\* \*italic\* \`code\`".
- **Details** on the right (a sheet on smaller screens), with four tabs:
  - **About:** large initials with presence, name, role, then email and phone with copy buttons (staff see them for adults only; students and parents never see staff contact details), how the person is connected (teaches, class, parent of), username, workspace, joined, last seen, local time with the time zone (e.g. "(Africa/Accra)"), and **Hide this chat**: "It disappears from your list only. The full history stays. It returns on its own when they message you again, or from Hidden chats at the bottom of your chat list." Hiding shows a toast with **Undo**. While someone has hidden chats, the bottom of their chat list shows **Hidden chats (N)**; it opens the hidden ones, each with **Show** to put it back on the list. A hidden chat that is open (from a link or a notification) has a bar under its header, "You hid this chat", with **Show in my list**.
  - **Pins:** pinned messages, each one jumps to the message.
  - **Files:** Files, Images and Links, a file-name search and **Only what I shared**.
  - **Calls:** every call in the chat with its length.

On phones:
- the chat list and the conversation take turns: opening a chat shows only the conversation, with a back arrow;
- the chat fills the screen under the top bar, edge to edge;
- the header keeps the person's full name, **Meetings** and **Details**; **Audio call**, **Catch me up**, translation and mute move under **More** (⋯);
- the composer keeps **+**, bold, italic, emoji, Katon AI, **Tips** and the paperclip; code, code block, list and link move into the **+** menu.

### 41.2.1 What you can do in a chat

- **Write with formatting:** bold, italic, inline code, code blocks, bullet lists and links (http and https only). Pasted or dropped files are attached: up to 10 files of 25 MB each. Unsent text is kept per chat.
- **React** with one emoji per person (choosing it again takes it off), **reply** to a message (the reply quotes it and jumps to it), **pin** and **copy**.
- **Mute** a chat: its messages no longer count in the message icon. **Hide** a chat: see Details above.
- **Catch me up (Katon AI):** what came in since you last wrote: the number of new messages, questions for you, dates and deadlines mentioned, files shared, meetings waiting for your answer, and the latest message. Each line jumps to its message.
- **Translate** the conversation into English, French, Portuguese or Spanish. Names and the original stay available ("Original (no translation)").
- Files open in the document viewer. Students can download them only where the school's download rules allow (section 26).

### 41.2.2 Meetings

Anyone in a chat can ask the other person to meet: a parent or a student with a teacher, a teacher with a parent, staff with staff.

- **Asking:** from **Meetings → Schedule a meeting** or the composer's **+**. The request has a title, the child it is about (when a parent is involved), the time, the length (15, 20, 30, 45 or 60 minutes), the place (**Online, in Katon Chat** or **At the school**) and an optional note.
- **Meeting hours:** teachers and other staff set the weekly times they take meetings, and the length of a slot (**Meetings → My meeting hours**). A parent or student picks from the **free times** in the next two weeks; times already taken by another meeting are left out. **None of these suit me** lets them ask for another time. Staff can suggest any time.
- **Checks:** a meeting must be in the future and within 90 days, and can't clash with another meeting of either person.
- **Answering:** the person asked can **Accept**, **Decline** (with an optional reason) or **Suggest another time**, which hands the answer back. Either person can **cancel** an agreed meeting, with an optional reason. Each step notifies the other person and links to the chat.
- **In the chat** the meeting is a card with its state: Waiting for an answer (or "Waiting for your answer"), Confirmed, Happening now, Finished, Not answered in time, Declined or Cancelled. When a new time is suggested, the card moves to the newest post and earlier posts point to it. **Meetings** in the chat header lists every meeting in the chat, coming ones first, and marks one waiting for your answer with a dot.
- **Joining:** an online meeting can be joined from 10 minutes before it starts until it ends.

### 41.2.3 Calls

- Only staff can start an **audio call** (students and parents ask for a meeting instead).
- A call that is not answered within 20 seconds is a missed call. Every call is kept in the chat with its length, and in Details → Calls.

The prototype plays the other side of calls and meetings, and makes the "Catch me up" summary on the device. Translation uses the browser's own on-device translator where it has one (Chrome and Edge on computers) and says so where it hasn't. Katon Chat and Katon AI do all of this for real in production.

### 41.2.4 On the platform's server

The working version keeps chats on the platform's server, which decides who may write to whom by the rules above:

- **Updates:** the chat list is read again every 15 seconds and an open chat every 5 seconds, until live connections arrive (Phase 6). The message icon in the top bar shows the unread count, read every half minute, and opens Messages.
- **Reading:** opening a chat, or writing in it, marks the other person's messages as read. A chat shows its newest 50 messages; **Show earlier messages** at the top reads the 50 before.
- **New message** searches the people you may write to on the server, by name or username.
- **Files** are uploaded as they are picked (a spinner shows on each until it is done), and **Send** waits for them. Pictures and files open from the server for a few minutes at a time. A chat accepts PDF, Word, Excel, CSV, text and Markdown files and PNG, JPEG, GIF and WebP pictures, 25 MB each.
- **Meetings** (section 41.2.2) are kept on the server too. The free times are worked out there in the school's time zone, leaving out both people's requested and confirmed meetings; only a parent's own children at the chat's school can be picked. The server refuses a time in the past, more than three months ahead, or one that clashes, and says why. Each request and each new time is posted in the chat; accepting, declining and cancelling post nothing, and the other person is told in their notifications, and by a push on each device where they turned pushes on. An open chat's meetings are read again every 15 seconds and whenever a meeting is posted. Staff set their meeting hours for the school the chat belongs to.
- **Not yet:** presence (the dot, Online and Last seen), audio calls and the Calls tab, and joining an online meeting from the chat (the **Join** button). They need live connections and arrive with them. A message that couldn't be sent stays in the composer to try again.

## 41.3 Class & Subject Forums

Each **course** (one subject taught to one class in one academic session) has its own discussion forum.

```text
School
  └── Academic Session
        └── Class (e.g. SHS 1A)
              └── Subject (e.g. ICT)
                    └── Forum
                          ├── Thread
                          │     └── Replies
                          └── Thread
```

Rules:

- A student sees and posts **only** in the forums of the class and subjects they are registered for
- Students cannot chat outside their class and subject
- The subject teacher moderates the forum (pin, lock, delete posts)
- School administrators can view all forums in their school
- Forums are academic-session aware — a new session starts with new forums

Forum features:

- Create thread
- Reply to thread
- Pin thread (teacher)
- Lock thread (teacher)
- Delete post (teacher / author)
- Mark thread as question and accept an answer
- Unread indicators
- On a thread, the opening post sits at the top and the replies sit under it, joined by a vertical line so the conversation reads as one thread

### 41.3.1 On the platform's server

The working version keeps forums on the platform's server, which applies the rules above to every request:

- **Who:** students registered for the class and subject take part; the course's teacher moderates; school staff who may view courses read every forum in their school, and moderate (pin, lock, delete) when they may also change courses. Only the class and its teacher start threads and reply. Parents don't see class forums.
- **Unread:** a thread is new to someone until they open it after its last reply. Opening a thread, or replying, marks it read. The Forums list counts new threads per forum, and a teacher's dashboard shows their busiest forums with Forum activity.
- **Questions:** whoever asked, or a moderator, accepts one reply as the answer. Deleting that reply leaves the question unanswered.
- **Replies** tell whoever started the thread, in their notifications and by push where they turned it on.
- **Updates:** the Forums list, a forum and an open thread are read again every 30 seconds.
- A forum shows its 300 most recently active threads, pinned ones first. A closed session's forums stay readable but take nothing new.


### Live class alerts

When a teacher starts a live class, every student in that class is told at once:

- **In the app** — a notification, and the LIVE badges (Section 30.2).
- **On the device** — a system notification (also when Katon360 Classroom is installed as an app on Android/iOS, via its service worker); tapping it opens the class lobby.
- **By email** — to students with an email address who haven't turned live-class emails off in their preferences, with a link to join.

### Push notifications on phones and computers

On the server, every notification in a person's bell is also sent as a **push notification** to each phone or computer where they turned **Device notifications** on (Preferences). It arrives even when Katon360 Classroom is closed, in the person's language, and tapping it opens the page it is about. Notifications to a whole school stay in the bell only.

- **Turning it on** asks the browser's permission and registers that browser to the person. Preferences shows whether this device is on, and **Send a test** sends a test to each of their devices and says how many got it. On iPhone, Katon360 Classroom must first be added to the Home Screen.
- **Signing out** removes that browser, so the next person to use it never gets the last one's notifications. The same browser used by someone else moves to them when they turn it on.
- A device its browser or push service has dropped is removed at the next notification. A person keeps at most ten devices; the longest unused goes first.
- Push goes through the browser makers' push services (Google, Mozilla, Apple, Microsoft), the same in every country, so unlike text messages there is no partner to choose per country. Only those services' addresses are accepted.
- The **Push Log** (Super Admin → System) lists every push, one row per device: who, which device, the notification, and whether it went or why not.
- The mobile app uses the same devices list. A phone registers an FCM token. Until the app is finished, the server can keep those pushes without calling Google.

## 41.4 Announcements

An announcement is a short notice with a title and a message. There are two kinds:

- **Course announcements** go to the students registered for one class and subject. The course's teacher posts them from the course's **Announcements** tab. Students read them on the same tab in the learning area.
- **School announcements** go to the people the school chooses. School staff with the **Post school-wide announcements** permission post them from the **Announcements** page. School Administrators have it by default; teachers don't.

There is a third kind for the platform, to many schools at once: section 41.4.1.

**Choosing who gets a school announcement:** tick any of **Administrators**, **Teachers**, **Students** and **Parents** (all four to begin with), then choose the whole school, or some **year groups**, **programmes** or **classes**. A class's teachers are those who teach in it and its class teacher; its parents are those linked to its students. Administrators aren't in a class, so when they are ticked all of them get it. Parents count only where the school has parent access, because the others can't sign in.

**How many people:** the page shows how many people it reaches, group by group, before **Send** can be pressed, and asks once more. An announcement that reaches nobody can't be sent.

**Now or later:** it goes at once, or at a chosen time up to 60 days ahead. Who gets it is worked out when it goes. One that is waiting shows as **Scheduled** to staff with the permission only, and can be stopped. If the academic session has closed by its time it isn't sent, and says so.

**Who sees what:** the **Announcements** page (in every portal's menu on the server) lists the platform's announcements, the school's that were for the reader, and those of the reader's own courses: the ones they are registered for, or the ones they teach. Someone who joins a class later also sees what the class was told. Staff with the permission see all of the school's and every course's, with who each was for and how many people were told; readers aren't shown who else got it. Dashboards (school, teacher, student) show the latest three.

**Finding one:** a search over the title, the words and the sender, and filters for who sent it (the platform, the school or a course) and the days it was sent between. Staff with the permission can also filter by audience and by status (sent, scheduled, not sent).

**Telling people:** each announcement goes to the bell of everyone it is for, and by push where they turned push on. The person posting can also tick **Also send it by email**: it then goes to those with an email address and email alerts on. Whoever posts is not told.

**Taking one down:** whoever posted it, or staff with the permission, can take it down. It disappears from every list; notifications already sent stay in the bells.

Announcements belong to the academic session they were posted in. A closed session's announcements stay readable but take nothing new, and none can be taken down. The demo keeps course announcements in the browser; school announcements are on the server only.

### 41.4.1 Announcements to many schools

The Super Administrator, and a Country Administrator for the schools in their own country, send these from **Announcements** in their menu. It needs the **Send announcements to many schools at once** permission.

- **People:** any of administrators, teachers, students and parents. Administrators are ticked to begin with.
- **Schools:** by place and kind, or **Schools I choose** (a search by name). By place: countries, then regions once one country is ticked, then districts once one region is ticked; with the kinds of school (Basic, JHS, SHS, TVET, College, University, Vacation Classes) and public or private. Nothing ticked in a list doesn't narrow it. Suspended and archived schools are left out.
- **A Country Administrator** never reaches another country, nor Vacation Classes, which belong to no country's office.
- The number of schools and people shows before sending, and it can go now or at a chosen time, as for a school.
- Readers see it on their Announcements page for 180 days, from **Katon360 Classroom** (with the country's name when a country's office sent it), also in a school that has no academic session yet. It isn't part of a closed session's records.
- The list shows who sent each one, who it was for, and how many schools and people were told. It has a search, and filters for the sender, the audience, the status and the days.
- Taking one down removes it from every school.

---

## 41.5 Message Center

One place to send **SMS, WhatsApp and email** to many people: students, their parents or guardians, and teachers. It is in the School Administrator's and the Vacation Classes Coordinator's menus, for whoever has the **Send SMS, WhatsApp and email messages** permission. Coordinators have it by default. School Administrators don't, because the platform pays for texts; the Super Administrator can grant it.

**Who it goes to:** students, parents or guardians, teachers, or any mix. Everyone, or chosen programmes, classes, subjects or people. In a vacation workspace it can be narrowed to those who have paid, or haven't.

**What it says:** one message, with fields filled in for each person: first name, name, guardian name, class, school and session; in a vacation workspace also the amount and the group links (section 49.1.4.5). An email also has a subject. A message can be saved as a template and used again.

**Before sending,** the page shows an example for a real person, how many phones and addresses each channel reaches, who can't be reached for want of a phone or email, and how many texts the network will charge for (160 characters each, 70 with letters outside its alphabet). The server works this out the same way it sends, so what is counted is what goes.

**How each channel goes:**

- **SMS** through the country's SMS partner (section 58.1). The longest is 480 characters.
- **Email** from the platform's address, laid out with the school's or Vacation Classes' logo.
- **WhatsApp** by hand: each person has an **Open WhatsApp** button that opens the chat with the words ready, and the sender presses Send, then the person is marked as done. Nothing is sent automatically: that needs a WhatsApp Business account with approved templates.

A phone or address gets the same words once, however many children it belongs to. One message reaches at most 10,000. It can go now or at a chosen time up to 60 days ahead; a scheduled one can be cancelled until it goes. Pressing Send twice sends once.

**History** lists what was sent, by whom, and how many arrived, failed or are waiting. Opening one shows every person, with a plain reason for each failure, and **Try again** sends only the failed ones.

Schema: `message_templates`, `bulk_messages`, `bulk_message_recipients`, `sms_outbox.kind` `bulk_message`. The demo keeps everything in the browser and sends nothing.

---

# 42. Calendar

Calendar should display:

- Live classes
- Assessments
- Assignment deadlines
- Academic session dates
- School events
- Course activities

## 42.1 School events

A school adds its own dates to the calendar: **school events** (sports day, speech day), **holidays** and **examinations**. Staff with the **Add and change school events** permission add them with **Add school event** below the heading, and change or remove one with its pencil in the day list. School Administrators have the permission by default. Everyone at the school sees the events. Each event belongs to the academic session it was added in; a closed session's events can't be changed.

## 42.2 On the platform's server

The working version reads the calendar from the server for the weeks on screen:

- **Session dates:** when each of the school's academic sessions begins and ends, for everyone.
- **School events, holidays and examinations:** for everyone at the school, parents included.
- **Deadlines** of the session being worked in: a student's own assessments (the same ones as on their Assignments page), a teacher's courses' assessments, and every course's for staff who may view assessments. Drafts never show. Parents don't see deadlines yet.
- **Live classes** join the calendar when they move to the server (Phase 6). Course activities are not shown yet.

---

# 43. Analytics

Analytics should exist at multiple levels.

```text
Global
   ↓
Country (national)
   ↓
Region
   ↓
District
   ↓
School
   ↓
Programme
   ↓
Class
   ↓
Subject
   ↓
Student
```

---

## 43.1 Global and country analytics

The platform is used in several countries, so analytics start above the national level:

- **Global Analytics** (Analytics → Global) shows every country's totals and a table comparing countries. Each row opens that country's national view. It needs the `analytics.global` permission.
- **Country Analytics** (Analytics → Countries) charts engagement by country and lists them side by side.
- **National analytics per country** (`/super-admin/analytics/countries/<country>`) is the section 44 view for one country, broken down by its regions or states. It needs `analytics.national` or `analytics.global`.
- **Regions, Districts and Schools** list every country's entries, with a country filter in the page header. Titles and table headings follow the country's own division names, so Nigeria shows "States" and "LGAs".
- Breadcrumbs run Analytics → country → region → district → school.

Side menus in every portal read **A–Z** (section 50.1).

# 44. National Analytics

Super Admin should be able to see:

```text
Total Schools
Total Students
Total Teachers
Monthly Active Users
Daily Active Users
Live Classes
Course Activity
Assessment Activity
Assignment Submissions
Average Engagement
```

---

# 45. Regional Analytics

Example:

```text
Greater Accra

Schools             240
Students            82,400
Teachers            4,320
Active Users        74,300

Live Classes        1,820
```

---

# 46. District Analytics

Example:

```text
Accra Metro

Schools             85
Students            31,200
Teachers            1,840

Student Activity    91%
Teacher Activity    87%
Live Class Usage    79%
```

---

# 47. School Analytics

```text
School Performance

Students
2,430

Teachers
82

Active Students
2,104

Active Teachers
74

Live Classes
324

Assignments
1,280

Quizzes
845
```

---

# 48. Student Engagement Analytics

Track:

- Login frequency
- Daily active users
- Monthly active users
- Course views
- Lesson completion
- Assignment submissions
- Quiz attempts
- Live class attendance
- Recording views
- Session duration

---

# 49. Teacher Activity Analytics

Track:

- Login frequency
- Classes conducted
- Live teaching hours
- Course content created
- Assignments created
- Quizzes created
- Assessments created
- Grades entered
- Student engagement

---

# 49.1 Vacation Classes

Vacation Classes are a **separate, paid module** run by the platform during school vacations (e.g. "October 2026 Vacation Classes", "Christmas Vacation Classes"). They are open to:

- Students already on the platform through their school, and
- Students who are **not yet onboarded** by any school.

## 49.1.0 A module run per country

Vacation Classes run **only in the countries where the platform administrator turns them on**. The Super Administrator's **Vacation Classes** page lists every country with a switch (**Where it runs**). Country administrators (section 9.2) don't see the page or the switch, because it decides what the platform sells; their dashboard only says whether it runs in their country.

- **Turning it on** in a country for the first time creates that country's **own vacation workspace** ("Katon360 Classroom Vacation Classes Mozambique") with the current academic year, named the country's way (section 6.1). The Super Admin opens it to add a coordinator under Users, then the coordinator sets up the first batch (section 49.1.7). Each country's workspace has its own batches, levels, subjects, prices and bundles, coordinators and teachers. There is at most one per country.
- **Prices are in the country's currency** (GHS in Ghana, MZN in Mozambique), on the public page, the registration, receipts, the coordinator's pages and the platform view.
- **Payment uses the country's mobile money** then a card: MTN Mobile Money, Telecel Cash and AirtelTigo Money in Ghana; M-Pesa, e-Mola and mKesh in Mozambique; a card only where no mobile money is set up yet. The number is checked in the country's own form (024 123 4567 in Ghana, 84 123 4567 in Mozambique). On the working version, Ghana payments go through **Paystack**. The platform can switch to another portal, such as **Sao Pay Ghana**, by changing the payment setting on the server; the student still chooses the same Mobile Money or card. A card payment continues on the partner's own card page.
- **The public page** (section 49.1.2) offers only countries where it runs. With more than one, it opens on the visitor's country and shows only that country's classes and prices. The country is, in order: the one in a link such as `/vacation?country=mz`; the one the visitor picked before; their own school's, when signed in; the one they are in; the first where it runs. **Where they are** is told from their internet connection on the working version (the server compares the address with AFRINIC's public list and asks no other service, so it is not passed on), else from the device's time zone, which is all the demo uses. It can be wrong (a VPN, or a parent abroad), so a small country choice stays at the top; it changes the country and is remembered on that device. The wording follows the country: BECE and WASSCE are mentioned only in Ghana.
- **New students pick their current school** from that country's schools only, and the coordinator links teachers from that country's schools only (section 49.1.5).
- **Turning it off** takes the country off the public page and stops new registrations (they are refused even from an open form). Batches already paid for run to the end, students keep their classes, and **nothing is deleted**: the workspace stays for the Super Admin and its coordinators, with a notice that it is off. Turning it on again brings it back as it was.
- The workspace switcher and the top bar name a vacation workspace with its country: "Vacation Classes · Ghana".
- **Vacation Classes are a module of their own, not a school** (decided 23 December 2026). They are run by the country's **coordinators**, whoever the applicants are: students from any school, or from none, register and are managed in the same place. The Super Administrator manages them from Platform Administration: **Manage Vacation Classes** opens the country's Vacation Classes with the coordinators' menu and no "You are viewing … as Super Administrator" bar, which is only for stepping into a school. The top bar names it ("Vacation Classes · Ghana", with the Vacation Classes sign rather than a school logo) and has **All countries** to go back. **Coordinators** on the same page lists and adds the coordinators. Country administrators don't open it. Day-to-day running (batches, prices, registrations, matching and incentives) is the coordinators'. A school administrator can register that school's students. Behind the scenes each country's Vacation Classes still keep their records apart in a workspace of their own (section 49.1.1), so courses, live classes and assessments work as they do in a school.

The prototype runs it in Ghana only at first; Mozambique can be turned on from the page. On the working version the Super Administrator's Vacation Classes page reads and saves this switch on the server: turning a country on for the first time creates its workspace and current academic year there, and turning it off keeps every record.

## 49.1.1 Vacation Classes as a workspace

Each country's Vacation Classes run as their own tenant ("Katon360 Classroom Vacation Classes"), with each vacation period as an academic session. This gives vacation classes **every LMS feature** — courses, modules and content, live classes and recordings, assignments, quizzes and assessments, gradebook, attendance, forums, messages, calendar and analytics.

Students and teachers who also belong to a school get a **workspace switcher** in the profile menu at the top right, directly under their name:

```text
[ AB ▾ ]  →  Ama Boateng
             KATON School      ✓
             Vacation Classes
```

The switcher appears **only for someone who is currently in both**: a teacher with an active teacher record, or a student with an active student record, in their school and in Vacation Classes. Everyone else has one workspace and sees no switcher at all. Records left behind by a closed batch don't count: teachers released at close-out and withdrawn students no longer get it.

Switching works on real data as it does in the demo:

- **They start in their own school** after signing in. Switching opens the other workspace's dashboard, and everything on screen is that workspace's. A refresh keeps it. Each browser tab has its own choice, and signing out returns to the school.
- **A class running in the other workspace shows too**: the red panel on the student's dashboard and the short message on other pages name the workspace, and **Join class** switches to it and opens the class. The mark in the side menu counts the workspace on screen only.
- **A notification opens in the workspace it is about**, from the bell, the Notifications page, an email or the device.
- **After paying, or joining with a code**, the student goes straight into Vacation Classes.
- When the batch closes and the place ends, the person is back in their own school at the next page.

Vacation Classes coordinators work in a **Vacation Classes portal**, separate from a school's School Administration portal. After sign-in the sidebar is labelled Vacation Classes and lists the coordinator tools in section 49.1.6. The workspace is how the records are kept apart; people never meet it as a school (section 49.1.0).

A workspace teaches **Basic school, JHS and SHS** (Basic 1 to SHS 3): students join from any school in the country, at any of those year groups. It has no WAEC or ministry code, ownership, region or district, so its Settings page shows **Vacation Classes details** (name, country, email, phone and the year groups taught) instead of a school profile. Under **Who signs your documents** there is no head of school to choose from staff: the signer's name and title are typed (titles such as Vacation Classes Coordinator or Programme Director are suggested), and the Vacation Classes logo is uploaded where a school uploads its stamp. It prints at the top of Vacation Classes report cards, certificates and receipts (there is no stamp); with none, the logo under Branding is used.

## 49.1.2 Landing page

A public landing page (no sign-in needed) at `/vacation` shows:

- The current vacation programme, dates and year groups (e.g. JHS 3 BECE prep, SHS 1–3, WASSCE prep)
- Subject bundles with prices and savings
- Individual subjects with prices
- How it works, and FAQs
- **Register now**

**After registration ends** (working version), the page stays up until the coordinator closes the batch: year groups, bundles, subjects, prices and teachers still show, under a clear notice such as "Registration ended on 25 December 2026". Register now, Register a group, Choose and Choose my subjects are taken away, and the registration pages say it has ended. The last day to register still counts. A student who registered in time but hasn't paid can still sign in and pay, but can't change their choice; a join code still works. To take more students, the coordinator moves the registration close date. A batch shows from the day its registration opens, so one still being set up isn't shown. The demo keeps registration open, so it can always be tried.

## 49.1.3 Bundles and subjects

Students either:

- Choose a **bundle** — a set of subjects for one fee (e.g. "WASSCE Science Bundle: Core Maths, English, Integrated Science, Physics, Chemistry, Biology — GHS 900"), or
- **Select individual subjects**, each with its own fee (the total updates as they choose).

**A bundle costs what its subjects cost together**: its price is the sum of its subjects' fees, worked out by the server and changed whenever one of those fees changes. A subject without a fee can't go in a bundle. The bundle window shows the price read-only.

**Hiding or deleting a bundle.** Turning off **Show on the landing page** hides a bundle, and it can be shown again. **Delete** on its card removes it for good, after a question. Either way nobody can choose it any more; students who already registered with it keep their subjects, their amount and its name on receipts and lists, and the Overview still counts it. One who hasn't paid yet and changes their choice starts from the same subjects, picked one by one. A deleted bundle isn't copied to the next batch. Prices by the number of subjects (below) are removed with the bin beside each, then **Save bundle prices**. Schema: `vacation_bundles.deleted_at`.

**Prices by the number of subjects.** Under **How students pay**, the coordinator chooses for each batch between a fee **by subject** (above) and a price **by number of subjects**, for example 2 subjects for GHS 220, 3 for GHS 300, 4 for GHS 370. The student chooses which subjects.

- **The prices** are for all year groups, and a year group can have its own instead. There can be up to 10 bundles of 1 to 20 subjects; a bigger one can't cost less than a smaller one. Each **extra subject** past the biggest bundle has one price, which must be given.
- **Paid or free.** A paid subject takes a place in the bundle. A **free** one doesn't: it has its own section, and can always be ticked. A compulsory subject takes a place unless it is free.
- **What a student pays.** The smallest bundle that holds the paid subjects they ticked, not the one they first chose; past the biggest bundle, its price and the extra price for each further subject. The page always says how many are chosen, what happens if they stop there, and that a bigger bundle is needed once the chosen one is full.
- **Subjects that cost more** take a place like any other and have an **extra charge**, added to the bundle price. It shows beside the subject ("+ GHS 50.00 extra"), and ticking it asks the student first ("ICT costs more. It adds GHS 50.00 to the price of your bundle."). The selection lists the bundle, extra subjects and extra charges on their own lines.
- **Added after paying** (section 49.1.4.8), subjects first fill the places left in the bundle at no cost, then cost the extra price each. A subject with an extra charge asks first here too.
- **Groups** are priced the same way, student by student. The bundle column stays empty and the subject codes are given.
- **Switching** applies to new registrations, also in a batch already taking them; students already registered keep what they paid. Bundle prices for all year groups are needed first. Bundles of set subjects are hidden meanwhile. After switching back, a paid subject without a fee isn't offered until it gets one, so it is never given away.
- The minimum number of subjects and the markup work as below. The markup is added to each bundle price, the extra price and each extra charge.
- Receipts and lists say "Bundle of 3 subjects". Copying prices to a new batch copies all of this.

Schema: `vacation_batches.price_by`, `vacation_bundle_plans`, `vacation_bundle_sizes`, `vacation_prices.free` and `surcharge_minor`, `vacation_registrations.bundle_size`.

**Markup.** The coordinator can add a percentage (0 to 100%, up to two decimals) to every subject fee of the batch, for example to cover the payment company's charges. The fees stay as typed on Bundles & Pricing, with "Students pay ..." under each; the public page, registration, groups and added subjects show and charge only the fee with the markup, and never mention it. It is added subject by subject, to the nearest pesewa, so a bundle still costs what its subjects cost together. It applies to new registrations and to subjects added from then on; amounts already set don't change. Copying prices to a new batch copies it.

**Compulsory subjects.** On Bundles & Pricing the coordinator can mark a subject **compulsory**, fee and all. A compulsory subject is in every registration for the year groups it is offered to: ticked and locked on the subjects list, and added to any bundle a student picks (the bundle card shows "+ compulsory" and its cost).

**A minimum number of subjects.** **Registration rules** sets the fewest subjects a student takes (compulsory ones count). A student with fewer can't go on to payment; the summary says how many more are needed. The server checks it too.

**Free subjects.** A subject's fee can be zero. If a student's whole choice costs nothing, there is no payment step: the last button reads **Register** and they are placed at once, with no payment record. If only some subjects are free, they pay for the rest as usual.

## 49.1.4 Registration and payment

```text
Landing page → Register
        ↓
Choose year group
        ↓
Choose programme (SHS only)
        ↓
Choose a bundle OR pick subjects (running total);
or how many subjects, then which, when the batch prices by number (section 49.1.3)
        ↓
Account — two clearly separate choices:
  ├── "I already have an account" → sign in; name, school (and its level) and class are picked up
  └── "I'm new here" → name, email, phone, current school level, current school, exam number, guardian, password
      (names show in capitals as they are typed and are saved in capitals; email and password stay as typed)
        ↓
Pay the fee (the country's mobile money, e.g. MTN / Telecel / AirtelTigo in Ghana or M-Pesa / e-Mola / mKesh in Mozambique, or card; section 49.1.0)
        ↓
Payment confirmed → registered; placed in the year group, or in its next group if it is full (section 49.1.4.2)
        ↓
Receipt + "Go to Vacation Classes"
```

**Year group and programme.** In Vacation Classes the class **is** the year group (SHS 1, SHS 2, JHS 3), for students of every programme. The coordinator's page is called **Year Groups**, and the coordinator ticks the **programmes** each SHS year group is for (all of them at first). Applicants choose from the ticked ones only, and so do group lists. With one ticked, the year group is kept for that programme and nobody is asked. Taking a programme off later leaves the students who already have it as they are; it is refused while a subject of that year group is split by programme (section 49.1.5). A further group of a full year group has the same programmes.

- An SHS student must say which **programme** they do (for example Home Economics), from the batch's programmes. Basic and JHS pupils aren't asked, nor is anyone when the batch has no programmes or the coordinator ticked only one for the year group (the form says so). Year groups made before 26 December 2026 belonged to one programme; they are now for every programme, and the students already in them keep that programme until the coordinator corrects it.
- The subject list then shows core subjects and the programme's own first, and the rest under **Subjects of other programmes**. The student may take any of them. Fees and bundles don't depend on the programme.
- The programme shows on the receipt, the registrations list (with a filter and in the export), the student's page and group lists. The coordinator can set or correct it from the registrations list; subjects and payment stay the same. Registrations made before this have none until the coordinator fills it in.
- A message to a programme in the Message Center reaches the registered students who do it, and a programme's group link is shown to them (section 49.1.4.5).

Schema: `programmes.covers_all` marks a batch's *All programmes* row, which is never offered as a choice; `vacation_class_programmes` (the ticked programmes; no rows for all of them); `vacation_registrations.programme_id`.

**Exam number:** a new student whose current school is a JHS or SHS can add their JHS index number, or their country's exam number (section 22.1). It is optional. In Ghana a senior high student who gives a 10-digit number also gives their **admission year**, and the form shows the 12-digit index number the two make; a 14-digit number needs no year. JHS students aren't asked for the year. A group's list has an `admission_year` column for the same reason. An existing student's is picked up from their school. The coordinator sees it in the registrations list, its search and its export; it isn't on the receipt.

**The receipt** is one document wherever it appears: after paying, on My Vacation Classes, in the coordinator's registrations list, and on a group's receipt page. It shows the platform's name and emblem, the **Vacation Classes name set in Settings** and the batch's name, the receipt number (the payment reference; a registration with nothing to pay gets its own number starting `EVF`, and shows *Nothing to pay* instead of a payment), a status stamp (Paid, Awaiting payment, Cancelled or Refunded), who paid and their username or school, when and how they paid, what for (the year group, programme and the bundle or subjects, or one line per student for a group), the total, any refund paid back, a join code when there is one, and the support email. **Print receipt** prints the receipt on its own, not the page around it. **Download PDF** saves it as an A4 PDF in the reader's interface language; a long group receipt runs over several pages. A group's sign-in slips print on their own in the same way. When the student's account has an email, the receipt is also **emailed** to them once they are registered (paid, or placed with nothing to pay), in their interface language; this does not depend on their notification settings. The email is laid out as a receipt: the **Vacation Classes logo** (from Settings, else the Branding logo, else initials), the amount or *Nothing to pay*, receipt number, date, student, batch, year group, programme, subjects and a **View or download your receipt** button, with a plain-text version for mail apps that don't show designs. A group's receipt is not emailed.

**Bundles stand out** wherever they are offered: on the public page and the registration they are tinted cards with a solid band, a bundle icon, the subjects as chips and the price in the brand colour (a Popular bundle has an amber band and badge); the chosen one says **Selected**. On the level step, each level shows its number of bundles as a chip. No gradients.

The account step shows the two paths as distinct, colour-coded cards ("I'm new here" and "I already have an account"); only the chosen path's form is shown.

New students give their **current school level** (required): **Basic School (Primary 1–6)**, **JHS** or **SHS**. They then pick their **current school** (optional) from a searchable list of the platform's schools at that level. **If the school is not listed, they contact support** (the platform support email is shown with a pre-filled "Please add my school" message) and can still finish registering. The level and school appear on the coordinator's registration list and export.

Existing students **must still pay**; their details are reused so they don't fill forms again. Registrations stay "Awaiting payment" until paid and only paid students are enrolled.

**One registration per batch, and payments that can't go wrong:**

- A student has **one registration per batch**. Coming back to Register with an unpaid one goes straight to payment ("Finish paying"); with a paid, refunded or group registration, the page says they are already registered and links to My Vacation Classes. A paid one can still take more subjects there (section 49.1.4.8).
- **Changing an unpaid choice.** On the payment step and on Finish paying, **Change my choice** takes the student back to the subjects with their choice kept. **Save and pay** replaces the registration's class, bundle or subjects and works out the price again. It is refused while a payment is still going through (about five minutes), and after registration closes. A payment started before the change no longer matches and is refunded if it arrives.
- **Account checks.** The new-account form says at once when an email already has an account (with **Sign in with it instead**); an email belongs to one account on the whole platform. The password needs at least 8 characters, a letter and a number, and must not contain the student's name or email; a strength meter and checklist show this as they type, and the server checks it too The confirm box says **The passwords match** once both are the same, and *The passwords don't match* otherwise.
- **Nothing to pay.** A choice that costs nothing (free subjects only) shows **Nothing to pay** with **Finish registering** instead of payment, and places the student at once; no payment partner is asked. A student placed this way can still use **Change my choice** to add subjects: if the new choice costs money the registration goes back to *Awaiting payment* and they pay only for the subjects with a fee.
- **Test payments.** While the country pays through Paystack with a **test key**, the Mobile Money number is filled in with Paystack's test number (`055 123 4987`, MTN, no PIN) and can't be changed, on individual and group payments, since Paystack refuses real numbers then. With live keys the payer types their own number.
- **Subjects before a teacher.** Once placed, the student's paid subjects show on **My Subjects** and the dashboard straight away. A subject with no teacher matched yet shows as *Your teacher is being assigned* and opens as soon as a teacher is matched.
- **My Vacation Classes** shows a **Finish payment** button on an unpaid registration, says when a payment is waiting for approval or was not approved, and shows a waiting join code to its own student.
- While a Mobile Money prompt **can still be approved** (about five minutes), paying again does not send a second prompt: the same payment is shown. A payment the partner refuses shows as not approved at once, and the student can try again straight away.
- A payment that goes through is applied **once**, wherever the confirmation comes from (the reply, the partner's notice, a page refresh, or a check every two minutes): the student is placed and the payment marked applied in one step.
- A payment that arrives for a place that is **already paid** (a second payment), or for a registration that was **cancelled, started again, or whose batch has closed** (a late payment), does not place anyone: it is **refunded automatically** (section 49.1.4.3).
- The payment partner is never waited on while the batch's records are locked, so a slow partner cannot hold up other registrations.

## 49.1.4.1 Bulk registration

Many students can be registered together: someone uploads a list, the platform **works out the amount automatically**, and the whole group is **paid at once** with one payment.

```text
Register a group (upload a list)
        ↓
Choose the vacation batch → download its template
        ↓
Upload the filled list (.xlsx, up to 500 students)
        ↓
Review: one line per student with year group, programme, bundle or subjects and amount; rows with problems listed with the reason
        ↓
Total for the group (the batch's currency) and number of students
        ↓
Payer details → pay once (the country's mobile money, or card; section 49.1.0)
        ↓
Payment confirmed → every student in the group registered and enrolled
        ↓
One receipt for the group + sign-in slips for the new students
```

- **Who can do it:**
  - a **school administrator**, for their own school's students, from their portal ("Register students for Vacation Classes");
  - **anyone on the public register page** ("Register a group"), such as a parent with several children, a sponsor or an organisation.
- **The template** is made for the chosen batch. Its second sheet lists the batch's year groups, programmes, bundles and subject codes. Each row is one student:
  - an existing student by **username** (their details are reused, as in section 49.1.4), **or** a new student with the same details as the single form (name, gender, date of birth, email, phone, current school level and school, guardian), but **no password**;
  - the **year group** (`year_group`; a list made from an older template with a `class` column still works);
  - the **programme** (`programme`, by name or code) for SHS students, when the batch has programmes;
  - a **bundle** or a list of **subject codes**;
  - optionally, a **referral code** and how the student heard about us (section 49.1.4.6).
- **Every row is checked:**
  - the year group exists in the batch, and the programme when one is needed;
  - the bundle or subjects are offered to that class;
  - the username is known;
  - a new student's details are complete and their email unused;
  - no student appears twice;
  - the student isn't already registered for the batch;
  - Vacation Classes is running in the batch's country.
- **A list with a mistake in any row is refused whole:** nobody is registered and nothing can be paid for. Every mistake is shown with its row and can be downloaded; the list is corrected and uploaded again. Capitals and phone numbers follow section 23.1.
- **Amount:** each student is priced exactly as in the single registration (the bundle price, or the sum of the subjects' fees, with bundle savings shown). The group's total is the sum of its students.
- **One payment** covers the whole group, with one reference. Once it is confirmed, every student is placed in their class and enrolled in their subjects.
  - Each student gets their own "you're enrolled" message.
  - The vacation coordinators get **one** message for the group (for example, "Group of 34 paid GHS 10,200"), not one per student.
- **New students sign in with sign-in slips** (one-time codes, section 10.1). After payment the payer downloads the group's slips (PDF and spreadsheet) and the **receipt** that lists every student and amount.
- **Pay later:** a group can be saved unpaid. It stays "Awaiting payment" and can be paid later from its receipt page or the registrations list, or cancelled, which cancels its unpaid registrations.
- **Coordinators** see a **Group** column and filter on the registrations list, and a group's details (payer, students, payment, receipt). Exports include the group.
- **To confirm with the product owner:**
  - whether a group discount applies (none for now).

The public template has an optional column for the exam number (`jhs_index_number` in Ghana, `exam_number` elsewhere, section 22.1).

## 49.1.4.2 Class placement and a personal join code

Once a place is confirmed (the payment went through, or there was nothing to pay) the student is **placed in a class at once** and enrolled in the subjects they chose. Unpaid registrations don't take places.

**When the chosen class is full** (its capacity, section 18):

1. The student goes into the next active class of the batch for the **same year group and programme** that has a place and offers every subject they chose.
2. If there is none, **a class is made by itself**: same year group, programme, capacity, fees and bundles, and the next name (SCI 1, SCI 2, SCI 3; SHS 1, SHS 1 – Group 2, SHS 1 – Group 3). It starts with the **same teachers** as the first, and the coordinators are told and link to Teacher Matching, where they can change them. They can rename it or change its capacity like any class.

- To its students, SHS 1 – Group 2 is simply **SHS 1**: on the receipt, in messages and on their pages. Coordinators and teachers see which group it is.
- Students see and choose **one class** (SHS 1) on the public page and in registration, however many continue it. Bundles & Pricing also shows only the first; a change there applies to all of them.
- A place that comes free in the chosen class is used before any other. Two people paying at the same moment never get the same last place.
- A class made this way uses the first class's WhatsApp and Katon Chat links until it has its own (section 49.1.4.5), and isn't copied into the next batch.
- Group registrations and cash payments follow the same rule.

**A class is a group; subjects are what a student studies.** A student sees only the courses, live classes and assessments of the subjects they are enrolled in, whatever else their class offers.

**Personal join codes** were given to paid students when a full class kept them waiting. No new student needs one: those still waiting are placed by themselves within 15 minutes, and a code already given still works. It belongs to **that student alone**, for that batch: another student can't use it, it can't be used twice, a new one stops the old one, and a refund stops an unused one. A shared code for a whole class is not used, because it could be passed on.

## 49.1.4.3 Refunds

A student who has **paid** for a vacation batch can **ask for a refund**. The coordinator (or the Super Administrator) grants or refuses it.

When a refund is granted:

- The registration is marked **refunded** (the refund is granted), and the money is **sent back through the payment partner** (Paystack). For cash, and for a partner without refunds by API (Sao Pay), the coordinator pays it back by hand.
- The refund then shows how far it has got: **on its way** (sent to the partner), **paid back**, **failed** (the partner refused it: the coordinator can **Try refund again**, or pay it back by hand), or **to be paid back by hand**. **Paid back by hand** records a refund once the money has reached the student, with an optional transaction reference and note.
- The **payment** is marked refunded only once its refund is paid back, never when the refund is granted.
- The student is **taken out of the vacation class**: they leave the class, their subject enrolments for that batch end, and their vacation student record for that batch is withdrawn.
- They no longer see that batch's courses, live classes or workspace. If they have no other active Vacation Classes place, the workspace switcher no longer offers Vacation Classes.
- The registration, payment and refund stay as records. Nothing is deleted.
- An unused join code for that registration stops working.

An unpaid registration is cancelled, not refunded (section 49.1.4). A refund is refused after the batch is closed; a refund already granted can still be followed through after it closes.

Refund buttons appear only for someone whose role has the **refunds** permission (section 8); the server checks it too.

## 49.1.4.4 Payments audit and reminders

**Payments & Reminders** (coordinator, live server only) has two tabs:

- **Transactions**: every attempt to pay, newest first, with the payer, amount, method, partner, **Recorded by** (the staff member who took a cash payment), status, what the partner said (its status and reason, in its own words, staff only), and the reference. Filters: status, method, dates, who recorded the cash, and **Differences only**. Opening one shows its history: started, refused (with the partner's reason), checked, notices from the partner, status changes, refunds and any difference found.
  Above the list: **Paid**, **Charges** (what the payment company keeps from each payment), **We receive** (paid less charges), Waiting and Failed, all following the filters. Sao Pay doesn't report its charges, so a note says they are not taken off.
- **Not paid yet**: people who registered but haven't paid, with their contact details, what they tried, and the reminders and follow-ups so far. The coordinator can **Text** or **Email** a reminder to the people ticked (not more than once an hour per person), **Note a call** (called, no answer, will pay, not interested, or something else with a note), and switch **automatic reminders** on or off.

**Automatic reminders**: 3 hours and 24 hours after someone registers without paying, a text to the student and the guardian (once if they share a phone) and an email to the student, only between 7 am and 9 pm, then no more. Groups are left out: their payer pays for them.

**The Super Administrator** sees **Vacation Payments** for every country (with a country filter) and can **Check against Paystack** for up to 31 days: Paystack's own list is compared with ours; a payment Paystack took that was never applied here is applied, and any other difference is flagged. The check also runs every night for the day before.

When Paystack refuses to start a mobile money charge, the person paying is told to check the number, network and wallet; Paystack's reason goes in the payment's history for staff.

## 49.1.4.5 Group links (WhatsApp and Katon Chat)

A coordinator with the registrations permission sets the batch's groups under **Batches & Pricing → Group Links**. A link can be:

- **for everyone** registered in the batch;
- **for a programme**; or
- **for one class**.

Each level takes a WhatsApp link, a Katon Chat link (a group or a channel), or both. For each app a student gets **one** link: their class's, else their programme's, else the one for everyone. An empty box removes a link. A new batch starts without links, because each batch has its own groups.

- **Who gets it:** only a student whose place is confirmed (paid, or nothing to pay). The link is never on the public page, in the catalogue or on an unpaid registration.
- **How:** in the receipt email (a button for each app); in one text to the student and one to the parent or guardian (one only when the phone is the same); on the last registration step; and on My Vacation Classes, which always shows the current link. Students registered in a group get the text and the page. No link set = no text.
- **Waiting for a place (section 49.1.4.2):** the link for everyone. On joining a class with their code, a student whose class or programme has its own link is texted that one.
- **Changing a link** doesn't text students already registered; they see the new one on My Vacation Classes.
- **What is accepted:** for WhatsApp, a group invite (`https://chat.whatsapp.com/…`). For Katon Chat, any `https://` address of up to 150 characters, until Katon Chat's own link format is fixed.
- Closed batches are read-only. Saving is written to the audit log.

## 49.1.4.6 Referral codes, and how students heard about us

**On the registration form,** in the account step, a student can enter a **Referral code** and answer **How did you hear about us?**: Facebook, WhatsApp, Instagram, TikTok, YouTube, Google search, Friend or family, My school or teacher, Radio or TV, Poster or flyer, or Other with a few words of their own. Both are optional, for new students and for those who sign in. Capitals, spaces and dashes in a code don't matter. The form says at once whether a code is known; an unknown one, or one that is turned off, has to be corrected or removed. A student can't use their own.

**A student's own code** is made when their place is confirmed, and is theirs for every later batch in that country. It is on the last registration step and on My Vacation Classes, with **Copy my link** and **Share on WhatsApp** (the link opens the registration with the code filled in) and how many friends have joined with it. Friends count once their place is confirmed.

**Codes the coordinator makes** are for an agent, a school, a teacher or an advert: a name, and a code of 4 to 16 letters and numbers, or one made for them. Up to 500 can be uploaded at once from an Excel file (`name`, and `code`, which can be empty): the rows are checked first, and a file with a problem in any row is refused whole, with the reasons shown (section 23.1).

**The Referrals page** (Vacation Classes menu; anyone who can view Vacation Classes, changes with the registrations permission) covers the batch on screen:

- how students heard about us: how many registered and how many paid, the *Other* answers, and how many didn't say;
- every code made by the coordinator, and students' codes that somebody used: whose it is, how many registered, how many paid, the amount paid, and the students themselves; with an export;
- **Turn off** stops a code for new registrations. Those already made keep it.
- **Delete** removes a code the coordinator made, while no registration in any batch has used it (a cancelled one counts as used). A used code, and a student's own, can only be turned off.

Cancelled registrations aren't counted. A group's file (section 49.1.4.1) has two optional columns, `referral_code` and `heard_from`. An unknown code leaves that row out until it is corrected; an answer that isn't on the list is kept as *Other*. Students in a group whose file says nothing aren't counted among those who didn't say. Registrations & Payments shows who referred each student, filters by how they heard, and exports both.

**Privacy:** checking a code never says whose it is, and a student isn't told who owns the code they used: most owners are children. Only the coordinator's pages show it.

A code pays nobody by itself; the page gives the numbers to reward people by.

Schema: `vacation_referral_codes`; `vacation_registrations.referral_code_id`, `heard_from`, `heard_from_other`.

## 49.1.4.7 Registration message

A coordinator with the registrations permission writes what a student is told once the place is confirmed (paid, or nothing to pay), under **Batches & Pricing → Registration Message**. It applies to every batch of that country's Vacation Classes.

- **In the receipt email:** their words (up to 1,500 characters) appear at the top. The receipt number, amount, class, subjects and group links always stay. Empty = the receipt alone. Students registered in a group get no receipt email, so they get only the text.
- **The text message:** the standard text, sent only when there are group links (section 49.1.4.5), or their own (up to 480 characters). Their own is sent to the student and the parent or guardian for every confirmed place, with or without links. The page starts from the standard wording and can go back to it.
- **Fields:** first name, full name, parent or guardian's name, batch, class, start date; and group links in the text only. An unknown field can't be saved.
- **Preview:** both messages filled in for a made-up student, with the number of texts each person costs.
- If names and links make a text longer than 480 characters, the standard text goes out, so that a link is never cut.
- A student who waited for a place and joins with a code gets the standard text, and only when the class has a link they weren't sent.
- Changing the message affects new registrations only. Saving is written to the audit log.

## 49.1.4.8 Adding subjects after registration

A student whose registration is paid can add more subjects from **My Vacation Classes → Add subjects**, without registering again.

- **What it costs.** Each added subject costs its **full fee**, whenever the student adds it: the recordings of the classes already held come with it, so nothing is taken off for joining late. The page says so when the batch has recordings. In a batch that prices by the number of subjects (section 49.1.3), places left in the bundle are filled first at no cost, and each subject after that costs the extra price.
- **What is offered.** The subjects of the student's year group that they don't have yet, whether they paid for them or the coordinator gave them.
- **What stays.** The year group, class, bundle, first payment and subjects they have don't change. The added subjects open as soon as their payment is confirmed; a split subject goes to the teacher of the student's programme (section 49.1.5).
- **Until when.** A student can add until the **last day of the batch**, also after registration has ended. A coordinator can add for a student until the batch is closed. Nothing can be added while a refund is asked for, or to an unpaid registration.
- **Coordinators** use **Add subjects** on a paid registration when the student paid in cash. The list shows what was added later, and the payments list marks those payments **Added subjects**.
- **Each lot has its own payment and reference.** The student gets an email receipt for the added subjects alone; the receipt on My Vacation Classes lists the first payment and each lot with its date, method and reference. Free subjects are added at once.
- **Payments follow section 49.1.4:** one at a time, applied once. A payment that arrives after the student chose other subjects, or after the batch closed, is sent back.
- **A granted refund** returns every payment, each the way it was paid.
- **At registration**, a student who chooses a bundle can also tick subjects beside it, each at its own fee.

Schema: `vacation_additions`, `vacation_addition_subjects`, `payments.addition_id`.

## 49.1.5 Vacation teachers and matching

- Vacation teachers can be new teachers, or existing teachers from any school linked into the vacation workspace.
- A **Teacher Matching** screen lists every subject × class with its enrolled students and assigned teacher, suggests teachers by specialisation and current load, supports manual assignment and **Auto-match**.
- **One teacher per subject and year group, unless it is split.** By default one teacher takes a subject for a whole year group, all programmes together: one course and one live class. **Split by programme** gives chosen programmes a teacher of their own for that subject (for example English for Home Economics and General Science), with their own course, live classes, notes, assessments and marks. A teacher may take several programmes; at least one programme stays with the first teacher, who also keeps students with no programme.
  - Each line shows who it is for: *SHS 1 · All programmes*, or *SHS 1 · General Science, Home Economics*. Auto-match works on every line.
  - Students stay in their year group; only the split subject changes. Someone who registers later, or whose programme is corrected, goes to their programme's teacher. A further group of a full year group starts with the same split and teachers.
  - In a batch that has started, work already done with the first teacher stays with the student (as in section 22.5). **Undo split** sends the students back in the same way; a course nobody used is removed.
  - A split group is never listed or counted as a class. Schema: `classes.group_of_id`, `vacation_subject_groups`.
- **Teachers on the public page.** The public Vacation Classes page has a **Meet your teachers** section: every active teacher in the vacation workspace, each with name and title, photo (or initials) and field, from the moment they are added; once matched, the subjects they teach in the open batch show too. Phone numbers and emails never appear. A switch on Teacher Matching, **Show teachers on the public page**, hides them for that batch (permission *Link and match teachers*); it is on by default.
- **Teacher Pay.** Vacation teachers are paid for the hours of live class they hold. The coordinator sets the batch's **hourly rate**; a teacher can have their **own rate**, which wins. A class counts once it has ended: from its start to its end, or its planned length when the times are missing. Scheduled and cancelled classes count nothing. **Amount owed** = hours × rate, rounded to the nearest minor unit; with no rate it is zero and shows *No rate*.
  - The Teacher Pay page shows hours taught, amount owed, paid and balance for the batch, then one row per teacher (classes held, hours, rate, owed, paid, balance) and an export.
  - **Payments** are recorded by hand: amount, how (mobile money, bank transfer, cash, other), date (not in the future), reference and note. A payment recorded by mistake can be removed; the audit log keeps both. Pay is often settled after a batch closes, so rates and payments stay open on a closed batch while its teaching records stay read-only.
  - Pay has its own permission, **Set teacher pay and record payments**. The batch record's Teachers sheet adds hourly rate, amount owed, paid and balance for people with it.

## 49.1.6 Vacation coordinator tools

Vacation Classes coordinators work in a **Vacation Classes portal**, separate from a school's School Administration portal. After sign-in they land on the Vacation Classes **Dashboard** (registrations, payments and teaching), and the sidebar has no school pages: no school dashboard, setup guide, school years or school profile. The Super Administrator still turns countries on from Platform Administration. The menu (A to Z after Dashboard) is:

- **Dashboard**: registrations, paid vs pending, revenue, payment methods, enrolments per subject, bundles sold, and subject classes still without a teacher
- **Registrations & Payments**; **Batches & Pricing** (Batches, Bundles & Pricing, Incentives); **Classes & Subjects** (Classes, Subjects, Programmes, Enrolments, and on the working version Report Cards and Certificates); **Students**; **Teachers** (All Teachers, Teacher Matching, Teacher Pay, Import Teachers); **Guardian Alerts**; **Public Page**
- the teaching tools (Courses, Class Materials, Learning Outcomes, Live Classes, Assessments, Question Bank, Grades, Attendance, Forums), Messages, Announcements, Calendar, Analytics, Audit Logs and Settings
- Before the first batch, the Dashboard, Bundles & Pricing, Registrations & Payments, Incentives, Teacher Matching and Teacher Pay say **No batch yet** and link to Batches.

The tools in detail:
- Bundles & pricing (subject fees, bundles, active/inactive)
- Registrations & payments (filter, export, mark cash payment, receipt)
- **Incentives**, such as free internet data: the coordinator adds an incentive for the batch (name, amount and unit, for example 2 GB). Every paid student is listed as waiting. When the data or other gift is given, the coordinator marks it issued and may record a bundle reference. A granted refund cancels a waiting award. **Stop** keeps an incentive from students who pay later, and **Start again** gives it to everyone who has paid. **Delete** removes it, and the students waiting for it, until one has been marked issued; after that it can only be stopped. Students see their own incentives on **My Vacation Classes**.
- Teacher matching, and **Teacher Pay** (Section 49.1.5)
- Batches (Section 49.1.7)

**The Vacation Classes Coordinator role.** Coordinators have a built-in role of their own, **Vacation Classes Coordinator** (school scope). It is given only in a Vacation Classes workspace, and a vacation workspace has no School Administrator: the Super Administrator adds its coordinators under Users (or **Coordinators** on the Vacation Classes page), choosing **Vacation Classes in** a country rather than a school; the School list never offers Vacation Classes. Country Administrators don't add them. Coordinators sign in with their email, because the workspace has no official code. Their role has a School Administrator's defaults inside the workspace (classes, subjects, courses, live classes, assessments, students, teachers) plus the **Vacation Classes** permission group, which only has an effect in a vacation workspace:

| Permission | What it allows |
|---|---|
| View Vacation Classes | Overview, batches, prices, registrations, incentives and guardian alerts (read) |
| Set up and close batches | New batches, their dates, and closing a batch |
| Set prices and bundles | Subject fees and bundles |
| Manage registrations, cash payments and join codes | Recording cash, cancelling registrations and groups, issuing join codes, and making, turning off and deleting referral codes |
| Grant and refuse refunds | Deciding a student's refund request |
| Link and match teachers | Linking teachers from the country's schools and matching them to classes |
| Manage incentives | Adding incentives, marking them issued, stopping and deleting them |
| Set guardian alerts | The guardian SMS alert settings |
| Set teacher pay and record payments | Hourly rates, Teacher Pay and recording payments to teachers (Section 49.1.5) |

Money is kept apart: the Super Administrator can make a role that runs batches but can't record cash or grant refunds. Coordinators get the payment notices and appear as the workspace's administrators in Messages. When this role arrived, a vacation workspace's School Administrators became its coordinators.

## 49.1.7 Batches (cohorts)

Vacation Classes run **periodically, as batches** — one per school holiday (e.g. #1 Long Vacation Classes, #2 October Vacation Classes, #3 Christmas Vacation Classes). Each batch is one session of the vacation workspace, so its classes, subjects, prices, bundles, registrations, enrolments, courses, live classes, assessments, grades, attendance and payments all belong to that batch. The sidebar selector reads **Batch** instead of Academic session in the vacation workspace.

### Lifecycle

```text
Set up → Registration open → Running → Ended (needs closing) → Closed (records kept)
```

| State | When |
|---|---|
| Upcoming | Set up, registration not open yet |
| Registration open | Between the batch's registration open and close dates |
| Running | Between the batch start and end dates |
| Ended — needs closing | End date has passed; the Batches page shows a reminder |
| Closed | Closed out by the coordinator; read-only |

### Setting up the next batch

**Batches → Set up next batch** takes a name, class dates and registration window, and copies the structure of an earlier batch: **classes, subjects, subject prices and bundles** (each optional). Students, enrolments, teacher assignments and results are **never copied** — every batch starts with no students. Overlapping batch dates are rejected.

### Changing a batch's dates

**Batches → Edit dates** changes the name, class dates and registration dates of any batch that isn't closed, also while it runs or after it has ended.

- The change shows on the public page at once. A later closing date opens registration again, also while classes run; an earlier one ends it. The closing day itself still counts. The form says what the dates mean for registration before they are saved.
- Registration must close after it opens, and no later than the batch's last day. The dates can't overlap another batch.
- If live classes are still scheduled after the new end date, the form warns about it. They stay scheduled until the batch is closed.
- A batch that had ended is running again when its end date is moved forward.
- Students, classes, prices and payments stay as they are. The audit log keeps the old and new dates.

### Closing a batch — what happens to the data

Closing a batch **never deletes anything**. The close dialog first shows pre-checks (dates passed, submissions still ungraded, report cards not yet published, unpaid registrations, live classes still scheduled), then:

**Students**

- Registrations never paid are **cancelled** — those students never joined the batch. Paid registrations stay as the record of who completed it.
- Optionally (ticked by default) each student still in a class is given a **certificate** (section 38.4) naming the subjects they took. For a batch that has ended or is already closed, **Give certificates** gives them to those who have none; one that was withdrawn isn't given again that way.
- Grades, attendance (with minutes in each live class), submissions, recordings and payments stay attached to the batch.
- Optionally each student is sent a **batch report** notification (results, attendance, minutes in live classes).
- Students keep access to the closed batch for a chosen period — **30, 60, 90 days or no limit** — to rewatch recordings and download their report. After that the batch no longer appears in their batch selector; staff always keep access.
- Optionally students are **invited to register for the next batch**. Returning students register with the **same account** (no new forms) and still pay for the new batch; their history across batches stays together and the next batch counts them as *returning*.

**Teachers**

- All teaching assignments end with the batch (the closed batch is read-only). Teachers keep their account and their teaching record for the batch.
- Optionally, teachers **not assigned to a later batch are deactivated**: their records and history stay, but they are left out of Teacher Matching until reactivated for another batch. Teachers already assigned to the next batch are untouched.
- Teachers linked in from partner schools keep their home-school account as normal.

**Batch**

- Scheduled live classes that never ran are cancelled.
- The batch is marked **Closed** with a close-out record: who closed it and when, students completed, unpaid registrations cancelled, teachers released/deactivated, whether reports were sent, the access end date and the batch students were invited to. The action is written to the audit log.

### Batch record

Every batch (open or closed) has a **Batch record** download — one Excel workbook with three sheets:

- **Students** — Student ID, name, index number, home school, class, subjects, amount paid, live attendance %, minutes in live classes, average score
- **Teachers** — staff ID, subjects taught, live classes scheduled and held, hours taught (used to pay vacation teachers)
- **Payments** — every registration with status, amount, reference, method and date

## 49.1.8 Guardian SMS alerts for live classes

Vacation students study from home, so their parents and guardians get a text message when a student misses a live class or leaves it early. The text goes to the guardian phone number on the registration: new students enter it when they register, and existing students keep the one from their school record.

| When | What the guardian receives |
|---|---|
| The student hasn't joined **10 minutes** after the teacher started the class | “Katon360 Classroom Vacation Classes: Ama has not joined today's Core Mathematics live class, which started at 5:00 PM. Please remind them to join.” |
| The student left and has been away **5 minutes**, while the class is still running | “Katon360 Classroom Vacation Classes: Ama left today's Core Mathematics live class at 5:24 PM, before it ends at 6:00 PM, and has not rejoined.” |

**Rules**

- **At most one text of each kind** per student per class, however long they stay away.
- **A short drop-out isn't texted.** If the student rejoins within the away time, nothing is sent.
- **Leaving at the very end isn't texted.** A text is sent only if the student left while more than the away time was still left in the class.
- **No texts during a break** (section 32), or for a student the teacher removed from the class.
- A student waiting in the waiting room counts as joined.

**Settings**

- Settings live in **Vacation Classes → Guardian Alerts**:
  - switch alerts on or off;
  - "not joined after" minutes (1–60, default 10);
  - "left and away for" minutes (1–30, default 5).
- The same page lists **every text sent**: when, student (with username), live class, why, number and message. It can be searched and filtered by kind.
- When texts go out during a class, the teacher sees a short notice ("SMS sent to 2 guardians · 2 not joined yet").

**In production**

- A server job, every minute, sends the texts from the live video provider's join and leave events, so they go out even if the teacher's device loses its connection. The job uses the same rules as the table above, including the school's Guardian Alerts switches.
- Texts go through **the SMS partner of the school's country**, which the platform administrator sets in Platform Settings (Arkesel in Ghana, another partner where Arkesel isn't available). A country with no partner keeps its texts in the SMS log as not sent, with the reason. Delivery status is recorded in the SMS log.
- The prototype runs the check from the teacher's classroom every 20 seconds, and keeps the texts in an outbox.

---

# 49.2 Katon360 Classroom Open Recommendations (Explore Beyond Class)

**Katon360 Classroom Open** (working name) is a separate, global MOOC platform, specified in its own repository, **cpopen** ([start here](https://github.com/Techmawu-Solutions/cpopen)). It has its own users, database and roadmap. The **only** link between the two platforms is this one: **Katon360 Classroom recommends Open courses to students, matched to their subjects.**

### What students see

- **Dashboard:** a card, *"Go further with Katon360 Classroom Open"*, with three courses matched to the student's subjects, and **Explore all**.
- **Explore Beyond Class** (student menu), which shows every recommendation. The student can:
  - filter them by subject;
  - **hide** any of their own subjects they don't want suggestions for;
  - **add interests**: subjects they don't take but are curious about (for example, a General Arts student interested in ICT).
- **Every course says why** it was recommended:
  - "Matches Elective Mathematics: quadratic functions";
  - "WASSCE prep for Core Mathematics": only in SHS 2–3 (BECE prep: JHS 2–3);
  - "Goes beyond the ICT syllabus: programming";
  - "Because you're interested in French".
- Each course shows its provider, hours, whether it's free, whether it works offline (with the download size), and its exam alignment. **Opening one** shows a preview (summary, outline, level, time, cost, offline) and a button, **Open on Katon360 Classroom Open**, which opens the course there in a new tab.
- The preview also links straight to a lesson on Open: **Watch the first lesson on Katon360 Classroom Open**, or, when the preview plays a video the course itself uses, **Watch this lesson on Katon360 Classroom Open**, which opens that lesson with its in-video questions, notes and practice. The video caption says which it is: *Lesson 1 of this course* or *A taster, not part of the course*. Lesson links carry the same anonymous referral details as course links (subject and level only).

### How courses are matched

- A course matches through the student's **subjects**, as catalogue codes (Section 17.1): `ENG`, `MATH`, `EMATH`, `ICT`…
- It must suit the student's **year group**, taken from their class (`SHS 1` → `SHS1`). A course pitched mostly below the student's year group ranks lower.
- **Ranking order:** own subjects, then interests, then exam years, then free courses.
- **Diversity:** at most two courses per subject among the first six.

### Privacy

- Katon360 Classroom sends Open **only subject codes and a year group**, never the student's name, school, ID or grades. The link to the course carries only `ref=katon360-classroom`, the subject and the year group.
- Learning on Open **doesn't count towards school grades**, and nothing comes back to Katon360 Classroom. The preview says both.
- If the student signs up on Open, Open's under-18 rules apply: guardian consent, and a private account.

### Controls

**Super Admin → Settings → Katon360 Classroom Open recommendations** switches the feature on or off for every school. It is on by default.

### Prototype vs production

- **Prototype:** the prototype has a built-in list of about 30 secondary-friendly Open courses (`lib/mooc.ts`) and applies Open's matching rules. **In development, the links open the Katon360 Classroom Open prototype** (the cpopen repository, on http://localhost:3001), which lands on the course page with the Katon360 Classroom referral welcome. `NEXT_PUBLIC_MOOC_URL` points them at a hosted copy instead.
- **No dead links:** a deployment without `NEXT_PUBLIC_MOOC_URL` has no Open site to send students to. The preview still opens inside Katon360 Classroom, and its button reads "Katon360 Classroom Open coming soon" instead of linking to an address that doesn't exist.
- **Watch inside Katon360 Classroom:** a course with an introduction video (a public YouTube video) plays it in the preview, so the student sees what the course is like without leaving.
- **Embedded video players** (YouTube, Vimeo) receive the page's origin as referrer. YouTube refuses to play embeds without it (its "error 153"), which also affects video lessons in courses and the class library.
- **Production:** Katon360 Classroom calls Open's signed partner API: `GET /v1/partner/recommendations?subjects=EMATH,ICT&level=SHS2&country=GH`, signed with HMAC (Open spec section 25). `country` is the school's country, because catalogue codes are unique only within a country (section 17.1). It caches each answer for 24 hours per country, subject, level and language. If Open can't be reached, it shows the last cached list or hides the card; the dashboard never waits on it.

**Any change to this link updates both specifications:** this section, and Open spec section 25.

---

# 50. Audit Logs

The platform should maintain an audit trail.

Examples:

```text
Admin created school
Teacher added
Student imported
Role created
Permission modified
Assessment created
Grade updated
Grade exported
Live class started
Live class ended
Recording created
```

---

# 50.1 Navigation Shell

All portals share the same shell:

- **Collapsible side navigation** — one collapse/expand button, at the left of the top bar, toggles the sidebar between the full width (icons + labels) and a compact icon-only rail; icon-only items show their label as a tooltip. The user's choice is remembered.
- **Mobile navigation** — below tablet width the sidebar is hidden and opens as a slide-over drawer from a menu button.
- **Sidebar header** — the Katon360 Classroom logo in every portal, with the active session under it (section 6.5).
- **Top bar** — on the left, the school's logo and name (the person's current workspace), which link to their home page. On the right, language, messages, notifications and the profile menu.
- **Profile menu** — the person's name, the workspace switcher for people in more than one workspace (section 49.1.1), then their profile, settings and sign out.
- **Sections:** each menu is grouped under small headings, so related pages sit together and settings are easy to find. Dashboard (and a parent's My Children) sits above the first heading. The collapsed rail shows a thin line between sections instead of headings. Sections, in order:
  - Super Administrator: Schools (Schools, Vacation Classes) · Learning (Academic, Import Data, Content, Assessments, Live Classroom) · Communication (Announcements) · Reports (Analytics) · Settings (Access Control, System, Users).
  - School Administration: Classes & Content (Academic, Courses, Class Materials, Learning Outcomes) · People (Students, Teachers) · Teaching & Assessment (Live Classes, Assessments, Question Bank, Grades, Attendance) · Communication (Forums, Announcements, Calendar) · Reports & Records (Analytics, Audit Logs) · Settings (School Settings, Setup Guide).
  - Vacation Classes: Vacation Classes (Registrations & Payments, Batches & Pricing, Guardian Alerts, Public Page) · Classes & Content · People · Teaching & Assessment · Communication · Reports & Records, as for a school · Settings.
  - Teacher: My Teaching (My Classes, My Subjects, Students, Class Materials, Flashcards, Live Classes, Academic Sessions) · Assessment & Reports (Assessments, Grades, Report Cards, Certificates, Analytics) · Communication (Forums, Announcements, Calendar).
  - Student: Learning (My Subjects, Class Materials, Flashcards, Live Classes, Katon AI Tutor, Explore Beyond Class, Academic Sessions) · Assessment (Assessments, Grades, Certificates) · Communication (Forums, Announcements, Calendar, Notifications).
  - Parent: Communication (Announcements, Notifications).
- **No Messages in the menu:** the message button in the top bar opens messages from every page, so no menu lists them.
- **A–Z order:** inside each section, menu items and their sub-items are sorted alphabetically. The order follows the language on screen, so a French menu is A–Z in French.
- **Super Administrator's order:** the main items of this menu keep a fixed order inside each section instead, the same in every language (section 51). Their sub-items are A–Z.
- **One highlighted page:** the menu highlights only the link closest to the page being viewed, so Add School doesn't light up All Schools as well.

# 50.2 Interface Language

Every page can be shown in **English, French, Portuguese or Spanish**. English is the source language.

**Where to change it:** a language button (a translate icon plus the language code, e.g. `FR`) sits in every header: the app header next to messages and notifications, the sign-in pages, the learning area, the live classroom and the public Vacation Classes site. The menu lists each language in its own name (English, Français, Português, Español) so anyone can find theirs. The change applies at once, without reloading, and sets the page's `lang` attribute for screen readers.

**What is translated:** everything the platform itself writes:
- menus, buttons, headings, labels, hints, placeholders, tooltips and screen-reader labels;
- messages, confirmations, empty states and errors;
- status and role names;
- dates, weekdays, months and relative times ("il y a 2 heures", "hace 3 días").

**What is not translated:** what people write stays exactly as written. That covers:
- school, class, subject and course names;
- lesson and assessment titles;
- people's names;
- chat, forum and message text;
- uploaded documents;
- guardian SMS and email text.

The SMS log shows the text that was actually sent. Brand names (Katon360 Classroom, Katon360 Classroom Open, WAEC, GES EMIS, BECE, WASSCE) are never translated.

**Where the choice is kept:** in the prototype, per browser (`localStorage`). On the server it is also saved on the account (`users.locale`), so it follows the person to every device: the account's language applies when the app opens, and choosing another in the language menu saves it to the account. Notifications, push notifications and emails are written in the account's language. A new account starts in its school's language (the country's for platform staff). A language chosen on the sign-in page applies until sign-in; then the account's language takes over.

**How it works in the prototype:**
- Dictionaries live in `lib/i18n/dict/{fr,pt,es}.json`, keyed by the English text.
- Sentences built from values (for example "Messages ({0} unread)") are stored as patterns with numbered slots. Each slot's value is translated too when it is a known phrase or a date.
- A runtime translator (`lib/i18n/dom-translator.ts`) swaps the rendered English after each render and restores it when English is chosen again. Components therefore stay written in plain English.
- Anything marked `data-no-translate` is left alone.

**Keeping it complete:** `node scripts/i18n-extract.mjs . --missing` lists interface strings without a translation. Every new or changed English string needs French, Portuguese and Spanish entries in the three dictionaries.

**Production:** move to message catalogues (ICU MessageFormat, for example `next-intl`), keeping the same keys and plural rules. Translators review the catalogues, and school-specific wording (such as "Semester" or "Term") comes from the school's settings.

# 50.3 Privacy Policy, Terms of Service and Footer

- **Two public pages**, `/privacy` and `/terms`, open without signing in, in all four languages. Each shows the date it was last updated and the platform's support email (info@katon360.com to begin with). The Super Administrator changes it in **Platform Settings → General → Support email** (section 4), and both pages, receipts and the registration form follow. The company named is KATON Technologies LLC.
- **What they say must stay true.** The text is in `lib/legal.ts`. When the platform starts to keep something new about people, or to share it with another company, change the text and its date in the same piece of work.
- **Footer:** Privacy Policy · Terms of Service · "Powered by Katon360", which opens www.katon360.com in a new tab. It is on the sign-in pages, every page inside the portals, the public Vacation Classes site, the page that checks a document, and the two pages themselves. The live classroom and the lesson player have none, and it is never printed.
- **Registering for Vacation Classes:** a note under the button says that registering accepts both pages, with links that open in a new tab, and that a parent or guardian must agree first for anyone under 18.

# 51. Main Navigation — Super Admin

The main items keep this order in every language. Pages inside each one are A–Z (section 50.1).

```text
Dashboard

Schools
├── Add School
├── All Schools
├── Import Schools
└── School Administrators

Academic
├── Academic Sessions
├── Catalogue Requests
├── Classes
├── Programme & Subject Catalogue
├── Programmes
└── Subjects

Import Data
├── Programmes
├── Students
├── Subjects
└── Teachers

Content
├── Content Library
├── Courses
├── Learning Materials (class library by subject and year group)
├── Learning Outcomes
└── Resources

Analytics
├── Countries
├── Districts
├── Global
├── Regions
└── Schools

Assessments
├── Assessments
├── Reports
└── Results

Live Classroom
├── Attendance
├── Live Sessions
├── Recordings
└── Reports

Access Control
├── Permissions
├── Role Assignments
└── Roles

System
├── Audit Logs
├── Email Outbox
├── Messages
├── Notifications
└── Settings

Users
├── Administrators
├── All Users
├── Students
└── Teachers

Vacation Classes
```

---

# 52. Main Navigation — School Administrator

```text
Dashboard

Academic
├── Academic Sessions
├── Programmes
├── Classes
└── Subjects

Students
├── All Students
├── Add Student
├── Import Students
└── Enrolments

Teachers
├── All Teachers
└── Import Teachers

Courses

Live Classes

Assessments

Grades

Attendance

Forums

Messages

Analytics

School Settings
```

---

# 53. Main Navigation — Teacher

```text
Dashboard

My Classes

My Subjects

Content

Live Classes

Assignments

Quizzes

Assessments

Grades

Students

Forums

Messages

Analytics
```

---

# 54. Main Navigation — Student

```text
Dashboard

My Subjects

Live Classes

Assignments

Quizzes

Grades

Forums

Messages

Calendar

Notifications
```

---

# 55. Frontend Technology Stack

Recommended:

```text
Next.js
React
TypeScript
Tailwind CSS
shadcn/ui
Lucide Icons
TanStack Query
Zustand
React Hook Form
Zod
Recharts
```

Deployment:

```text
Vercel
```

---

# 56. Frontend Architecture

```text
app/
│
├── (auth)/
│   ├── login/
│   ├── forgot-password/
│   └── reset-password/
│
├── super-admin/
│   ├── dashboard/
│   ├── schools/
│   ├── users/
│   ├── roles/
│   ├── permissions/
│   ├── analytics/
│   └── settings/
│
├── school/
│   ├── dashboard/
│   ├── academic-sessions/
│   ├── students/
│   ├── teachers/
│   ├── programmes/
│   ├── classes/
│   ├── subjects/
│   ├── live-classes/
│   ├── assessments/
│   ├── grades/
│   └── analytics/
│
├── teacher/
│   ├── dashboard/
│   ├── classes/
│   ├── subjects/
│   ├── content/
│   ├── live/
│   ├── assessments/
│   └── grades/
│
└── student/
    ├── dashboard/
    ├── classes/
    ├── subjects/
    ├── learning/
    ├── live/
    ├── assignments/
    └── grades/
```

---

# 57. Reusable Components

```text
components/
│
├── dashboard/
│   ├── StatCard
│   ├── ActivityChart
│   ├── RecentActivity
│   └── UsageChart
│
├── tables/
│   ├── DataTable
│   ├── Filters
│   ├── Search
│   └── ExportButton
│
├── classroom/
│   ├── VideoStage
│   ├── ParticipantGrid
│   ├── ChatPanel
│   ├── ClassroomToolbar
│   ├── PollPanel
│   ├── Whiteboard
│   └── ParticipantPanel
│
├── course/
│   ├── CourseHeader
│   ├── ModuleList
│   ├── LessonViewer
│   ├── ResourceViewer
│   └── ProgressBar
│
├── assessment/
│   ├── AssessmentBuilder
│   ├── QuestionEditor
│   ├── Gradebook
│   └── ResultChart
│
├── communication/
│   ├── NotificationBell
│   ├── MessageBell
│   ├── ConversationList
│   ├── MessageThread
│   ├── ForumList
│   ├── ForumThread
│   └── PostComposer
│
├── media/
│   ├── VideoPlayer (with picture-in-picture)
│   └── PipButton
│
├── academic/
│   ├── ActiveSessionBadge (sidebar) + SessionListPage
│   ├── AcademicSessionForm
│   ├── ProgrammeForm
│   ├── ClassForm
│   └── SubjectForm
│
└── forms/
    ├── StudentForm
    ├── TeacherForm
    ├── SchoolForm
    └── UserForm
```

---

# 58. Core Data Entities

The frontend mock data should be designed around real entities.

```text
School
User
Role
Permission
AcademicYear
AcademicSession
Programme
Class
Subject
Student
Teacher
Enrollment
Course
Module
Lesson
Assignment
Quiz
Question
Assessment
Grade
LiveSession
Recording
FlipChart
Attendance
AttendanceSegment
LearningOutcome
LearningIndicator
ScormPackage
ScormAttempt
LessonProgress
LibraryTopic
LibraryMaterial
StudentSubjectInterest
Announcement
SchoolEvent
Notification
EmailMessage
Conversation
Message
Forum
ForumThread
ForumPost
CatalogueProgramme
CatalogueSubject
CatalogueRequest
VacationBundle
VacationPrice
VacationRegistration
VacationBulkOrder
Payment
AuditLog
```

## 58.1 Database schema

The database behind the platform is defined in **`database/schema.sql`** (MySQL 8 / MariaDB). **`database/README.md`** explains it, with a relationship diagram and a map from the prototype's data to the tables.

- **One shared database; each school is a tenant.** Every record a school owns carries its school, and every academic record carries its academic session, so a school only ever sees its own data and academic years never mix (Section 3, section 7, section 60).
- **Sign-in names are unique where they need to be:**
  - platform usernames and emails across the platform;
  - student school usernames across the platform;
  - School IDs (from a school's own system, section 22.1) within a school;
  - staff IDs within a school;
  - WAEC and GES EMIS codes across schools (Section 10.1).
- **Ready for more than one country.** Ghana is the first country, but nothing is tied to it:
  - Ghana and Mozambique are set up with their school-code kinds, and each country says whether its school year is one calendar year (`countries.calendar_year`), its part of the continent and its dialling code;
  - a school-code kind says which school categories must have it (`required_for`): JHS and SHS for Ghana's WAEC code;
  - a school's categories are a list of their own (`school_categories`), so it can run several;
  - each school has a country, and its own time zone, currency and language;
  - its official codes (the WAEC code and the GES EMIS code in Ghana) are kept as a list of codes, each of a kind that says whether school administrators sign in with it and whether it starts student usernames — so another country's codes work the same way;
  - prices and payments are kept in whole pesewas (or the smallest unit of the school's currency), with the currency beside them.
  - the programme and subject catalogue is kept **per country** (`catalogue_programmes.country_id`, `catalogue_subjects.country_id`), with codes unique within a country (section 17.1).
- **Documents are one content type.** A course item or library material that is an uploaded file is a `document`; its kind (PDF, slides, Word, spreadsheet, image) is read from the file, not stored as a separate type (section 26).
- **Staff-only data stays separate.** Learning outcomes and indicators (Section 25.2) are kept apart from lesson content, so they're never sent to students.
- **Chats and meetings (section 41.2).** Each person's mute and hide choices are on their place in the conversation (`conversation_participants`). Messages keep their attachments (`message_attachments`), reactions (`message_reactions`, one per person), the message they reply to, when they were pinned, and a call's outcome and length. Meetings (`chat_meetings`) belong to a conversation and say who asked, whose answer they wait for, the child they are about, the time, length and place. Staff meeting hours are `meeting_hours` with their weekly windows (`meeting_hour_windows`).
- **Marks on submitted documents (section 37.2)** are rows of their own (`submission_marks`): page, place as fractions of the page, an area's size, the kind (comment, tick, cross) and the comment.
- **Flashcards (section 30.4).** A deck belongs to a course, and to a student when it's their own. Each student's progress is one row per card: its gap in days, when it's due, and how often it was forgotten. Pictures are the school's files, linked from the card. A row per student, subject and day counts the answers and new cards. A deck holds its study settings, and a row per student and card says which cards are set aside and until when.
- **SCORM results are kept in full.** Each learner's SCORM run-time data is stored exactly as the package set it (Section 26.2); the best score is also the gradebook entry.
- **Interactive video questions are kept apart from the video** (section 26.3):
  - a video asset can be reused across a school's courses;
  - each lesson has versioned sets of timestamped questions with their options;
  - each answer is kept as an attempt scored by the platform, with the options chosen;
  - each student has progress per version: place in the video, the parts watched, and a summary of counts and score;
  - learning events record answers, skips and completions for later mastery tracking;
  - suggested questions are kept as pending until a teacher decides.
- **Leaving and rejoining keeps every stretch.** Each stretch a student spends in a live class is its own attendance row (Section 40).
- **The class library is stored once, not per school.** Topics and materials are kept by catalogue subject and year group (section 25.3), and courses find them through their subject and year group. Students' completion of library materials is kept separately from course items.
- **Every SMS is logged.** The SMS outbox keeps each guardian alert (section 49.1.8), at most one per student, live class and kind, and each sign-in code text with the code blanked out. Each row records the partner it went through, why it failed and when it was delivered.
- **Each country has its own SMS partner** (`sms_providers`): the partner, sender ID, gateway address and keys, the keys kept encrypted and never shown again (only their last four characters). Partners today: Arkesel (or a gateway with the same API), Twilio, and Record only, which keeps texts without sending them.
- **Devices for push notifications** (`device_tokens`): each browser's push address and keys, or a phone's FCM token, registered to one person, never shown again. **Every push is logged** (`push_outbox`), one row per device, with the device's name kept after the device is removed.
- **Sign-in codes are stored as hashes** (`user_activation_codes`, section 10.1): one current code per person, with its expiry, wrong tries and who issued it.
- **Sign-in security (section 10.1):** each person's two-step sign-in secret and recovery codes are kept encrypted on their account (`users.two_factor_*`), the recovery codes also hashed. The mobile app's long-lived sign-in tokens are kept only as hashes, grouped by device (`refresh_tokens`), so a stolen token that is used twice signs that device out. Platform usernames are numbered from a counter (`sequences`), never worked out from existing accounts.
- **Each school has a place** (`tenant_placements`): which database holds its records. Today every school is in the one shared database; the row lets a large school move to its own later without changing anything else.
- **The audit log keeps what changed:** each entry has the fields before and after, and the browser or app it came from, besides who, when, where and the school.
- **Undoing a session's activation** (section 6.5) uses when the session was made active and which session it closed (`academic_sessions.activated_at`, `replaced_session_id`).
- **Every year keeps its own class places.** Promotion (section 22.4) adds class places and registrations in the new year's session and never changes the old one. Each promotion is kept with one row per student: their outcome, their new class, and what undo restores (`promotion_runs`, `promotion_outcomes`). A school's class levels are kept in order, the highest being its one final year (`school_levels`), and how it progresses on the school (`schools.progression_model`). Graduation is kept on the student: date, cohort and how long alumni access lasts.
- **A class change keeps the old class's registrations.** A move during a session (section 22.5) is kept with its date and reason (`class_moves`). The registrations it ended are kept with the day they ended (`past_enrollments`). A registration can say from which day it counts and, after a transfer, until which day (`enrollments.from_date`, `enrollments.until_date`).
- **A transfer keeps both schools' records.** Each transfer (section 22.6) is kept with its two schools and student records, the hashed code, its expiry and wrong tries, and its state (`student_transfers`). A shared transcript is a copy taken on the day of the transfer (`student_transfer_transcripts`). The sending school's student record is marked transferred, with the date.
- **Vacation Classes run per country** (section 49.1.0): which countries is a platform setting kept on the country (`countries.vacation_classes`), set by the Super Admin only. Each country has at most one vacation workspace (`schools.kind = 'vacation'`, one per `country_id`); turning a country off hides it and keeps every record. Payments record the country's mobile money method.
- **Vacation class placement and refunds** (sections 49.1.4.2 and 49.1.4.3): a registration may wait without a class (`vacation_registrations.class_id` empty until placed). A personal join code is kept hashed, one current code per registration (`vacation_join_codes`). A refund request and the grant are kept on the registration (`refund_requested_at`, `refund_reason`, `refunded_at`, `refunded_by`). The money going back is its own record (`payment_refunds`: granted, second or late payment; on its way, paid back, failed or by hand), and `payments.settled_at` marks a payment as applied so it is never applied twice.
- **Vacation incentives** (section 49.1.6): each batch can offer incentives such as free internet data (`vacation_incentives`: name, kind, quantity and unit). Each paid registration gets a waiting award (`vacation_incentive_awards`); issuing records the date, who issued it, and an optional reference. A refund cancels a waiting award.
- **Profile photos and the head of school:** each person may keep a photo (`users.avatar_file_id`). The head who signs documents is a staff member (`school_document_settings.head_user_id`); the printed name is kept beside it.
- **What students tell Katon AI Tutor is kept** (section 30.3.1): how they like things explained and what they want help with once per student (`tutor_profiles`), and how they feel about a subject and what they find hard on that subject's chat (`tutor_chats.confidence`, `tutor_chats.struggles`). Marks, lessons finished and work due are read from their records each time, not copied.
- **Katon AI Tutor chats are kept per student and subject.** Whether a school has the tutor is on the school (`schools.ai_tutor`, set by the Super Administrator). Each student has one chat per course (`tutor_chats`), and its messages keep who wrote them, the reply type (explain, hint, answer, quiz…), the lessons and work it linked, and which engine wrote it, the stand-in or a model (`tutor_messages`). Chats belong to the course's session (section 30.3).
- **Country administrators carry their country.** A platform user can be limited to one country (`users.country_id`, section 9.2); it is set for the built-in Country Administrator role and empty for everyone else on the platform.
- **Parents are linked, not copied.** A parent is an account with the Parent / Guardian role, linked to each child in `guardian_links`. Whether a school offers parent access is kept on the school (`parent_access`, section 22.3).
- **Analytics keep a daily total per school and per course** (`analytics_daily_school`, `analytics_daily_course`): people, activity, lesson completions, submissions, average scores, live classes, minutes taught and attendance. District, region, country and global figures are sums of the school rows.
- **The mobile app can catch up without downloading everything again.** Each school has a sync counter (`sync_counters`). Each change a student can take offline writes one row (`sync_changes`): the kind of record, its key, whether it was saved or deleted, and which student or person it belongs to when it is theirs alone. A deleted record still leaves that row, so the phone can drop its copy.
- **Each person's interface language is kept on their account** (`users.locale`: English, French, Portuguese or Spanish; section 50.2), so it follows them to every device.
- **Recommendations from Katon360 Classroom Open are not stored.** Katon360 Classroom stores only each student's extra interests and hidden subjects (Section 49.2). The courses come from Open's partner API.
- **Not stored in the database:**
  - the teacher's camera background, which stays on their device;
  - the live room's moment-to-moment state, which travels through the live video provider — including a video the teacher is playing for the class (section 32.3).
- **Whiteboard pictures are files.** A picture on a whiteboard page (section 32) is stored as an uploaded file; the page's items keep its address with its place and size, so saved flip charts reopen with their pictures.

**The schema is kept up to date with this specification.** Any change that adds, changes or removes information the platform keeps also updates `database/schema.sql` and its README.

---

# 59. Important Entity Relationships

```text
School
│
├── Academic Years
│     │
│     └── Academic Sessions
│
├── Programmes
│     │
│     └── Classes
│            │
│            ├── Students
│            │
│            └── Subjects
│                   │
│                   └── Teachers
│
└── Users
```

LMS:

```text
Subject
│
└── Course
    │
    ├── Modules
    │   ├── Lessons
    │   ├── Files
    │   ├── Assignments
    │   └── Quizzes
    │
    ├── Assessments
    │
    └── Live Sessions
            │
            └── Recordings
```

---

# 60. Academic Session Relationship

Every academic transaction should be associated with an academic session where appropriate.

```text
School
  ↓
Academic Year
  ↓
Academic Session
  ↓
Programme
  ↓
Class
  ↓
Subject
  ↓
Enrollment
  ↓
Student
```

Assessments, grades, attendance and reports should retain their academic-session context.

---

# 61. School Onboarding Workflow

```text
Super Admin
     ↓
Add School
     ↓
Location: Country → Region → District → Address
     ↓
School: Name, Short Name, Type, Categories (one or more), Phone, Email
     ↓
Codes: Ministry's School Code, and WAEC Code where the country has WAEC
     ↓
Create School Administrator
     ↓
Configure Academic Year
     ↓
Configure Academic Session
     ↓
Activate School
```

---

# 62. School Setup Workflow

After activation:

```text
Complete School Profile (if any detail is missing)
        ↓
Create Academic Year
        ↓
Create Academic Session
        ↓
Select Programmes (from catalogue, or request)
        ↓
Create Classes
        ↓
Select Subjects (from catalogue, or request)
        ↓
Create Teachers
        ↓
Import Students
        ↓
Assign Students to Classes
        ↓
Assign Teachers to Subjects
        ↓
Register Students for Subjects
        ↓
Begin Teaching
```

---

# 63. MVP Development Phases

## Phase 1 — Design System

- Authentication
- Sidebar (collapsible / expandable)
- Top navigation (notification and message icons)
- Cards
- Tables
- Forms
- Modals
- Charts
- Responsive layout
- Dark/light mode

## Phase 2 — Super Admin

- Dashboard
- Schools
- Create School
- School Details
- Administrators
- Users
- Roles
- Permissions
- National Analytics

## Phase 3 — School Administration

- School Dashboard
- Academic Years
- Academic Sessions
- Students
- Student Import
- Teachers
- Programmes
- Classes
- Subjects
- Enrolments
- School Analytics

## Phase 4 — LMS

- Teacher Dashboard
- Subjects
- Modules
- Lessons
- Files
- Assignments
- Quizzes
- Assessments
- Gradebook

## Phase 5 — Student Experience

- Student Dashboard
- My Subjects
- Course Workspace
- Lesson Viewer
- Assignments
- Quizzes
- Grades
- Progress

## Phase 6 — Virtual Classroom

- Pre-class Lobby
- Live Classroom
- Video interface
- Chat
- Participants
- Screen sharing interface
- Polls
- Reactions
- Raise hand
- Attendance
- End Class
- Recording processing
- Recording library

## Phase 7 — Analytics

- School Analytics
- District Analytics
- Regional Analytics
- National Analytics
- Student Engagement
- Teacher Activity
- Course Activity
- Live Class Usage

---

# 64. Recommended MVP Screens

## Authentication

1. Login (email, username, staff ID or school code — spec section 10.1)
2. Forgot Password
3. Reset Password

## Super Admin

4. Super Admin Dashboard
5. Schools
6. Create School
7. School Details
8. School Administrator
9. Users
10. Roles
11. Permissions
12. National Analytics

## School Admin

13. School Dashboard
14. Academic Years
15. Academic Sessions
16. Students
17. Import Students
18. Teachers (including Import Teachers)
19. Programmes
20. Classes
21. Subjects
22. Subject Enrolment
23. School Analytics

## Teacher

24. Teacher Dashboard
25. My Classes
26. Subject Workspace
27. Content Builder (the course page's Content tab)
28. Module Builder
29. Assignment Builder
30. Quiz Builder
31. Assessment Builder
32. Gradebook
33. Teacher Analytics

## Student

34. Student Dashboard
35. My Subjects
36. Course Workspace
37. Lesson Viewer
38. Assignment
39. Quiz
40. Grades

## Virtual Classroom

41. Pre-Class Lobby
42. Live Classroom
43. Chat
44. Participants
45. Poll
46. Whiteboard
47. End Class
48. Recording
49. Recording Library

## System

50. Notifications
51. Calendar
52. Profile
53. Settings
54. Audit Logs

## Messaging & Forums

55. Messages
56. Forums (per class & subject)
57. Forum Thread

## Catalogue & Onboarding

58. Programme & Subject Catalogue (Super Admin)
59. Catalogue Requests (Super Admin review / School submit)
60. Complete School Profile prompt (School Admin)

## Vacation Classes

61. Vacation landing page (public)
62. Vacation registration & payment
63. Vacation overview (coordinator)
64. Bundles & pricing
65. Registrations & payments
66. Teacher matching

---

# 65. Vercel Free-Tier Prototype Strategy

The Vercel deployment should initially be a **frontend prototype**.

Use mock/local data for:

```text
Schools
Users
Students
Teachers
Classes
Subjects
Academic Sessions
Courses
Assessments
Grades
Live Sessions
Analytics
```

The frontend should simulate realistic workflows without requiring a production backend.

For example:

```text
Create School
     ↓
Frontend state updates
     ↓
School appears in table
     ↓
Open School
     ↓
Create Academic Session
     ↓
Session appears in selector
```

This allows the entire product experience to be demonstrated before the backend is connected.

## 65.1 Shared live demo

The public demo can run as **one shared demo** instead of one private copy per browser. Everyone using it sees the same schools and each other's actions: a teacher on one phone and a student on another see the same messages, submissions, marks and attendance within a few seconds.

- **Where the data is kept:** on the platform's API server (cpback). The server keeps only the date the demo was started from and the records people have changed; every browser rebuilds the same starting schools itself. The screens and rules are unchanged.
- **It resets every day at 02:00 Ghana time**, restoring the original demo schools for everyone. Anyone signed in to an account created that day is signed out and told the demo was reset.
- **The Super Administrator can reset it at any time** from Settings ("Reset the shared demo"). The confirmation says it clears everyone's changes and shows the last and next automatic reset. In the shared demo, only the Super Administrator sees a reset; other users don't.
- **It is public:** on the first visit a notice says that everyone using the demo sees what is entered, so no real personal information or real passwords should be used, and that it resets daily.
- **Status:** the user menu shows "Live demo" while connected. If the server can't be reached, the demo carries on in the browser alone ("Offline. Your changes stay on this device") and reconnects by itself.
- **A new version of the demo** (a changed starting data set) starts a fresh shared demo. Tabs still on the old version are asked to reload.
- **Uploaded files** (submissions, documents) are kept with the shared demo too, so another user can open them. They are removed at each reset.
- Without the shared demo turned on, the demo works as before, privately in each browser, with "Reset demo data" in the user menu.

## 65.2 Working version on the platform's server

Besides the public demo on Vercel, the same product runs as a **working version** on the platform's own server (`classroom.techmawu.com`, next to the API at `classapi.techmawu.com`). It can run at more than one web address at once, such as `classroom.jubenpharmacy.com`, with the same accounts and data. Visitors stay on the address they opened and sign in at each one separately. A payment and a password email bring them back to the address they were using; emails and texts sent later use the main address.

- **One product, two places.** Both are built from the same code. Every change reaches both at once, and they differ only in their settings.
- **The working version keeps its own data.** It doesn't share the public demo's data and isn't reset every day. Records that have moved to the API live on the platform's server. Pages that have not moved yet show a "not open yet" notice instead of demo data.
- **It moves to real data first:** as the API takes over each part of the product, the working version uses it, while the public demo stays on demo data.

### 65.2.1 Parts on real data

The working version moves onto real data one part at a time. Signing in, the Super Administrator's schools, imports and catalogue, the School Administrator's portal, courses, assessments, the live classroom, communication, Vacation Classes, the parent portal, analytics, Katon AI Tutor, Open recommendations, and the remaining school, teacher, student and platform live pages already run on the server.

- **Signing in** uses real accounts: the same sign-in names as section 10.1, then a code from an authenticator app for accounts with two-step sign-in. Forgotten-password and invitation links lead to a page where the person chooses their password. There are no demo accounts, no demo account switcher and no "Reset demo data". After sign-in, the Super Administrator and a Country Administrator open the Super Admin dashboard, and a School Administrator opens the school dashboard.
- **Two-step sign-in.** The Super Administrator and Country Administrators must turn it on before they can do anything else: they confirm their password, scan a code with an authenticator app, type the code it shows, and save ten one-time recovery codes. Everyone else can turn it on from the account menu.
- **Schools.** The Super Administrator, and Country Administrators for their own country, see the school list, add schools, and open a school to edit its profile, change its status, set parent access, Katon AI Tutor and progression, add administrators and read its activity. They also import schools from a file (section 5.1): the whole file is checked first, and checked again when the country, categories or school type chosen for it change. Analytics are on the server (sections 43–49).
- **Opening a school's workspace.** The Super Administrator can open any school and work in it as its administrator would, with a bar across the top saying which school it is and **Exit school**. From a Vacation Classes workspace, **Exit school** returns to the Vacation Classes page. Country Administrators can't (section 9.2). A school with missing details says so there.
- **The catalogue and Import Data.** The Super Administrator keeps each country's programmes and subjects, approves or declines schools' requests, and imports programmes, subjects, teachers and students from files. The school sees the answer to its request, and the reason, beside the request. Catalogue keepers and requesters are notified.
- **A school's academic pages.** The School Administrator manages academic sessions, programmes, subjects (with who teaches them), classes and each class's students, and prints sign-in slips for a class. Copying a structure into another session runs in the background: the page waits for it, and says so if it is slow to start. Students use their slip to choose a password on real data too. Sign-in slips can text guardians the one-time code. Promotion & Graduation moves students into the new year, a final-year class can graduate early, and Reinstate undoes a graduation or a leaving. The outcome of a catalogue request shows on the page as well as in notifications. The Setup Guide shows which of those steps are done for the session on screen. Students → Enrolments registers a class for subjects. Attendance keeps the day's class register, the rates by class, and live-class attendance.
- **A school's teachers, students and parents.** The School Administrator adds and edits teachers and students, places students in classes, moves one to another class, links parents, prints sign-in slips, issues school usernames and exports the student list. Someone invited by email can be sent the invitation, or a password link, again. When a new student has the same name, date of birth and guardian phone as one already registered, the administrator is asked whether it is a different person. The student list comes a page at a time, so a school of several thousand opens as fast as a small one.
- **Importing students** checks the whole file first, then adds them in the background with their progress shown; leaving the page doesn't stop it. The preview lists up to 200 records, those needing attention first. When many schools upload at once, a large file waits its turn to be checked, and an import waiting for others says so and that there is no need to upload the file again. The same file sent again while its import is waiting or running shows that import instead of starting a second one. Teachers' files work the same way.
- **Importing teachers.** The School Administrator uploads an Excel file of teachers under **Teachers → Import Teachers**. The file is checked first, then teachers are invited in the background. Blank staff IDs are generated. Subjects and classes are assigned afterwards.
- **A school's own profile and year groups.** A school added with missing details completes them before anything else (section 5.2), and keeps its contact details and year groups up to date afterwards.
- **A student's and a teacher's pages.** Courses, lessons, assessments, grades, live classes, attendance, messages, forums and announcements run on the server. Branding is in School Settings. Transfers between schools run on the server: Transfer out, the slip and code, New code, Cancel transfer, and Admit transfer student. Katon AI Tutor runs on the server: one chat per registered subject, the questions before the first chat, About me, Start over, and hints only on work that is still open. Open recommendations run on the server: the dashboard card, Explore Beyond Class, interests and hidden subjects. The working version asks Open with the student's subjects and level only. A teacher opens My Classes (with the class register for a form class), Students, and Academic Sessions. A student opens My Classes and Academic Sessions. The Super Administrator's Live Classroom lists live sessions, recordings, attendance and reports across every school.
- **Vacation Classes batches.** In the vacation workspace, the coordinator's Batches page lists each batch, sets up the next one (copying classes, subjects, subject prices and bundles from an earlier batch; students, enrolments, teacher assignments and results are never copied), and closes a batch so it becomes read-only. Closing cancels unpaid registrations. Nothing is deleted.
- **Vacation Classes prices and bundles.** The coordinator's Bundles & Pricing page sets each subject's fee and the year groups it is offered to, and creates, edits or deletes bundles. A closed batch is read-only. **Search subjects** filters the subject fees table by name. A bundle's subjects are ticked in the New bundle window; they are the batch's subjects, added on the Subjects page, and the window says so (with links to the Classes and Subjects pages) when the batch has no year groups or fewer than two subjects. With no batch yet, Bundles & Pricing and Registrations & Payments say so and link to Batches instead of loading.
- **Vacation Classes registration and payment.** The public Vacation Classes pages list the countries where it runs, the open batch, bundles and subject fees. A student registers, creates an account or signs in, and pays. A new account is given a KTNC username. After payment the student is placed in the chosen class, or in the next one if it is full (section 49.1.4.2). Only paid students are enrolled. The coordinator's Registrations & Payments page lists registrations, records a cash payment, cancels an unpaid one, issues a new join code, and grants or refuses a refund. A granted refund takes the student out of the vacation class; the records stay. On this working version a test payment is confirmed at once unless Paystack or Sao Pay keys are set. With Paystack test keys, a Ghana Mobile Money payment waits for the partner and then confirms the registration. Teacher matching is on the server (below).
- **Vacation Classes bulk registration.** On the public pages, **Register a group** takes a spreadsheet of up to 500 students, prices it, and takes one payment for the group. A school administrator does the same for that school's students from **Register students for Vacation Classes**. A list with a mistake in any row is refused. A group can be saved unpaid and paid later, or cancelled. After payment the payer gets one receipt and sign-in slips for new students. Coordinators see each group, a Group column on the registrations list, and can record cash or cancel an unpaid group.
- **Vacation Classes teacher matching.** The coordinator's Teacher Matching page lists every subject class with paid students, suggests teachers by specialisation and current load, and can assign a teacher by hand or with **Auto-match**. **Add a teacher from a school** links an existing teacher from a school in the same country; they keep one account. **New vacation teacher** opens the teachers page. A closed batch is read-only.
- **Vacation Classes overview and guardian alerts.** The coordinator's Overview shows registrations, paid and awaiting payment, revenue, payment methods, enrolments by subject, bundles sold and the latest registrations, and warns when a subject class still needs a teacher. Guardian Alerts sets when parents are texted and lists the texts sent.
- **The parent portal.** A parent sees only the children the school has linked to their account: progress, grades, work due, live-class attendance and recent activity. Parent access must be on at the school. A graduate's parents follow them only while the graduate's own access lasts.
- **Analytics.** School, teacher and platform analytics (global, country, region, district and school) read the daily totals. A Country Administrator sees only their country. The public demo still uses its sample charts.
- **Everything else says it isn't open yet.** A page that hasn't moved to real data shows a short notice instead of demo data, and the menu lists only the pages that are open, so a real account never sees or changes demo records.
- **Pages open with as few trips to the server as possible**, because each trip is slow on a weak or distant connection. Who the person is, their school and its academic years come in one answer, asked for before the app's own code has loaded. Reading a page's data needs no extra permission trip. The working version doesn't download the demo data, and the charts' drawing code is downloaded only when a chart is on the page; the chart's space is kept meanwhile, so nothing jumps.
- **The sign-in, activation, forgotten-password and new-password forms are part of the page the server sends**, so they show, and can be filled in, before the app's code has arrived. What was typed is kept, and the button turns on when the code is ready. Before showing anything, a page fetches only the reading font's basic letters; the heading font and special letters come when used.
- **While someone types their name and password, the code of their first page is fetched**: that of the portal last used in this browser (only which portal is kept, never who), a student's until known.
- **The public Vacation Classes pages show their header and opening words at once.** The countries, and the classes of the country the page will most likely open on, are asked for before the app's code has arrived.
- **The text editor's code comes when an editing box is on the page, and the equation-drawing code with the first equation in a text.** Questions and flashcards bring theirs with the page, so none waits for its equation. If the connection drops, both are fetched again; an equation shows as typed until then.
- **The public demo doesn't change.** It keeps its demo data, demo accounts and every page.

---

# 66. Future Production Architecture

The backend is being built in the separate **cpback** repository. Its `BACKEND_PLAN.md` holds the full architecture, the decisions taken, the delivery phases and the open questions; its section 0.1 says where the work stands. Decisions so far (1 October 2026):

- **No link to the TechMawu console (tconsole).** The Super Administrator runs the platform, billing included.
- **Live video uses LiveKit.** Whether it is LiveKit's hosted service or self-hosted is still open.
- **Closed academic sessions are read-only for everyone** (Section 6.5).

When moving from prototype to production, the architecture can become:

```text
Next.js / React
       │
       │ API
       ▼
Laravel Backend
       │
       ├── Authentication
       ├── RBAC
       ├── Multi-Tenancy
       ├── Academic Management
       ├── LMS
       ├── Assessments
       ├── Analytics
       └── Notifications
       │
       ▼
MySQL
```

External services:

```text
Video Infrastructure
       │
       └── LiveKit

Object Storage
       │
       └── S3-Compatible Storage

Email / SMS
       │
       └── Provider

Payments
       │
       └── Payment Provider
```

---

# 67. Video Infrastructure Consideration

The Vercel frontend should not be responsible for processing or permanently storing video recordings.

The eventual production flow should be:

```text
Teacher
   ↓
Video Provider
   ↓
Live Session
   ↓
Recording
   ↓
Video Storage
   ↓
Recording URL
   ↓
Laravel
   ↓
Database
   ↓
Next.js Frontend
```

The frontend only needs to display:

```text
Recording Processing
Recording Ready
Watch Recording
Download Recording
```

---

# 68. Future Features

The architecture should leave room for:

- Parent portal
- Mobile applications
- AI lesson planning
- AI tutoring (Katon AI Tutor, section 30.3: the prototype answers with an on-device stand-in; the working version answers with a model through OpenRouter when the server has a key)
- AI assessment generation
- AI student analytics
- Recommendation engine
- SCORM
- H5P
- Digital certificates beyond the school's own (section 38.4 covers report cards and certificates with QR checks)
- Payment management
- School subscriptions
- SMS notifications
- Email notifications
- Push notifications
- Library management
- Timetable
- Payroll
- Finance
- Inventory
- School POS integration
- National education reporting
- API integrations

---

# 69. Product Design Principles

The frontend should follow these principles:

### 1. Simple

Users should understand the interface without extensive training.

### 2. Role-specific

Users should only see features relevant to their role.

### 3. Academic-session aware

Academic data should always be associated with the correct academic year and semester/term.

### 4. Mobile responsive

The **entire platform** — every portal (Super Admin, School Admin, Teacher, Student), every screen, the live classroom and the video players — must be fully usable on phones and tablets, not only on desktop:

- Layouts reflow to a single column on small screens
- The sidebar becomes a slide-over drawer on mobile and can be collapsed to an icon rail on desktop
- Tables scroll horizontally rather than overflowing the page
- Touch targets are large enough to tap comfortably
- The live classroom stacks video, chat and participants on mobile

### 5. Data-driven

Dashboards should provide useful information rather than simply displaying decorative charts.

### 6. Scalable

The frontend should be designed for thousands of schools and potentially millions of students.

### 7. Ghana-ready

The platform should support:

- WAEC codes
- GES EMIS codes
- SCORM 1.2 and SCORM 2004 content, import and export (Section 26.2)
- School categories (Basic, JHS, SHS, TVET…) and public/private types
- Ghana regions
- Districts
- School structures
- Academic years
- Semesters/terms

while remaining flexible enough for other African education systems.

---

# 70. Final Product Flow

The complete platform experience should ultimately look like:

```text
                    SUPER ADMIN
                         │
                         ▼
                     SCHOOLS
                         │
                         ▼
                 SCHOOL ADMINISTRATOR
                         │
            ┌────────────┼────────────┐
            ▼            ▼            ▼
      ACADEMIC       USERS         SETTINGS
       STRUCTURE
            │
            ▼
      ACADEMIC YEAR
            │
            ▼
      ACADEMIC SESSION
      (Semester / Term)
            │
            ▼
        PROGRAMME
            │
            ▼
          CLASS
            │
       ┌────┴────┐
       ▼         ▼
    STUDENTS   SUBJECTS
                  │
                  ▼
               TEACHER
                  │
                  ▼
               COURSE
                  │
          ┌───────┼────────┐
          ▼       ▼        ▼
       MODULE   CONTENT  LIVE CLASS
          │                │
          ▼                ▼
     ASSIGNMENT         RECORDING
       QUIZ
     ASSESSMENT
          │
          ▼
        GRADES
          │
          ▼
      ANALYTICS
          │
    ┌─────┼──────┐
    ▼     ▼      ▼
 SCHOOL DISTRICT REGION
          │
          ▼
       NATIONAL
```

---

# 71. Initial Prototype Goal

The first Vercel deployment should demonstrate the complete journey:

> **Super Admin creates a school → assigns a school administrator → school administrator creates an academic year and semester → creates programmes → creates classes → creates subjects → assigns teachers → imports students → registers students for subjects → teacher creates course modules → teacher uploads learning content → schedules a live class → students join the live classroom → class ends and recording becomes available → teacher creates assessments → students submit/take assessments → teacher grades students → grades are exported → administrators view school analytics → Super Admin views district, regional and national platform usage.**

This should be the **golden end-to-end workflow** that guides the frontend development.

---

# 72. Initial Prototype Scope

For the first version, prioritize:

```text
✓ Multi-tenant UI
✓ Super Admin
✓ School Admin
✓ Teacher
✓ Student
✓ Roles & Permissions
✓ School Management
✓ Bulk School Upload (codes, region, district optional)
✓ School Profile Completion Prompt
✓ Programme & Subject Catalogue + Requests
✓ Vacation Classes (landing page, bundles, subject selection, payment, teacher matching)
✓ Academic Year
✓ Academic Session
✓ Semester / Term
✓ Programme Management
✓ Class Management
✓ Subject Management
✓ Student Management
✓ Teacher Management
✓ Student Import UI
✓ LMS
✓ Modules
✓ Course Content
✓ Assignments
✓ Quizzes
✓ Assessments
✓ Gradebook
✓ Live Classroom UI
✓ Picture-in-Picture (live class & video playback)
✓ Live Chat
✓ Participants
✓ Screen Sharing UI
✓ Polls
✓ Attendance
✓ Recording UI
✓ School Analytics
✓ District Analytics
✓ Regional Analytics
✓ National Analytics
✓ Notifications (header icon)
✓ Messages (header icon)
✓ Class & Subject Forums
✓ Collapsible Sidebar
✓ Mobile Responsive (all portals)
✓ Calendar
✓ Audit Logs
```

The result should feel like a **real production education platform**, even though the initial deployment is a frontend-only prototype on Vercel.

---

# 73. Change Log

The prototype and this specification are updated together; each change to the product is recorded here.

| Date | Change | Spec |
|---|---|---|
| Sep 2026 | Mobile-responsive pages for every role | 69 |
| Sep 2026 | Recordings as thumbnails; LIVE indicators on subjects and sidebar; live-class alerts in app, on device and by email | 34.1, 30.2, 41 |
| Sep 2026 | Session and school switchers moved to the sidebar; quizzes grouped under Assessments | 6.5, 35 |
| Sep 2026 | New question types (multiple select, numeric, ordering, drag words, drag matching) and question import from CSV/Excel | 36.1, 37.1 |
| Sep 2026 | School branding (logo and colours); watch-only recordings and document download settings | 5.3 |
| Sep 2026 | Moodle-style sections with publish / draft / schedule; focused learning area; in-platform document viewer | 25, 30.1, 27.1 |
| Sep 2026 | Question and option shuffling; LaTeX and images in questions and options | 36.1 |
| Sep 2026 | Live class accountability reports (teacher delivery, student attendance by week/month/term/year, class report) | 40.1 |
| Sep 2026 | Student ID and 12-digit index number; numeric-only fields; vacation batches with close-out | sections 22.1–22.2, section 49.1.7 |
| Sep 2026 | Student ID format SCHOOLCODE-NNNN-YY; import header variants; live-class view modes; members panel on phones | 22.1, 23, 32 |
| Sep 2026 | Host controls: mute one/all (with "mute me too"), video and unmute permissions, remove until let back in | section 32 Classroom Management |
| Sep 2026 | Teacher's stage (whiteboard, presentation, screen share) shared live with students; whiteboard pages saved to the course | 32 |
| Sep 2026 | Pause for a break, end and continue later (Part 2); breakout rooms | 32 |
| Sep 2026 | Whiteboard: ask one student to answer, shapes, text, graph plotter | 32 |
| Sep 2026 | Whiteboard: LaTeX equations and formulas (maths, physics, chemistry) | 32 |
| Sep 2026 | All files (lessons, submissions, attachments) open in the in-app viewer; new tab / download are optional | 27.1 |
| Sep 2026 | School category (Basic / JHS / SHS / TVET…) and public/private type; bulk upload per category and type; "GES EMIS code" naming | 5, 5.1 |
| Sep 2026 | Vacation registration: distinct "I'm new" / "I have an account" paths; current school level and school picker, with "contact support" when a school isn't listed | 49.1.4 |
| Sep 2026 | Platform username for every user (integration key), WAEC-prefixed school usernames for students, staff ID for teachers; sign in with any of them | 10.1 |
| Sep 2026 | Screen sharing carries the shared screen's sound (video playback), with a "Sharing sound" meter and browser guidance | 32.1 |
| Sep 2026 | Submitted assignment files are kept with the submission and open for the teacher when grading | 27.1 |
| Sep 2026 | School administrators sign in only with the school's WAEC or GES EMIS code (email until the school has one) | 10.1 |
| Sep 2026 | Schedule live class: description, start and end times with length shortcuts, wider dialog | 33.1 |
| Sep 2026 | Student usernames include the admission year (WAECCODE-NNNN-YY) and match the Student ID; usernames shown under student names everywhere | 10.1 |
| Sep 2026 | Live class reactions shown in a small corner tray grouped by emoji, instead of floating over the lesson | 32 |
| Sep 2026 | SCORM conformance: import and play SCORM 1.2 / 2004 packages with the full run-time API, learner results, and course export as SCORM | 26.2 |
| Sep 2026 | SCORM: scores count in the gradebook (best score), quizzes export as self-marking SCOs with interactions, SCORM 2004 navigation requests | 26.2 |
| Sep 2026 | SCORM export restricted to the Super Administrator (`scorm.export` permission); export from Content → Courses | 10, 26.2 |
| Sep 2026 | Sidebar shows only the active session; sessions are set and switched on the Academic Sessions page (teachers and students get a view-only page) | 6.5 |
| Sep 2026 | Whiteboard as a flip chart: page thumbnails, new / duplicate / move / delete pages, pin a page for students and write on other pages privately until shown | 32 |
| Sep 2026 | Screen sharing on phones: clear explanation and alternatives (mobile browsers don't allow it) | 32.1 |
| Sep 2026 | Save flip charts for reuse: save / save changes / save as new, open a saved flip chart (added privately or replacing the board), add pages to the course any time, download as PDF, save when ending class; Flip charts library for teachers | 32 |
| Sep 2026 | Annotate PDFs and pictures on the whiteboard: upload or pick a course PDF, choose pages, split portrait pages into halves, private until shown; highlighter; eraser never removes the document; annotated pages saved, added to the course and exported | 32 |
| Sep 2026 | Presenting fixes: the Whiteboard button only shows/hides the board (easel icon, "Board & PDFs" / "Hide board"); Pointer and Laser pointer tools; PDFs open with the pointer; tapping the pen again stops drawing without closing the presentation; hiding the board returns to the presentation or screen share | 32 |
| Sep 2026 | Class recordings are watch-only for teachers unless an administrator allows downloading — for all teachers (Settings → Content protection) or per teacher (teacher profile); new "Download class recordings" permission | 5.3, 34.2, 10 |
| Sep 2026 | Permissions enforced everywhere: removing a permission hides the page from the menu, blocks it by address, and removes the matching buttons — for teachers and students too (they previously bypassed checks); role changes and disabled accounts take effect in already-open sessions without reloading | 9.1 |
| Sep 2026 | Phones and tablets detected by device (not just the browser API), explanation shown as a dialog with Present / Whiteboard shortcuts; clearer errors on computers | 32.1 |
| Sep 2026 | Live class lists: status follows the clock (Due now / Not held) and the teacher can start a due class from the list | 33.1 |
| Sep 2026 | Present: pick a course lesson, course document or PDF/picture from the computer; presented on the board with pen, highlighter, laser pointer and zoom for everyone | 32.2 |
| Sep 2026 | Classroom full screen covers the whole page, so Pause, PDF, Flip chart, "Who can draw" and breakout menus work in full screen | 32.2 |
| Sep 2026 | Brought the presenting, recordings and permissions changes up to date with the latest main: the teacher and student Academic Sessions pages now need `academic_sessions.view`; the Present picker, laser pointer and zoom work with the Pointer/Pen toggle | 9.1, 32.2 |
| Sep 2026 | Learning outcomes and learning indicators per lesson (staff only, never shown to students); School Admin and Super Admin report on which teachers have written them | 25.2 |
| Sep 2026 | Live attendance keeps every stretch when a student leaves and rejoins (first join, last leave, time in the room, lateness on first join) | 40 |
| Sep 2026 | Classes end by themselves at their planned end; students stay in class if the teacher's connection drops; only the subject teacher is ever host | 33.1 |
| Sep 2026 | One session per person: joining from another device or browser warns first, then closes the older session | 33.1 |
| Sep 2026 | Teacher camera background in live classes: blur, preset pictures or their own picture, from the class toolbar or the lobby | 32 |
| Sep 2026 | Database schema: `database/schema.sql` and `database/README.md` (one shared database, school and session on every record, sign-in uniqueness, SCORM, attendance stretches, Vacation Classes payments) | 58, 58.1 |
| Sep 2026 | SCORM packages are added by the Super Administrator only (`scorm.upload`), from Content → Courses → Add SCORM; teachers no longer see SCORM when adding content | 10, 26, 26.2 |
| Sep 2026 | Katon360 Classroom Open recommendations: dashboard card and Explore Beyond Class page with subject-matched courses from the separate MOOC platform, reasons, interests and hidden subjects, and a Super Admin switch; only subject codes and level are shared | 49.2, 58, 58.1 |
| Sep 2026 | Katon360 Classroom Open (the MOOC platform) specified separately in `mooc/`, with its own database schema; this spec links to it | 49.2 |
| Sep 2026 | Katon360 Classroom Open recommendation links open the Open prototype in development (`NEXT_PUBLIC_MOOC_URL` for hosted copies) | 49.2 |
| Sep 2026 | Vacation Classes: guardian SMS alerts when a student hasn't joined a live class in time or leaves early, with settings and a log in Vacation Classes → Guardian Alerts | 49.1.8, 58.1 |
| Sep 2026 | Class library: the Super Administrator publishes learning materials by subject and level (Content → Learning Materials); every class at that level taking the subject sees them in its course after the teacher's sections, counting towards progress | 25.3, 10, 51, 58, 58.1 |
| Sep 2026 | Teachers and students no longer get the Academic Sessions page by default: the menu entry, the sidebar badge's link and the page all need `academic_sessions.view`, which administrators grant per role | 6.5, 10 |
| Sep 2026 | Interface language switch (English, French, Portuguese, Spanish) in every header; everything the platform writes is translated, user content is not; choice kept per browser and on the account in production (`users.locale`) | 50.2, 58.1 |
| Sep 2026 | Parents and guardians: a Parent portal to follow each child's progress, grades, work and live-class attendance; parent access switched on per school by the Super Administrator at onboarding (default on for Basic and JHS); school administrators link parents to students. The workspace switcher shows only for people who teach or study in both their school and Vacation Classes | 22.3, 49.1.1, 58.1 |
| Oct 2026 | Closed academic sessions are read-only for everyone, administrators included: no grading, attendance corrections or edits; students can look back but nothing is recorded; closed forums are read-only; a closed session can't be reopened (Set active only for upcoming sessions); a running class still finishes with its attendance and recording | 6.5 |
| Oct 2026 | Database ready for more than one country: countries with their own region and district names; each school has a country, time zone, currency and language; WAEC and GES EMIS codes kept as typed school codes (sign-in and username rules unchanged); money in whole minor units with its currency | 58.1 |
| Oct 2026 | Production backend: built in the cpback repository (see its `BACKEND_PLAN.md`); no tconsole link; LiveKit chosen for live video | 66 |
| Oct 2026 | Katon360 Classroom Open moved to its own repository, **cpopen** (it was in `mooc/`). The recommendation link is unchanged | 49.2 |
| Oct 2026 | Super Administrator imports from CSV or Excel (Import Data), country first: students and teachers into a school of that country, programmes and subjects into that country's catalogue | 23.1 |
| Oct 2026 | One programme and subject catalogue per country; schools choose only from their own country's, and codes are unique within a country | 17.1, 58.1 |
| Oct 2026 | Countries: Global and Country analytics above national; regions and districts named per country (State / LGA in Nigeria); country on the Add School wizard, school form and school import; Countries card and students-by-country chart on the dashboard; demo countries Nigeria and Côte d'Ivoire | 4, 4.1, 12, 43.1, 44, 58.1 |
| Oct 2026 | Side menus sorted A–Z in every portal, in the language on screen (Dashboard first) | 50.1 |
| Oct 2026 | Login and password pages fit phone screens (no sideways scroll). Open recommendations: no link to a missing Open site when none is connected; introduction videos play inside Katon360 Classroom; YouTube and Vimeo lessons play in-app (referrer fix for YouTube error 153) | 10.1, 27, 49.2 |
| Oct 2026 | Parent portal and the school's Parents & Guardians list fit phone screens: no sideways scrolling, tables become one row per item on phones | 22.3 |
| Oct 2026 | Interactive video: timestamped questions (multiple choice, true/false, multiple select, poll, short answer) on uploaded and YouTube video lessons; editor with draggable timeline markers, preview, drafts and versions; student player with required questions, gentle anti-skipping, retries, feedback and resume; teacher Results with per-question performance, common wrong answers, struggling students and short-answer review; suggested questions from the transcript, always reviewed by the teacher; learning events for later mastery tracking; SCORM export includes the questions as a quiz after the video | 26, 26.2, 26.3, 58.1 |
| Oct 2026 | Interactive video works with Vimeo videos too (Vimeo Player SDK behind the same player layer) | 26.3 |
| Oct 2026 | Content types: PDF, E-book, Presentation and File merged into one **Document** type, labelled from the file (PDF, Slides, Word document, Spreadsheet, Image); uploads limited to formats the viewer can show. Also in the class library | 25.2, 25.3, 26, 58.1 |
| Oct 2026 | Fix: YouTube video lessons added by teachers showed YouTube error 153 (the embed address lost its provider, so no referrer was sent); any YouTube link form now plays (watch, youtu.be, Shorts, embed, with start time) | 27 |
| Oct 2026 | Promotion, repeating and graduation. Each school has ordered class levels with a final year (School Settings → Class levels), and the class form uses them. **Academic → Promotion & Graduation** moves students into the new year: classes are matched one level up by programme and stream (2A1 → 3A1); each student is promoted, repeats, graduates or leaves; new classes and subject registrations are created; it can be undone until the new session starts. A final-year class can graduate early. Graduates keep read-only alumni access for a chosen time, opening on their last session, with their parents following them until it ends. Within a year, Copy structure can carry students forward. Students have a Class history. Schools progress by class or by student (universities and colleges), set by the Super Administrator; schools that progress by student get course registrations from their records system instead | 5, 6.6, 18, 22.4, 58.1 |
| Oct 2026 | Live class: **Play video** — the teacher pastes a YouTube, Vimeo or video-file link (or picks a course video) in a pop-up and it starts playing on every screen, in step with the teacher's play, pause and seek, with its own sound and no screen share; late joiners start where the class is; students control only their volume. Whiteboard: **pictures** (upload, paste or drag in; they sit under the writing), a **Select** tool to move any item, resize pictures and graphs, edit text in place and delete items, and tapping existing text with the text tool edits it | 32, 32.1, 32.2, 32.3, 58.1 |
| Dec 2026 | **Renamed** from ClassProject to **Katon360 Classroom**, in the interface, documents and sister repositories. `katon360classroom.com` stands in for the domain until one is confirmed | all |
| Dec 2026 | Student details by level: Basic and JHS pupils no longer need a BECE index number, universities and colleges use their own student numbers, and imports without an index number flag possible duplicates by name, date of birth and guardian phone. Dates read day first | 22.1, 23.2 |
| Dec 2026 | First sign-in without email: no more made-up addresses; printable sign-in slips with a one-time code and QR code, an optional text to the guardian, and an activation page where the student chooses a password | 10.1, 58.1 |
| Dec 2026 | **Mozambique** added: 11 provinces, 154 districts and Maputo City's 7 municipal districts, sample schools, one school code per school, calendar-year school years. Add School asks for the country first and the codes, places and school year follow it | 4, 4.1, 5, 5.1, 5.2, 6.2, 10.1, 22.1, 58.1 |
| Dec 2026 | Katon brand: Poppins, Katon blue and navy, the dotted ring symbol and new app icons, all in flat colours | 2.1, 5.3 |
| Dec 2026 | The school's name moved to the top bar and the workspace switcher to the profile menu; the sidebar shows the Katon360 Classroom logo | 6.5, 49.1.1, 50.1 |
| Dec 2026 | Add School starts with the location, country first. Schools can run **several categories**, with class levels, final years and student details to match. Short names up to 15 characters. Each country's own name for its school code; WAEC codes only in WAEC countries, required only where the exams are sat. Phone numbers take the country's dialling code | 4.1, 5, 5.1, 5.2, 10.1, 22.1, 22.3, 22.4, 58.1, 61 |
| Dec 2026 | The Super Administrator's menu has a fixed order; only the closest link is highlighted | 50.1, 51 |
| Dec 2026 | The Katon Classroom logo from classroom.katon360eduapps.com replaces the dotted ring, with new browser and app icons | 2.1 |
| Dec 2026 | Messages look and work like **Katon Chat**: presence, filters, rows with read ticks, formatting toolbar, Katon AI catch-up and message tidying, translation, reactions, replies, pins, mute and hide, Details (About, Pins, Files, Calls), staff audio calls. Parents can message their children's teachers, and parents and students can ask teachers for a meeting from their meeting hours | 22.3, 41.1, 41.2, 58.1 |
| Dec 2026 | Chat messages are bubbles: your own on the right, the other person's on the left, as in WhatsApp | 41.2 |
| Dec 2026 | Phones: the top bar shows the language as an icon and the school's name on up to two lines; Messages fill the screen, with the less-used chat and composer buttons under More and + | 6.5, 41.2 |
| Dec 2026 | Teachers mark uploaded PDFs and pictures on the document: numbered comments on a spot or an area, ticks and crosses; students see them once the work is graded | 37.2, 58.1 |
| Dec 2026 | Katon360 Classroom Open previews link to the lesson on Open (the video's own lesson, or the first lesson), not only the course; the login page's demo accounts are a collapsible section, closed until opened | 10.1, 49.2 |
| Dec 2026 | School code wording works for every country (ministry code, or WAEC code where the school has one), not only Ghana's WAEC and GES EMIS codes; switching to a school administrator from the account menu signs in with the school's code; the Katon Classroom emblem keeps its colours in dark mode and on dark backgrounds | 2.1, 10.1 |
| Dec 2026 | Teachers can reschedule or edit a live class until it starts (students are told the new time); the course's Live Classes tab no longer repeats the Schedule live class button | 33.1 |
| Dec 2026 | The Katon Classroom logo sits on a white plate everywhere so it shows on dark backgrounds; one sidebar collapse button (top bar) instead of two; hidden chats can be found and shown again from the chat list and from inside the chat | 2.1, 41.2, 50.1 |
| Dec 2026 | **Change class** during a session: the student's registrations follow the new class, work before the move stays with the old class, and work due before they joined isn't counted in the new one. **Transfers between schools**: the old school transfers the student out with a printable slip and one-time code (and an optional transcript); the new school admits them with the code and date of birth, keeping the same account and parents. Transferred records are read-only; a transfer can be cancelled until it is used | 9, 22.4, 22.5, 22.6, 58.1 |
| Dec 2026 | Learning Outcomes: selecting a teacher opens their lessons in a side panel; before, the list appeared below the table, out of sight, so the click seemed to do nothing | 25.2 |
| Dec 2026 | A school has **one final year**: its last level (the "Set as final year" switch is gone; move a level to the bottom to make it the final year). In **School Settings → School profile**, the school's official identity (country, region, district, name, short name, type, categories and codes) is read-only once filled in and changed only by the platform administrator; the school edits its contact details | 5, 5.3, 22.4.1, 58.1 |
| Dec 2026 | **Katon AI Tutor** for students: one chat per registered subject, from the student menu or a subject card; it knows the subject's lessons (SCORM packages included, read from their pages but never their answer data) and work. Hints only on open work, whose answers it is never given; full answers once work is closed or marked; quiz practice; off-topic questions turned away. Turned on per school by the Super Administrator. The prototype answers with an on-device stand-in, and no AI model is connected yet; the server engine is ready to plug in | 30.3, 58.1, 68 |
| Dec 2026 | **Country Administrators**: the platform administrator adds one or more per country; each sets up and looks after that country's schools (adds and imports them with their first administrator, edits official details, activates and suspends them, follows the country's analytics) from their own dashboard, and is refused other countries and platform-wide pages by menu and address | 9.2, 8, 58.1 |
| Dec 2026 | **Katon AI Tutor gets to know the student first**: before tutoring a subject it asks how they like things explained and what they want help with (once), and how they feel about the subject and what they find hard (per subject); it also shows what it will use from the platform (class, lessons finished, marks, questions missed, work due soon). It then opens the chat itself with where they stand and a first step, explains in their chosen style, and starts practice with what they got wrong. **About me** changes the answers; Start over keeps them | 30.3.1, 58.1 |
| Dec 2026 | **Vacation Classes run per country**: the Super Admin turns them on or off per country under Vacation Classes; each country gets its own workspace (batches, prices in its currency, coordinators, teachers), its own mobile money at payment, and a place on the public page with a country choice. Off hides it and stops new registrations; paid batches run on and nothing is deleted | 49.1.0, 49.1.4, 58.1 |
| Dec 2026 | **Shared live demo** (planned): one demo shared by everyone, kept on the API server, so people on different devices see each other's actions; it resets every day at 02:00 Ghana time, and the Super Administrator can reset it at any time | 65.1 |
| Dec 2026 | **Working version on the platform's server**: the same product, from the same code, also runs at classroom.techmawu.com with its own data, alongside the public demo on Vercel; every change reaches both | 65.2 |
| Dec 2026 | **Vacation Classes bulk registration** (planned): upload a list of students, see the amount worked out per student and in total, and pay for the whole group at once; one receipt, sign-in slips for new students, and groups shown to coordinators | 49.1.4.1, 58, 58.1 |
| Dec 2026 | **Two-step sign-in, password resets and invitations; undo a wrong activation**: the Super Administrator and Country Administrators must use an authenticator app after their password (optional for everyone else, with recovery codes); forgotten-password links and invitation emails; the Super Administrator can undo making a session active for 24 hours if nothing has been recorded in it yet. The database gains each school's place, the mobile app's sign-in tokens, a username counter and audit details | 6.5, 10.1, 58.1 |
| Dec 2026 | **First parts of the working version on real data**: real sign-in with two-step sign-in (set-up page, recovery codes), password reset and invitation pages, and the Super Administrator's school list, Add School and school page; pages not yet on real data show a notice instead of demo data, and the menu lists only the open pages. The public demo is unchanged | 10.1, 65.2.1 |
| Dec 2026 | **A school's academic pages on real data**: academic sessions, programmes, subjects, classes and each class's students, sign-in slips for a class, and a student's first sign-in with a slip. The public demo is unchanged | 6, 10.1, 17–21, 65.2.1 |
| Dec 2026 | **A school's people on real data**: teachers, students, importing students with progress, parents, school usernames, sending a sign-in email again, and a school completing its own profile and class levels. Forms with a password or code are posted, so a password never ends up in the page address, in the demo too. The public demo is otherwise unchanged | 5.2, 10.1, 20, 22, 23, 65.2.1 |
| Dec 2026 | **The Super Administrator's remaining set-up pages on real data**: importing schools, the programme and subject catalogue with schools' requests, importing programmes, subjects, teachers and students, opening a school's workspace, and undoing a session's activation. The public demo is unchanged | 5.1, 6.5, 17, 23, 65.2.1 |
| Dec 2026 | **Every region and district of every country**: Ghana's 261 districts (54 before), Nigeria's 37 states and 774 LGAs and Côte d'Ivoire's 33 regions and 111 departments (samples before), on real data as well as in the demo; Côte d'Ivoire uses its regions instead of the larger districts. More spellings are recognised in imports. Analytics leave out places without a school | 4.1, 43.1, 65.2.1 |
| Dec 2026 | **Courses and their content on real data**: the school's course list, a course's sections and content (adding, editing, ordering, moving, publishing, scheduling and deleting, and what sections are called), uploading documents with progress, lesson pages with their learning outcomes, the Learning Outcomes report, and a teacher's My Subjects and Content pages. A course page shows its content alone until assessments, grades, live classes and analytics move across; students' learning pages come next. The public demo is unchanged | 25, 25.2, 26, 29, 65.2.1 |
| Dec 2026 | **Students' learning pages and progress on real data**: My Subjects and Learning with each subject's progress, the learning area's course page and content pages, and lesson progress. Reading a document or opening a link completes it; text lessons and videos complete with Mark as complete (or when a video ends); a video with questions completes only through its questions. Teachers and school staff open the same pages as a preview that records nothing, and a closed session records nothing. The course page shows its content alone until assessments, recordings, grades and announcements move across; the class library and interactive videos follow in later steps. The public demo is unchanged | 6.5, 25, 26.3, 57 |
| Dec 2026 | **Formal typefaces**: Source Serif 4 headings and Source Sans 3 text replace Poppins, here and in Katon360 Classroom Open | 2.1 |
| Dec 2026 | **The class library on real data**: the Super Administrator's Learning Materials page (topics and materials by subject and level, with who it reaches, ordering, show or hide, document uploads with progress, and what's in the library), the library after the teacher's sections in students' courses, counting towards progress, and the note in the course workspace's Content tab with Preview as a student. The public demo is unchanged | 10, 25.3 |
| Dec 2026 | **Interactive video on real data**: the player (questions at their moments, no skipping past required ones, answers scored by the platform, progress saved as students watch, and the lesson completing once enough is watched and the required questions are answered), the teacher's editor (drafts, versions, publishing, discarding and withdrawing), and Results with short answers to review. On real data the editor keeps the video's real length once it loads. Suggested questions need a video transcript, which videos on real data don't have yet, so the button stays off there. The public demo is unchanged | 26.3 |
| Dec 2026 | **Class Materials**: school administrators give chosen classes videos, documents and links; country administrators do the same for classes in many of the country's schools at once. Students and teachers see them on a Class Materials page, and in the subject's course when a subject is chosen. A country administrator deletes only what the country added; a school deletes its own and can remove a country material from its classes. New permission `class_materials.manage`. Corrects section 25.3: country administrators don't keep the class library | 9.2, 10, 25.3, 25.4 |
| Dec 2026 | **SCORM on real data**: the Super Administrator adds SCORM 1.2 and 2004 packages (from Content → Courses, choosing the school first, or from a course's page); the server checks the manifest, unpacks the package in the background and serves it to the player; learners' progress, scores and resume data are saved on the server with the status rules of each version, and the item completes when every lesson is done; teachers see Learner results. A package can't be replaced: a newer version is added as a new item. On real data, Export SCORM stays hidden until the server builds exports, and the gradebook switch is saved but grades reach the gradebook only once the gradebook runs on real data. The public demo is unchanged | 26.2 |
| Dec 2026 | **SCORM export on real data**: Export SCORM is back on the course page and in Super Admin → Content → Courses. The server builds the SCORM 1.2 or 2004 package in the background (sections as groups, lessons as pages, documents and uploaded videos inside the package, imported packages carried over, interactive video questions as self-marking quizzes) and the page downloads it when it's ready; every export is in the audit log. Quizzes and assessments join the export once assessments run on real data | 26.2 |
| Dec 2026 | **Assessments on real data, staff side**: teachers build, save, publish and close assignments, quizzes and assessments, with pictures kept on the server; the Assessments pages for teachers and administrators, the assessment's page (submissions, not submitted, questions, results export) and the course's Assessments tab run on the server. An assessment can't be edited once work is handed in. Students taking assessments, grading and the gradebook follow; until then students on real data don't see assessments. The public demo is unchanged | 35, 36.2 |
| Dec 2026 | **Students take assessments on real data**: the Assignments and Quizzes pages, the course's Assessments tab in the learning area, and taking an assessment run on the server. Each student's copy comes without its answers; the platform keeps the timed quiz clock, marks objective questions when the work arrives and takes files (PDF, .docx, PNG or JPEG). Correct answers are shown once the work is graded and the assessment is over, in the demo too. Teachers marking written work and files on real data comes next | 36.3, 37 |
| Dec 2026 | **Teachers mark work on real data**: from the assessment's Submissions tab a teacher opens a student's answers, typed work and file, marks on the PDF or picture (saved a moment after each change), and saves the score and feedback; every grade is in the audit log. The student sees the score, feedback and marks on their work once it's graded | 37.2 |
| Dec 2026 | **Gradebook on real data**: the teacher's Gradebook, the school's Grades page, a course's Grades tab and the student's Grades page run on the server. Scores typed into the gradebook are saved and audited; clearing a typed score removes it; students who moved class keep their earlier marks, read-only; Excel and CSV exports are recorded in the audit log. | 38.1, 39 |
| Dec 2026 | **SCORM grades and quizzes in exports on real data**: a package that counts in the gradebook gets its grade item on the server, keeps each student's best package score there, and follows its lesson's name and visibility; switching it off or deleting the lesson removes the grade item. A course's published and closed assessments with questions now travel in its SCORM export as self-marking quizzes, pictures included, in a last "Assessments" group. | 26.2, 38.1 |
| Dec 2026 | **Grading schemes**: grades are shown in each country's scheme (Ghana: WAEC A1 to F9; Mozambique: marks out of 20, passing from 10; others WAEC until set), set by the Super Administrator or the country administrator under Academic → Grading Schemes. A school administrator can give their school its own bands or scale in School Settings. New permission *Set grading bands*; new tables `grading_schemes` and `grading_bands`. | 38.2 |
| Dec 2026 | **Dashboards on real data**: the Super Administrator's, a Country Administrator's, the school's, a teacher's and a student's dashboards run on the server with real figures. Active users are counted once a day per person (and once a month for the monthly figure) from their first visit of the day, so the activity charts start from the day this went live. Cards for what isn't on the server yet (live classes, attendance, announcements, forums, recordings, Open recommendations) are left out there rather than shown with sample figures; a school with no academic session yet is told to add one. The parent dashboard follows with the parent portal. | 9.2, 12, 14, 28, 30 |
| Dec 2026 | **Names in three parts**: every form that asks for a person's name (users, students, teachers, school administrators, parents, the Super Administrator, vacation sign-up, the profile page) asks for **first name**, **middle name** (optional) and **last name**. The full name is only shown, joined from the parts; a teacher's shown name adds the title. Student and teacher imports take an optional `middle_name` column. Names already saved were split on the first and last word, with anything between becoming the middle name. | 10.1, 11, 23.1 |
| Dec 2026 | **Notifications on real data**: the bell and the Notifications page run on the server for everyone. Each notification arrives in the reader's language, with dates and times in their timezone (their own, else their school's). Students hear when work is published, when new course material appears, when their work is graded and when they change class; whoever keeps a country's catalogue hears about requests, and the school administrator who asked hears the answer. The bell checks for new ones every minute until live delivery arrives. The **Email Outbox** shows every email the platform sends with its status (sent, waiting to send, not sent and why), including invitations and password links, whose link is blanked out there. | 9.2, 41 |
| Dec 2026 | **Users, roles and the audit log on real data**: All Users, School Administrators, Country Administrators, Roles, Permissions and Role Assignments run on the server, a page of 50 at a time, searched, filtered and sorted there. Students, teachers and parents keep their role and school on these pages, because those follow their records; they are added on their school's pages. A **Country Administrator** sees and adds **school administrators only**, at their own country's schools; All Users, Roles, Permissions, Role Assignments and Country Administrators stay closed to them, from the menu and by address. The **Audit Logs** (the platform's and a school's) are read from the server newest first, 50 at a time with Show more, filtered by category, time and school; the export takes the entries shown. Page actions sit on their own row under every page heading. | 9.2, 50 |
| Dec 2026 | **Platform Settings on real data**: the platform administrator reads and saves Platform Settings on the server; Country Administrators and school staff can't open them. Only changed settings are saved, and the audit log records each one with its old and new value. A new upload limit applies to the next upload. Every signed-in page gets the platform's name, support email, upload limit and maintenance flag with the account. **Maintenance mode** now shows a banner, "The platform is being worked on. Some things may not work for a while.", to everyone except platform staff and school administrators. The Reset demo data card shows only in the demo. | 4, 9.2 |
| Dec 2026 | **Academic Structure, Assessments and Learning Outcomes across schools on real data**: the Super Administrator's three read-only pages load from the server 50 rows at a time. Searching, filtering by school and sorting happen on the server, so the pages still work with thousands of schools. **Academic Structure** lists sessions, programmes, classes and subjects, with student and enrolment counts and an "Active session only" filter. **Assessments** has the list, the results (average, highest, lowest and pass rate as percentages of the marks, with 50% as a pass) and the reports. The reports name at most the best 100 subjects and schools by average, and say how many schools there are in all. **Learning Outcomes** first lists schools with their active session and totals, least done first; selecting a school shows its teachers, and then a teacher's lessons. | 11, 25.2, 35 |
| Dec 2026 | **Text messages on real data, with an SMS partner per country**: the platform administrator picks each country's SMS partner in Platform Settings → Text messages (SMS), because a partner such as Arkesel serves some countries and not others. Each partner keeps its own sender ID and keys; keys are write-only and shown by their last four characters, and a test text checks them. A country with no partner, or with its partner turned off, keeps its texts in the SMS log as not sent, with the reason. **Sign-in codes can be texted to guardians** when slips are issued on the server, in the country's language, with the code hidden in the log. A new **SMS Log** page under System lists every text, its school, status and reason, filtered by status and kind; only the platform administrator opens it. Delivery reports are checked every five minutes. | 10.1, 49.1.8, 58 |
| Dec 2026 | **Push notifications on real data**: on the server, each notification in a person's bell also goes as a push notification to every phone or computer where they turned on Device notifications in Preferences, even with Katon360 Classroom closed, in their language. **Preferences now runs on the server**: Email alerts are saved to the account; Device notifications registers this browser, and Send a test reports how many devices got it. Signing out removes the browser. A new **Push Log** under System lists every push per device with its status. Push uses the browser makers' push services, which are the same in every country. | 41, 64 |
| Dec 2026 | **Messages on real data**: chats, replies, reactions, pins, files, read ticks, mute and hide run on the platform's server. Chats and the open chat are read again every few seconds, and the top bar's message icon shows the unread count. Presence, calls and meetings come with live connections. Platform staff can message school administrators in their countries. Writing in a chat marks what came before as read | 41.2 |
| Dec 2026 | **Meetings on real data**: asking for a meeting, the free times from a member of staff's meeting hours, accepting, declining, suggesting another time and cancelling run on the platform's server, which checks clashes and tells the other person. Joining an online meeting waits for live connections | 41.2.4 |
| Dec 2026 | **Forums on real data**: class and subject forums, threads, replies, accepted answers, pin, lock, delete and unread threads run on the platform's server for the students registered for each course, its teacher and school staff. A reply tells whoever started the thread. The teacher's dashboard shows Forum activity | 41.3, 41.3.1 |
| Dec 2026 | **School branding on the server and on printed documents**: the logo, colours, the head's name, title and signature, and the school stamp are kept on the platform's server. Every printed document carries the school's letterhead, and report cards and certificates also the signature, stamp and a QR check code | 5.3 |
| Dec 2026 | **Report cards**: a terminal report per student per session, with class and exam scores (class share set by the school, 30 by default), grade, remark, teacher's comment, optional positions, attendance, conduct and remarks. Published cards are frozen and can be withdrawn with a reason. New permission *Prepare and publish report cards*; new tables `report_cards`, `report_card_subjects`, `report_card_withdrawals` and `school_document_settings` | 38.3 |
| Dec 2026 | **Certificates and document checks**: course completion, final-year completion, awards and Vacation Classes certificates; a public check page for the QR code on every report card and certificate. New permission *Give and withdraw certificates*; new table `certificates` | 38.4, 38.5 |
| Dec 2026 | **Announcements, school events and the account language on the server**: course announcements (from the course's teacher) and school announcements (to everyone at the school), with an optional email; the Announcements page and the latest three on dashboards; school events, holidays and examinations added to the calendar by staff; the calendar read from the server (session dates, school events, deadlines); the interface language saved on the account. New permissions *Post school-wide announcements* and *Add and change school events*; new tables `announcements` and `school_events` | 41.4, 42.1, 42.2, 50.2 |
| Dec 2026 | **Live classes on the server**: scheduling, changing and cancelling; starting from 15 minutes before; breaks; ending by hand, by "continue later" (Part n) or on time by a server job; the waiting room, removal and the host's video and microphone controls; LiveKit tokens by role (host, member, observer); attendance from the video room's join and leave events, with present, late and absent; live classes on the calendar and each course's Live classes tab. Uses the existing tables `live_sessions`, `live_session_pauses`, `live_session_removals`, `attendance_records` and `attendance_segments` | 33.1, 42 |
| Dec 2026 | **The live classroom's video on LiveKit**: camera and microphone choice in the lobby; Speaker and Gallery views with pinning; mute, video, the teacher's screen share with sound; raise hand, reactions, chat and announcements; picture-in-picture and fullscreen; the teacher mutes, lowers hands and removes people from People; one session per person; the class keeps running without video | 33.1 |
| Dec 2026 | **Live class recordings and accountability reports on the server**: classes recorded through LiveKit into file storage, a recordings library and player with signed, time-limited playback and the download rules of 34.2, a retention clean-up; teachers' delivery, students' attendance and each class's report, for a week, month, term or semester, or year | 31, 34, 40.1 |
| Dec 2026 | **The classroom's stage on the server's video room**: whiteboard and flip-chart pages, presenting, a video for everyone, polls and breakout rooms (groups hear only themselves; rounds kept for the class report) | 31, 32, 40.1 |
| Dec 2026 | **Whiteboards, flip charts, files and camera backgrounds on the server**: the board (and each breakout group's) saved to the course at the end of class, saved flip charts with their pictures (library and the whiteboard's Flip chart menu), files shared in class through a Files panel, and the teacher's camera background on the video room | 31, 32 |
| 20 Dec 2026 | **Live classroom tried against a real LiveKit server**: joining, video and sound, the waiting room, the whiteboard, presenting a course document, a shared video, polls, breakout rooms, files, the teacher's camera background, saving the board to the course, and attendance from the video room. Presenting a course document now opens the file from its short-lived address so the board can draw it. | 32.2 |
| 20 Dec 2026 | **Guardian SMS alerts for Vacation Classes live sessions, on the server**: a parent is texted when their child hasn't joined a class that has started, and when the child leaves before the end and doesn't come back. At most one text of each kind per student per class. The waiting room counts as joined; nothing is sent during a break, after the class ends, or for a student the teacher removed. Texts go through the country's SMS partner. Uses the existing `sms_outbox` unique key and the school's Guardian Alerts switches. | 49.1.8 |
| 20 Dec 2026 | **Vacation Classes country switch on the server**: the Super Administrator turns Vacation Classes on or off per country on the Vacation Classes page. The first time a country is turned on, its own workspace and current academic year are created. Turning it off hides the country and keeps the workspace and its records. Country administrators cannot use the switch. | 49.1.0 |
| 20 Dec 2026 | **Vacation refunds, personal join codes, and KTNC platform usernames** (planned): a paid student who is granted a refund is taken out of the vacation class. After payment the student is placed in a class automatically when a place is free; otherwise they join with a code that belongs to them alone. New platform usernames start with KTNC, from Katon360 Classroom; usernames already issued with `cp` keep working. | 10.1, 49.1.4, 49.1.4.2, 49.1.4.3, 58.1 |
| 20 Dec 2026 | **Dashboards after sign-in on real data**: the Super Administrator, a Country Administrator and a School Administrator open their dashboards after signing in, as in the demo. | 12, 14, 65.2.1 |
| 20 Dec 2026 | **Vacation Classes batches on the server**: the coordinator sets up a batch, copies classes and subjects from an earlier one, and closes a batch. Closing never deletes records. Prices, bundles, registrations and payments come later. | 49.1.7, 65.2.1 |
| 20 Dec 2026 | **Vacation Classes prices and bundles on the server**: the coordinator sets subject fees and the levels each subject is offered to, and creates or edits bundles. Setting up a batch can copy prices and bundles with the classes and subjects. A closed batch stays read-only. Registrations and payments come later. | 49.1.3, 49.1.7, 65.2.1 |
| 20 Dec 2026 | **Vacation Classes registration and payment on the server**: a student registers on the public pages, pays, and is placed in the chosen class when a place is free, or given a personal join code. New accounts get a KTNC username. The coordinator records cash, cancels unpaid registrations, issues a new join code, and grants or refuses a refund; a granted refund takes the student out of the class. Closing a batch cancels unpaid registrations. A test payment is confirmed at once. Teacher matching and bulk registration come later. The public demo is unchanged, except that new demo accounts are given KTNC usernames. | 10.1, 49.1.4, 49.1.4.2, 49.1.4.3, 49.1.6, 65.2.1 |
| 20 Dec 2026 | **School settings, profiles, Vacation Classes portal and incentives**: the head who signs documents is chosen from the staff list; the head can sign digitally and the drawing is saved as the signature. School Settings shows only this school's categories. Everyone can upload a profile photo and open a dedicated profile page. Vacation Classes coordinators use a Vacation Classes portal, separate from School Administration. Incentives such as free internet data are tracked per paid student until issued. The demo school used in examples is **KATON School**. | 5.3, 49.1.6, 52, 58.1 |
| 21 Dec 2026 | **Paystack payments, switchable portals, and forum threads**: Ghana Vacation Classes payments go through Paystack. Sao Pay Ghana, and any later portal, can be switched on from the server setting. A forum thread shows the opening post and its replies joined by a vertical line. | 41.3, 49.1.0, 49.1.4 |
| 21 Dec 2026 | **Vacation Classes bulk registration on the server**: a parent, sponsor or school administrator uploads a list, sees the amount per student and in total, and pays once for the group. Problem rows are left out. A group can be paid later or cancelled. After payment the payer gets one receipt and sign-in slips for new students. Coordinators see groups on Registrations & Payments. The public demo is unchanged. Teacher matching comes later. | 49.1.4.1, 49.1.6, 65.2.1 |
| 21 Dec 2026 | **Vacation Classes teacher matching on the server**: the coordinator links a teacher from a school in the same country, assigns teachers by hand or with Auto-match, and sees suggestions ranked by specialisation and load. A closed batch stays read-only. The public demo is unchanged. | 49.1.5, 49.1.6, 65.2.1 |
| 21 Dec 2026 | **Vacation Classes overview and guardian alerts on the server**: the coordinator sees registrations, payments and teaching on the Overview, and sets when guardians are texted. The public demo is unchanged. | 49.1.6, 49.1.8, 65.2.1 |
| 21 Dec 2026 | **The parent portal on the server**: a parent opens Dashboard and My Children for the children the school has linked, with progress, grades, work, live-class attendance and recent activity. Parent access must be on. The public demo is unchanged. | 22.3, 65.2.1 |
| 21 Dec 2026 | **Analytics keep daily totals** per school and per course, so school, teacher and platform analytics can be read without scanning every lesson and submission. | 43–49, 58.1 |
| 21 Dec 2026 | **Analytics on the server**: school, teacher and platform analytics (global, country, region, district and school) read those daily totals. A Country Administrator sees only their country. The public demo is unchanged. | 43–49, 65.2.1 |
| 21 Dec 2026 | **Mobile sync records**: each school keeps a counter and a log of changes a student can download (courses, lessons, progress, work, live classes and notifications), including a tombstone when a record is deleted. | 58.1 |
| 21 Dec 2026 | **Phone push tokens**: a phone can register an FCM token on the same devices list as a browser. Until the mobile app is finished, the server can keep those pushes without calling Google. | 41, 58.1 |
| 21 Dec 2026 | **Working version pages brought up to date**: the working version keeps server data for the parts that have moved. Analytics, catalogue notifications, sign-in-slip texts, student and teacher pages, and Vacation Classes teacher matching are described as they now run on the server. Transfers, promotion, Katon AI Tutor and Open recommendations still wait. | 65.2, 65.2.1 |
| 21 Dec 2026 | **Promotion and graduation on the server**: Academic → Promotion & Graduation moves students into the new year, a final-year class can graduate early, and Reinstate undoes a graduation or a leaving. Graduates get their final-year certificate. The public demo is unchanged. Transfers, Katon AI Tutor and Open recommendations still wait. | 22.4, 65.2.1 |
| 21 Dec 2026 | **Vacation Classes Paystack test payment**: with Paystack test keys on the working version, a Ghana Mobile Money payment confirmed a registration and placed the student. The public demo still confirms a test payment at once. | 49.1.0, 49.1.4, 65.2.1 |
| 21 Dec 2026 | **Transfers between schools on the server**: Transfer out, the slip and one-time code, New code, Cancel transfer, and Admit transfer student run on the working version. The public demo is unchanged. Katon AI Tutor and Open recommendations still wait. | 22.6, 65.2.1 |
| 21 Dec 2026 | **Katon AI Tutor and Open recommendations on the server**: a student asks the tutor about each registered subject, answers the questions before the first chat, and starts over. The tutor is given no answers to work that is still open. Explore Beyond Class and the dashboard card show Open courses matched to the student's subjects and interests. The public demo is unchanged. | 30.3, 30.3.1, 49.2, 65.2.1 |
| 21 Dec 2026 | **The remaining school, teacher, student and platform live pages on the server**: Setup Guide, subject enrolments, class registers and attendance, a teacher's My Classes and Students, a student's My Classes, Academic Sessions for teachers and students, and the Super Administrator's Live Classroom. The public demo is unchanged. | 6.5, 31–40, 62, 65.2.1 |
| 21 Dec 2026 | **School Administrator teacher import**: Teachers → Import Teachers uploads a CSV or Excel file of teachers, with the same columns and checks as the Super Administrator's import. Each teacher is invited by email; blank staff IDs are generated. The public demo has the same page. | 23.2, 52, 65.2.1 |
| 21 Dec 2026 | **Teacher form and generated staff IDs**: the Add teacher Title field is narrower. A blank staff ID is generated with hyphens and no spaces (e.g. `KATON-STF-014`). Phone country codes are shown without a plus sign, including in the teacher import template. The Teachers list shows each teacher's phone with the country code and no plus sign. A number written that way (`233 24 555 0110`) is read as international, not local, when its code is a platform country's and the rest has that country's length, and it is saved with the plus. | 10.1, 23.1, 23.2 |
| 21 Dec 2026 | **Leaving a Vacation Classes workspace**: when the Super Administrator exits a vacation workspace, they return to the Vacation Classes page. The workspace is not treated as a missing school. | 49.1.0, 65.2.1 |
| 21 Dec 2026 | **Class sizes set by the platform administrator**: Platform Settings → Class sizes holds the largest class capacity for schools (200 at first) and for Vacation Classes (1,000 at first), instead of a fixed 200. The class form and the server check the workspace's limit; a class above a lowered limit keeps its capacity. | 4, 18, 49.1.1 |
| 22 Dec 2026 | **Vacation Classes Coordinator role and permissions**: a built-in role for running a country's Vacation Classes, given only in a vacation workspace (which no longer has a School Administrator), with a Vacation Classes permission group (view, batches, pricing, registrations and cash, refunds, teachers, incentives, guardian alerts). The coordinator tools check these permissions instead of the academic-session ones. Existing vacation School Administrators became coordinators. | 8, 49.1.6 |
| 22 Dec 2026 | **Text formatting toolbar for teachers**: lesson text, section summaries, work instructions, announcements and forum posts are written in an editor with a word-processor toolbar (bold, italic, strikethrough, headings, lists, quotes, links, equations, undo and redo) and paste from Word; the text is still saved as Markdown, so earlier content, SCORM export and Katon AI Tutor are unchanged. Plain text boxes are taller. Katon AI Tutor now answers with a model through OpenRouter when the server has a key, and with the stand-in otherwise. | 26, 30.3, 41.3, 41.4 |
| 22 Dec 2026 | **PowerPoint opens in the platform**: .pptx slides are drawn in the document viewer, one under another, like Word and Excel files, in the demo and on real data; teachers no longer save slides as PDF first. The old .ppt format is still refused. | 26 |
| 22 Dec 2026 | **Vacation payments and refunds made safe**: no second Mobile Money prompt while the first can still be approved; a refused payment shows at once; a payment is applied once from wherever it is confirmed; second and late payments are refunded automatically; a granted refund goes back through the payment partner and the payment is marked refunded only once the money is back, with Try refund again and Paid back by hand for the coordinator; refund buttons follow the refunds permission; a student can finish an unpaid registration from My Vacation Classes, sees a waiting join code there, and can register again after a cancellation; "placed" means placed only after payment. | 8, 49.1.4, 49.1.4.3 |
| 22 Dec 2026 | **Class and subject pictures**: a class or subject can have a cover picture (cut to 16:9 in the browser), shown in the school's lists, on the class page and on teachers' and students' cards. **Last active stays current**: a person's last active time now moves on through the day (every five minutes at most), not only at the first visit of the day. | 18, 19 |
| 22 Dec 2026 | **Vacation Classes receipts redesigned**: one receipt document (status stamp, payer, payment, items, total, refunds, join code) after paying, on My Vacation Classes, in the coordinator's list and for groups; **Print receipt** now prints only the receipt (not the whole page), **Download PDF** saves it as an A4 PDF, and a group's sign-in slips print on their own. **Dropdowns** grow to fit long names (such as schools) and wrap what is still too long. | 49.1.4 |
| 22 Dec 2026 | **Vacation teacher pay and teachers on the public page**: the coordinator sets a batch's hourly rate (or a teacher's own), sees what each teacher is owed from the hours of live class they held, and records payments, also after the batch closes, under a new pay permission. The batch record shows pay to those allowed. The public Vacation Classes page shows the batch's teachers (name, photo, subjects; no contact details) unless the coordinator switches it off. Demo and real data. | 49.1.5, 49.1.6 |
| 22 Dec 2026 | **Assignments, quizzes and assessments in Add content**: a teacher places one of the course's own assignments, quizzes or assessments in a section, or creates a new one from there and it comes back into that section. Students see it once the assessment is published, open it from the course, and it completes when they hand in the work. In the demo and on real data; a SCORM export puts it in its section. | 26 |
| 22 Dec 2026 | **Session named once**: the active session (or batch) is shown only in the sidebar, not again in page subtitles, and a long session or school name wraps there instead of running past the sidebar. | 6.5 |
| 22 Dec 2026 | **Question import, reworked**: spreadsheet, Word document, text file or paste, each with its own guide and template. A Word paper is read like an exam paper, keeps its Word equations and pictures, and accepts French, Portuguese and Spanish keywords. A preview shows each question as students will see it, with its problems, before anything is added. | 36.1 |
| 22 Dec 2026 | **Equation editor**: maths is typed as it looks instead of as LaTeX, and an equation already in the text opens to be changed; **Edit as LaTeX** stays for anyone who prefers it and for chemistry. | 36.1 |
| 22 Dec 2026 | **One assignment, quiz or assessment for several classes**: **Subjects & classes** takes one or more of the teacher's classes; each gets its own copy, with its own submissions and marks. | 36, 36.1 |
| 22 Dec 2026 | **Bundles & Pricing**: a search box over subject fees; the New bundle window explains where its subjects come from when there aren't enough; with no batch yet, Bundles & Pricing and Registrations & Payments link to Batches instead of loading for ever. | 49.1.3, 65.2.1 |
| 23 Dec 2026 | **Class page picture and status**: the class picture is shown whole at 16:9 beside the class's figures (above them on a phone), not as a thin banner across the page. Status reads as plain text like the other figures, without a coloured badge. | 18 |
| 23 Dec 2026 | **Vacation Classes as a module of their own**: coordinators land on a Vacation Classes Dashboard and their menu has no school pages (Registrations & Payments, Batches & Pricing, Classes & Subjects, Students, Teachers with matching and pay, Guardian Alerts, Public Page and the teaching tools). The Super Administrator manages a country's Vacation Classes from Platform Administration without the "viewing as" bar, goes back with **All countries**, and finds the coordinators under **Coordinators**. Pages that need a batch say **No batch yet** instead of loading. Records stay per country as before. | 49.1.0, 49.1.1, 49.1.6 |
| 23 Dec 2026 | **People never see technical errors**: every failure is shown in plain words. The server answers every failed request with a sentence written for people (a database fault or a bug reads "Something went wrong on our side…", never its own text), payment partners' replies are not passed on, and the app does the same for lost connections and its own faults. A page that breaks says so with **Try again** and **Home**, keeping the menu; a wrong address shows **This page doesn't exist**. **Adding a coordinator** asks which country's Vacation Classes they run, not a school. | 49.1.6, 57 |
| 23 Dec 2026 | **Loading looks like the page it becomes**: opening a page draws a thin bar across the top of the window, which also runs while a page fetches its data for the first time (not for refreshes). A page waiting for its data shows its own shape (heading, figures, table rows) instead of a blank, appearing only after a moment so quick loads show nothing, and after 10 seconds it says it is taking longer than usual. Opening the workspace shows the logo with a sliding bar, and parts of a page still loading show a spinner with **Loading…**. One flat colour throughout, slower for people who ask for less motion. | 57 |
| 23 Dec 2026 | **Vacation Classes are not a school, in Settings too**: the coordinator's Settings page has no school profile (no WAEC or ministry code, region, district, ownership or categories). It shows **Vacation Classes details** instead: name, country, email, phone and the levels taught. A country's Vacation Classes teach **Basic school, JHS and SHS** (Basic 1 to SHS 3), not SHS only; workspaces made before keep any level they added. The overview's **Enrolments by subject** is a ranked list (full name, students, a bar), eight at a time with **Show all**, and subjects nobody has taken are counted in one line instead of listed. | 49.1.6 |
| 23 Dec 2026 | **The side menu is in sections**: every portal's menu is grouped under small headings (for a school: Classes & Content, People, Teaching & Assessment, Communication, Reports & Records, Settings), A–Z inside each section; the collapsed rail shows a line between sections. **Messages** left every menu: the top bar's message button opens them. | 50.1 |
| 23 Dec 2026 | **Vacation Classes sign their own documents**: in Settings, Who signs your documents takes a typed name and title (vacation titles suggested) instead of a head of school chosen from staff, and a **Vacation Classes logo** in place of the school stamp. Schools are unchanged. | 49.1.1 |
| 23 Dec 2026 | **Vacation registration rules and payments audit**: a bundle costs the sum of its subjects' fees; subjects can be compulsory (in every registration, bundles included); a batch sets the fewest subjects a student takes; a choice that costs nothing skips payment and places the student at once. Students can go back from payment with **Change my choice**. The account step checks the email and the password as they type. **Payments & Reminders** shows what the payment partner said about each attempt, who took each cash payment, and who hasn't paid, with text and email reminders (two automatic ones), follow-up notes, and for the Super Administrator a check against Paystack. | 49.1.3, 49.1.4, 49.1.4.4 |
| 23 Dec 2026 | **Every action button explains itself**: hovering or focusing a button that shows only an icon shows its name; buttons whose purpose needs a word more (send reminders, note a call, change my choice) show a short explanation. | 57 |
| 23 Dec 2026 | **Vacation receipts, free places and paid students' subjects**: receipts carry the Vacation Classes name and the batch, are emailed to the student when they have an email, and a registration with nothing to pay gets its own receipt number (`EVF…`) and says *Nothing to pay*. A free choice shows **Finish registering** instead of a payment (no payment partner is asked); a student placed for free can still add paid subjects. A paid student sees their subjects on My Subjects and the dashboard before a teacher is matched (*Your teacher is being assigned*). With Paystack test keys the Mobile Money number is Paystack's test number, locked. The public page shows the workspace's teachers before matching. | 49.1.4, 49.1.5 |
| 23 Dec 2026 | **Specialisation as tags**: on Add and Edit teacher, a comma or Enter turns what was typed into a tag; saved as before. | 20 |
| 24 Dec 2026 | **Bundles easier to see, password match, receipts without the worker**: bundle cards on the public page and the registration are tinted with a coloured band, icon, subject chips and a Selected mark; levels show their bundle count as a chip. The confirm-password box says when the passwords match. Receipt emails (paid and free) are sent straight after the registration or payment instead of waiting for the background worker, and are laid out as a receipt with the Vacation Classes logo. Linking an inactive vacation teacher again makes them active. | 49.1.4, 49.1.5 |
| 24 Dec 2026 | **Registration names in capitals**: on the Vacation Classes registration form, the student's names and the parent or guardian's name show in capitals as they are typed and are saved in capitals (the API does the same); email, phone and password are kept as typed | 49.1.4 |
| 24 Dec 2026 | **Group links for Vacation Classes**: WhatsApp and Katon Chat group or channel links for everyone in a batch, a programme or a class; sent in the receipt email and by text to the student and guardian once the place is confirmed, and shown on My Vacation Classes; schema `vacation_group_links`, `sms_outbox.kind` `vacation_group` | 49.1.4.5 (new) |
| 24 Dec 2026 | **Message Center**: SMS, WhatsApp and email to students, guardians and teachers, by programme, class, subject or person, and by who has paid in Vacation Classes; fields, templates, a preview with counts and text cost, sending later, history with reasons and Try again. WhatsApp is sent by hand. New permission `messages.send`, by default for coordinators and the Super Administrator only | 41.5 (new) |
| 24 Dec 2026 | **Referral codes and how students heard about us, in Vacation Classes**: an optional code and question on the registration form; each student with a place gets a code and link to share; the coordinator makes codes for agents, schools and adverts and sees who brought whom, how many paid, and where students heard about us; schema `vacation_referral_codes` and three columns on `vacation_registrations` | 49.1.4.6 (new) |
| 24 Dec 2026 | **Referral codes from files**: the coordinator uploads many codes at once, and a group's file can carry each student's referral code and how they heard about us | 49.1.4.1, 49.1.4.6 |
| 24 Dec 2026 | **Only our own templates can be uploaded**: every Excel or CSV import takes only the template downloaded for it, and says what to do with any other file; templates downloaded before this date have to be downloaded again | 23.1 |
| 24 Dec 2026 | **Coordinators post announcements and calendar events**: as a School Administrator does in a school; Group Links, Referrals and Message Center now show in the Vacation Classes menu on the live site | 41, 42, 49.1.6 |
| 24 Dec 2026 | **Deleting referral codes and incentives**: a code the coordinator made can be deleted until it is used; an incentive can be deleted until a student has received it, and stopped or started again at any time | 49.1.4.6, 49.1.6 |
| 24 Dec 2026 | **The template check is hidden**: templates no longer show a `katon360_template_` column; a hidden sheet does the same job and can't be deleted by mistake. Import templates are Excel only; files made from the first templates still work | 23.1 |
| 24 Dec 2026 | **More than one web address**: the working version can also run at a second address, which stays in the browser; same accounts and data, signed in separately | 65.2 |
| 24 Dec 2026 | **Semesters or terms by country and school type**: in Ghana, SHS runs semesters and basic schools run terms; Add School and Import Schools set it from each country's list, and creating a year with the other structure changes the school's. The platform-wide default is gone; schema `countries.semester_categories` added, `platform_settings.default_session_structure` removed | 4.1, 6.3 |
| 24 Dec 2026 | **Forgotten passwords for students without an email**: a student asks their school from the sign-in page, also in the holidays; the school's administrators are alerted, check with the guardian by phone, and give out a code that works for 24 hours, printed or texted to the guardian. The code option is on every current student's page, and the student is told who reset their password | 10.1 |
| 24 Dec 2026 | **Registration message**: the Vacation Classes coordinator writes their own words for the receipt email and the text sent once a place is confirmed, with fields and a preview; schema `schools.registration_email_text`, `registration_sms_text` | 49.1.4.7 (new) |
| 24 Dec 2026 | **Users under Settings**: the Super Administrator's Users menu moved from Schools & People to Settings; that first heading is now Schools | 50.1 |
| 24 Dec 2026 | **Exam numbers, school IDs and password help**: the junior high exam number is collected under each country's own name (JHS index number in Ghana) and is now optional everywhere, including SHS in Ghana; also asked for in Vacation Classes. New optional **School ID** for the ID a school's own system already gave a student, on the form, in imports and in exports. Either number, or the Student ID, can be typed to ask the school for password help; schema `students.jhs_index_number` widened, `students.school_system_id` added | 4.1, 10.1, 22.1, 23.2, 49.1.4, 49.1.4.1, 58.1 |
| 25 Dec 2026 | **Uploads are refused whole when any row has a mistake**: for every Excel template (schools, students, teachers, programmes, subjects, question spreadsheets, referral codes, vacation groups), on the page and on the server; every mistake is listed and can be downloaded. Names, IDs and codes are put in capitals, and phone numbers are kept as digits only with the country code. Names, phones and dates are checked more closely | 5.1, 23.1, 23.2, 49.1.4.1, 49.1.4.6 |
| 25 Dec 2026 | **Certificates and report cards redesigned, and Vacation Classes have their own**: both print in the school's colour with its own logo. A Vacation Classes report carries their logo, the home school, the live classes attended and the coordinator's remark; Vacation Classes certificates are given when a batch closes or from Batches. Reports for semesters are headed Semester Report | 38.3, 38.4, 49.1.1, 49.1.7 |
| 25 Dec 2026 | **Browser protections on the working version**: other websites can't show Katon360 Classroom inside their own pages, browsers don't guess file types, and the site no longer names its software; the demo is unchanged. A full Content-Security-Policy is still to come | 26.2 |
| 25 Dec 2026 | **Missing contacts are asked for at every sign-in**: a student whose school left out their phone, or their parent's or guardian's name or phone, is prompted each time they sign in until they give them; what the school recorded can't be changed there | 22.3.1 (new) |
| 26 Dec 2026 | **The Vacation Classes page stays up after registration ends**, with the date it ended and no way to register, instead of saying no classes are open. **It opens on the visitor's own country**, told from their connection or time zone, and the country choice stays for when that is wrong | 49.1.0, 49.1.2 |
| 26 Dec 2026 | **Many schools can import at the same time.** Large files take turns being checked, and an import waiting for others says so instead of "taking longer than usual". Sending the same file again follows the import already under way. The public demo is unchanged | 23, 23.1 |
| 26 Dec 2026 | **A full Vacation Classes class no longer stops anyone**: the next student goes into the next class for the same level and programme, and it is made by itself when there is none, with the same fees and bundles. Students still see one class to choose. Paid students left waiting with a join code are placed by themselves | 49.1.4, 49.1.4.2 |
| 26 Dec 2026 | **"Year group" instead of "level"** everywhere a school's SHS 1, JHS 3 or Level 100 is meant: classes, promotion, School Settings → Year groups, learning materials and Vacation Classes. The names of the year groups, and "school level" (Basic, JHS or SHS), are unchanged | 18, 22.4, 25.3, 49.1 |
| 26 Dec 2026 | **Vacation Classes by year group and programme**: the class is the year group, SHS students choose their programme when they register, and its subjects come first in the list. The programme is on the receipt, the registrations list, the student's page and the group template, and the coordinator can set it. A full year group continues as "SHS 1 – Group 2" with the same teachers | 49.1.4, 49.1.4.1, 49.1.4.2 |
| 26 Dec 2026 | **A Vacation Classes subject can be split between teachers by programme** in Teacher Matching: chosen programmes get their own teacher, course and live classes for that subject, while the students stay in their year group. It can be undone, and earlier work stays with the student | 49.1.5 |
| 26 Dec 2026 | **Year group and class shown separately in schools**: the students list filters and exports by year group, the student's page lists both, and report cards add the year group when the class's name doesn't say it | 22 |
| 26 Dec 2026 | **Badges**: students earn Bronze (50%), Silver (70%) or Gold (85%) for each quiz, test or examination they pass, worked out from their marks, on a new Badges page with a count on Grades | 38.6 |
| 26 Dec 2026 | **Schools name their own exam number**: outside Ghana, a school says what it calls the junior high exam number when it is added, on its first sign-in or in its settings, and student forms use that name; Vacation Classes coordinators set theirs in Settings | 4, 22.1 |
| 26 Dec 2026 | **Programmes ticked for each Vacation Classes year group**: applicants choose only from the programmes the coordinator ticks for that year group | 49.1.4 |
| 26 Dec 2026 | **Privacy Policy and Terms of Service**: two public pages in four languages, linked from a footer with "Powered by Katon360", and accepted when registering for Vacation Classes | 50.3 |
| 26 Dec 2026 | **Support email on public pages**: info@katon360.com, changed in Platform Settings; the legal pages name KATON Technologies LLC | 4, 50.3 |
| 26 Dec 2026 | **Ghana's index numbers and stricter files**: 10 digits plus the admission year make 12, and 14 is accepted in special cases; Vacation Classes registration asks for the admission year; every uploaded list is previewed before it is saved, each column takes only its own kind of data, and every mistake names its cell | 22.1, 23.1, 23.2, 49.1.4, 49.1.4.1 |
| 26 Dec 2026 | **Adding subjects after registration**: a paid student adds subjects at their full fee until the batch's last day, recordings included; the coordinator can add them for cash; each lot has its own payment and receipt; subjects can also be picked beside a bundle; schema `vacation_additions`, `vacation_addition_subjects`, `payments.addition_id` | 49.1.4, 49.1.4.8 (new) |
| 26 Dec 2026 | **One student, one account**: a school that adds a student who already joined Vacation Classes puts its record on the account they have, when index number, name and date of birth agree; otherwise the student joins the two accounts by signing in to both; the index number is on the student's profile; password help asks for the school first and looks a number up only there; schema `former_usernames`, `users.vacation_link_asked_at` | 10.1, 10.1.1 (new) |
| 26 Dec 2026 | **Vacation Classes footer** shows the support email from Platform Settings (info@katon360.com) instead of a fixed address | 49.1.2, 50.3 |
| 26 Dec 2026 | **School short names keep the letters as typed**, capital and small, when adding, editing or uploading schools; staff IDs made from them stay in capitals | 5.1, 23.1 |
| 26 Dec 2026 | **Ghana's subjects replaced** with the Ministry of Education's current list (65 subjects); each catalogue subject says which kinds of school teach it, and a school choosing subjects sees its own level's first; schema `catalogue_subjects.school_categories` | 17.1, 58.1 |
| 26 Dec 2026 | **SMS name**: a school can have its own sender's name for texts, separate from its short name; schema `schools.sms_name`. The sign-in page's code button now reads **First time here, or have a code from your school?** | 5, 10.1, 58.1 |
| 26 Dec 2026 | **Smaller class recordings**: 1280x720 at 15 pictures a second, about 0.6 GB an hour | 34 |
| 26 Dec 2026 | **Add Student in the side menu**, on the Import Students page and in an empty students list, opening the existing form | 22.1, 52 |
| 26 Dec 2026 | **Import templates keep numbers as typed**: phone, index, ID and code columns are Text, and the student and teacher import pages say how phone numbers can be typed | 23.1 |
| 26 Dec 2026 | **Small imports start at once**: files of up to 50 students or teachers no longer wait in line, and the message for larger ones no longer says other imports are running | 23.1 |
| 26 Dec 2026 | **The dash in a one-time code appears by itself** after the fourth character, on the sign-in code page and when admitting a transfer student | 10.1, 22.6 |
| 27 Dec 2026 | **Camera background in the lobby on the working version**: the teacher can blur or change it before starting or returning to a class, as in the demo | 32, 32.2 |
| 27 Dec 2026 | **The teacher keeps the main view** of a live class when others talk, unless the viewer pins someone; moving sound bars on the video of whoever is talking; Unpin on the main view | 32, 32.2 |
| 27 Dec 2026 | **Side panel of the live class can be hidden** and opened again; the buttons that open it count the students waiting | 32.2 |
| 27 Dec 2026 | **The live class chat looks like Messages**: bubbles, own messages on the right, initials and names on the left | 32.2 |
| 27 Dec 2026 | **Live class attendance always records who joined**: the server also asks the video service who is in the room, and the open register updates by itself | 32.2, 40 |
| 27 Dec 2026 | **Start now** in the Schedule live class window, for a teacher who is late or has not scheduled | 33.1 |
| 27 Dec 2026 | **The loading bar stops when the page is ready**: it no longer waits for the Katon360 Classroom Open suggestions, or for a request that has already failed | 49.2 |
| 27 Dec 2026 | **One pair of fonts everywhere**: IDs, usernames, codes, letterheads, receipts, the whiteboard and the crash page now use the same two typefaces as the rest | 2.1 |
| 27 Dec 2026 | **Katon AI Tutor's note under the message box is true**: a reminder that the AI can make mistakes when a model is connected; otherwise only that answers come from the lessons | 30.3 |
| 27 Dec 2026 | **Katon AI Tutor's replies are laid out properly**: numbered and bulleted lists, headings, bold, maths and code samples; steps the AI writes on one line are split into a list, in saved chats too | 30.3 |
| 27 Dec 2026 | **Katon AI in Platform Settings**: the platform administrator sees whether the tutor's AI is connected, its model and backups, and what wrote the latest replies | 4, 30.3 |
| 27 Dec 2026 | **Katon AI Tutor can explain what the lessons don't cover**, from general subject knowledge, with a switch in Platform Settings; the line saying which kind of answers the tutor gives without AI is gone from the student's page | 4, 30.3 |
| 27 Dec 2026 | **Maths and chemistry in Katon AI Tutor's replies** are written in LaTeX and drawn as equations, also when one is written over several lines; a question from another subject is named and turned down | 30.3 |
| 27 Dec 2026 | **Classes can be imported from Excel**, by the School Administrator and the Super Administrator, with drop-down lists in the template; the students template lists the class names; the Super Administrator can add programmes and subjects to a school | 23.1, 23.3 |
| 27 Dec 2026 | **Programme and subject codes are made from the name**, never one already in use; Import Data can add one programme or subject without a file | 17.1, 23.1 |
| 27 Dec 2026 | **Clearer video and slow connections in live classes**: Video quality for what each person sends and receives, sharper pinned and gallery videos, sound first when a connection stays poor, a camera and connection check in the lobby, connection details for support. **Camera backgrounds** leave out clothes hanging behind the teacher, never send the real room by accident, and have a Katon Classroom picture with the logo | 32 |
| 27 Dec 2026 | **Quicker whiteboard in live classes**: writing reaches students sooner on slow connections, because only the new part of each stroke is sent while it is drawn, and a student who missed the board when the teacher came in gets it without waiting for the next change. The background picker shows every choice on short screens | 32 |
| 27 Dec 2026 | **Announcements can be sent to chosen people**: a school picks administrators, teachers, students or parents, by year group, programme or class; the Super Administrator and Country Administrators can announce to many schools by country, region, district, kind of school or name. Both see how many people get it first, can send later, and can search and filter the list | 41.4, 41.4.1 |
| 27 Dec 2026 | **The teacher's Content menu is gone**: lessons are built in the course page's Content tab, opened from My Subjects, and the old address goes to My Subjects. Class Materials stays a page of its own | 29, menu |
| 27 Dec 2026 | **Whiteboard PDFs carry the platform's name**: each page has a footer with the logo and platform name, the school's country, the subject and the page number | 32 |
| 27 Dec 2026 | **Initials are the first name and last name** wherever a person has no photo: a middle name or a title is left out | 41.2 |
| 27 Dec 2026 | **Numbered titles**: sections are named by the teacher (Section, Module, Topic, Week or Unit) when the first is added, with titles in capitals and numbered; quizzes, assignments, tests, projects and examinations are numbered too. Existing titles in open sessions are renamed the same way | 25, 36.1 |
| 27 Dec 2026 | **Equation editor**: boxes not filled in yet show a short note instead of an error, and the equation can be put in once they are filled; the preview can be read in dark mode | 32, 36.1 |
| 27 Dec 2026 | **Maths is drawn in the question editor's own fields**, not only in the student preview; clicking in a field shows its LaTeX to change | 36.1 |
| 27 Dec 2026 | **Clearer names for graded work**: Add content says Test, project or exam instead of Assessment, and the course page's New assessment button is New test, which is what it makes | 26, 29 |
| 27 Dec 2026 | **My Subjects cards**: the subject's picture stands at the left with rounded corners, as tall as the card, with the name and progress bar beside it; its first letters show when there is no picture or it can't be loaded (teachers' and students' My Subjects, and Learning) | 19 |
| 27 Dec 2026 | **My Subjects cards**: left aligned, with the picture or initials as tall as the card and the progress bar beside it | 19 |
| 27 Dec 2026 | **Clear Data**: the Super Administrator ticks what to delete (lessons, grades, messages, users, schools and more), chooses who to keep, and confirms with their password. Super Administrators are never deleted | 4.2 |
| 27 Dec 2026 | **Numbered titles in Add content**: every type starts with its kind and next number ("Lesson 3 — "), and the title typed for a new quiz, assignment or test goes with it to the builder | 26 |
| 27 Dec 2026 | **Deleting notifications**: a bin button on each notification and Delete all, in the bell and on the Notifications page; a whole-school one goes only from the list of whoever deletes it. New column `notification_reads.hidden_at` | 41.1 |
| 27 Dec 2026 | **Captions in Play video**: the teacher turns captions on for the whole class, and each student can switch their own. YouTube captions now also show in interactive videos that have several languages | 26.3, 32.3 |
| 27 Dec 2026 | **Someone near me is in this class**: one button turns off the sound and microphone on a device beside another one in the same class, to stop the loud noise | 32 |
| 27 Dec 2026 | **Logo background on phones**: an upright version of the Katon Classroom picture, turning the phone during class, and the main view shows the whole video | 32 |
| 27 Dec 2026 | **One index number on a student's page**, and existing lessons, videos, documents, links and SCORM packages in open sessions numbered like new ones | 22.1, 26 |
| 27 Dec 2026 | **Class time warnings and adding time**: everyone sees a countdown in the last 5 minutes, the teacher hears a soft sound, and can add 5 to 30 minutes before the class ends. New column `live_sessions.extended_minutes` | 33.1 |
| 28 Dec 2026 | **Question bank**: teachers keep questions by subject to use again in any class and session, share them with the subject's other teachers, add several at once or pick at random by difficulty, and see how students did on each. New table `question_bank`, new column `assessment_questions.bank_question_id` | 37.3, 36.1, 4.2, 58.1 |
| 28 Dec 2026 | **Parents without an email**: the email is optional when adding a parent or guardian. Without one they get a sign-in slip with a username and one-time code, printed or texted, and the same way back in after a forgotten password. The student's page shows the guardian on the student's record even before they have an account | 22.3, 10.1 |
| 28 Dec 2026 | **Flashcards**: teachers make decks for their classes, students make their own, with equations, pictures and cards suggested by AI for them to check, and cards come back at growing gaps as they're remembered. New tables `flashcard_decks`, `flashcards`, `flashcard_progress` and `flashcard_study_days` | 30.4, 58.1 |
| 28 Dec 2026 | **Pages open faster on real data**: sign-in details, school and academic years come together in one early answer, reads need no extra permission trip, the demo data is left out of the working version, and charts load only where they are shown. The public demo is unchanged | 65.2.1 |
| 28 Dec 2026 | **Flashcard mastery on the student's dashboard**: cards known well, still being learned and not studied yet, overall and in each subject; the same bar on each deck | 30.4 |
| 28 Dec 2026 | **More on the student's dashboard and for flashcards**: average mark in each subject, days studied in a row, cards that keep being forgotten, setting a card aside, and study settings for each deck. New table `flashcard_set_aside` and columns on `flashcard_decks` and `flashcard_progress` | 30, 30.4 |
| 28 Dec 2026 | **Markup on Vacation Classes fees, and what we receive**: a percentage added to every subject fee of a batch, shown to families only as the final fee; Vacation Payments shows Charges (was Partner fees) and We receive. New column `vacation_batches.markup_percent` | 49.1.3, 49.1.4.4 |
| 28 Dec 2026 | **Show password everywhere**: every password box now has the show or hide button, not only the sign-in page | 10.1 |
| 28 Dec 2026 | **Running classes are shown on real data**: the red mark in the side menu, on subject cards and on the phone's menu button now works on the server, and the student's dashboard opens with a **Join class** panel | 30.2 |
| 28 Dec 2026 | **Switching between a school and Vacation Classes works on real data**: the workspace switcher shows for students and teachers in both; classes running in the other workspace, and notifications about it, open there | 30.2, 49.1.1 |
| 29 Dec 2026 | **Every senior high applicant is asked for their programme**: year groups made for one programme before 26 December are now for every programme, so registration asks there too | 49.1.4 |
| 29 Dec 2026 | **Live classes that survive a dropped connection**: recording starts when someone is in the room and starts again when people come back; the teacher is told when a class isn't being recorded; unfinished recordings are picked up by themselves; the whiteboard is kept while the teacher writes. New columns on `recordings`, `live_sessions`, `flip_charts` and `flip_chart_pages` | 32, 34 |
| 29 Dec 2026 | **The dates of a batch can be changed after it is set up**: **Edit dates** on the Batches page, also while the batch runs, to extend or end registration or move the class dates | 49.1.7 |
| 29 Dec 2026 | **Prices by the number of subjects**: a batch can charge one price for 2, 3 or 4 subjects of the student's choice, for all year groups or for one; free subjects don't count, dearer ones have an extra charge the student is asked about, and places left in the bundle can be filled later | 49.1.3, 49.1.4, 49.1.4.8 |
| 29 Dec 2026 | **A bundle can be deleted** on Bundles & Pricing: nobody can choose it any more, and students who registered with it keep it | 49.1.3 |
| 30 Dec 2026 | **Safer files**: every upload is checked for what it really is; macros, damaged files and SVG pictures with programs are refused; photos lose their hidden place and phone details; limits per person and per school; unfinished uploads are cleared daily, and class recordings are never cleared with a teacher's unused files; a Word file can no longer run code as the person who opens it; CSV exports can't run as formulas in Excel. New columns on `files` and `schools` | 26, 26.2 |
| 30 Dec 2026 | **Pages open sooner on a weak connection**: the sign-in, activation and password forms show with the page instead of after all the app's code, and what is typed early is kept; the first page's code is fetched during sign-in, and reads after signing in need no extra permission trip; the Vacation Classes pages show their opening at once; dashboards no longer download the text editor and the equation code; fewer fonts and smaller icons at the start | 2.1, 10.1, 49.1.2, 65.2.1 |
| 31 Dec 2026 | **Documents on phones**: Word files fit the screen instead of being cut off on the left, with a button for whole pages; large PowerPoint files open with their words first, and pictures fill in slide by slide | 27.1 |
| 31 Dec 2026 | **Students' Class Materials are grouped by subject**: they open a subject to see its materials, and those of no subject are under General. Teachers and administrators keep one list | 25.4 |
| 31 Dec 2026 | **PowerPoint files open one slide at a time**, with Previous and Next, swiping and arrow keys; a button shows all slides one under another. Presentations made by some other programs, which said they couldn't be opened, now open | 27.1 |
| 31 Dec 2026 | **Zoom in the document viewer**: Word files, slides and pictures can be zoomed with two fingers or buttons, and PDF files with two fingers as well as their buttons | 27.1 |
| 31 Dec 2026 | **My Classes and Learning are part of My Subjects** in a student's account: the class, overall progress and each subject's next lesson are on one page, and the old addresses open it | 30.0, 54, menu |
| 31 Dec 2026 | **Ask Katon AI Tutor asks the first question** on the subject, about the lesson the student has reached | 30.3 |
| 31 Dec 2026 | **Folders by type in students' Class Materials**: inside a subject, videos, PDF files, slides, Word documents and the rest each have a folder | 25.4 |
