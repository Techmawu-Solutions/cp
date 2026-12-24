# Student and Teacher Onboarding: Katon 360, Moodle and Katon360 Classroom

## Comparison and recommended process for a nationwide rollout

**Document type:** Process comparison and recommendation\
**Systems compared:** Katon 360 (current), Moodle (reference), Katon360 Classroom (`cp` prototype, with the `cpback` backend plan)\
**Date:** 19 October 2026 (updated 14 December 2026: gaps C1 and C2 are fixed in the prototype)\
**Builds on:** `katon360_onboarding_process_comparison.md` (Katon 360 AS-IS and Moodle reference)

> **Two similar names.** *Katon 360* is the system schools use today. *Katon360 Classroom* is the new platform (the `cp` prototype).

------------------------------------------------------------------------

## 1. Executive Summary

**Katon 360** onboards students and teachers from two Excel workbooks dropped into *Students* and *Teachers* folders. Developers collect the files and run a backend script. No administrator can onboard anyone without a developer, schools are identified by free-text name, and the teacher workbook carries plain-text passwords.

**Moodle** gives an authorised administrator a CSV upload screen with a preview, a choice of create, update or skip rules, password generation, and course, group and cohort enrolment in the same file. But Moodle is built as one site for one institution. Bulk upload is a system-level permission. It knows nothing about schools, regions, districts, WAEC codes or BECE index numbers. A nationwide deployment on Moodle has to be pieced together from categories, cohorts and plugins, or from a commercial multi-tenant edition.

**Katon360 Classroom** already does most of what a national rollout needs, and goes further than both:

- schools are bulk-imported per country, category and type, and checked against WAEC and GES EMIS codes and the region and district hierarchy;
- a school administrator is invited, then made to complete any missing profile details on first sign-in;
- a live Setup Guide takes each school from academic year to first lesson;
- students and teachers are imported through an upload → validate → preview → confirm wizard, either by the school or centrally by the Super Administrator;
- national identifiers stop a learner being registered twice anywhere in the country: the 12-digit index number, platform usernames, and WAEC-prefixed school usernames.

Katon360 Classroom also had gaps that would hurt at national scale (section 6.3). The two most serious have since been fixed in the prototype (14 December 2026):

1. **Every student import required a JHS (BECE) index number**, so Primary and JHS 1–2 pupils, who make up most learners nationally, could not be bulk-imported. *Fixed: it is now optional at every level, and so is the ID from a school's own system (24 December 2026).*
2. **Students without an email address got a made-up address and an email "invitation" that reached no one.** *They now get a printed sign-in slip, and optionally a text to the guardian, with a one-time code.*

**Recommendation:** adopt Katon360 Classroom's process as the national standard. Close the remaining gaps in section 9, and add three things neither Katon 360 nor Moodle offers: **delegated onboarding by district**, **onboarding batches with history, error reports and safe re-runs**, and **a national onboarding progress dashboard**. Keep developers only for exceptions and system integrations, never for routine onboarding.

------------------------------------------------------------------------

## 2. Why "nationwide" changes the answer

A process that works for one school or a few dozen can fail at national scale. The things that change:

| Factor | At a few schools | At national scale |
|---|---|---|
| **Volume** | Hundreds of records; a developer can run a script. | Thousands of schools and millions of learners over a few weeks at the start of the year. Any process that needs a developer for each batch becomes the bottleneck. |
| **Who does the work** | One central team. | It has to be spread across regions, districts and schools, with each person limited to their own area. |
| **School identity** | "Name of School" is good enough. | Many schools share names (for example, several "Methodist JHS" or "Presby SHS" in different districts). Free-text names will put learners in the wrong school. Official codes are required. |
| **Learner identity** | Name and class. | Learners move between schools and from JHS to SHS. A national identifier is needed to stop duplicates and keep history. |
| **Contact details** | Staff email works. | Most pupils have no email. Many households share one phone. Credential delivery has to work on paper and SMS. |
| **Connectivity** | Office broadband. | Rural schools have weak or costly data and often use phones. Files must be small, checks should run before upload, and the screens must work on a phone. |
| **School levels** | Usually one level. | Basic, JHS, SHS, TVET, colleges and universities all use different identifiers. |
| **Accountability** | Informal. | Ministries, regional and district directorates want to know who onboarded what and when, and how far each area has got. |
| **Data protection** | Low risk. | Personal data of minors at national scale. Ghana's Data Protection Act, 2012 (Act 843) applies, and spreadsheets with passwords or guardian phones become a serious exposure. |

All the comparisons and recommendations below are judged against this list.

------------------------------------------------------------------------

## 3. Katon 360 — current process (AS-IS)

*Summarised from `katon360_onboarding_process_comparison.md` sections 4 and 5.*

### 3.1 Workbooks

| Student workbook | Teacher workbook |
|---|---|
| Name of School | Name of School |
| Name of student | Teacher's Name |
| Name of Class | Subjects |
| Contact of Gardian *(optional; heading misspelt)* | Username |
| Classcode | Password |
| Admin Username | ICT Admin Credential Username |
| School's Email | |

### 3.2 Workflow

```mermaid
flowchart TD
    A[School compiles records] --> B[Student Excel workbook]
    A --> C[Teacher Excel workbook]
    B --> D[Students folder]
    C --> E[Teachers folder]
    D --> F[Developers collect files]
    E --> F
    F --> G[Developer runs backend script]
    G --> H[Accounts created, subject to script behaviour]
    H --> I[Follow-up and corrections via developers]
```

### 3.3 Strengths

- Bulk processing already exists, so it is not one account at a time.
- The teacher workbook links teachers to subjects at onboarding.
- Schools fill in spreadsheets, which they are used to.

### 3.4 Weaknesses, judged at national scale

| # | Weakness | Effect nationwide |
|---|---|---|
| K1 | Every batch needs a developer. | Developer time limits how fast the country can be onboarded. Corrections queue behind new schools. |
| K2 | No administrator interface. | Regions, districts and schools can't work in parallel or check their own progress. |
| K3 | Schools identified by **name** (plus a school email and an "Admin Username" repeated on every row). | Same-name schools get mixed up, and spelling differences create duplicate schools. School details are repeated on every student row instead of being chosen once. |
| K4 | Class by name plus code, as free text. | There is no check that the class exists in that school for the current year. |
| K5 | No national learner identifier. | A pupil who changes school or moves from JHS to SHS gets a second account, and their history is split. |
| K6 | Teacher **passwords in the spreadsheet**. | Passwords are exposed through shared folders, email and old copies, and none of them are forced to change. |
| K7 | Purpose of "ICT Admin Credential Username" is undocumented. | Privileged access may be granted without anyone deciding to grant it. |
| K8 | No students' own contact or sign-in delivery is defined. | It is unclear how millions of pupils receive their usernames. |
| K9 | Validation, duplicate handling, retries and audit are undocumented (they may exist in the script). | Nobody outside the developer team can see what failed or why. |
| K10 | Separate folders, no batch identity. | There is no record of which school's file was processed, by whom, when, or with what result. |

------------------------------------------------------------------------

## 4. Moodle — reference process

*Checked against Moodle Docs, Upload users (5.1).*

### 4.1 How Moodle onboards users

1. An administrator with `moodle/site:uploadusers` and `moodle/role:assign` (a **system-level** role) opens *Site administration → Users → Upload users*.
2. They upload a CSV. The required fields are `username`, `firstname`, `lastname` and `email`.
3. They choose an **Upload type**:
   - *Add new only, skip existing users* (the default);
   - *Add all, append number to usernames if needed*;
   - *Add new and update existing users*;
   - *Update existing users only*.
4. They choose a **New user password** option: *Field required in file*, or *Create password if needed and send via email*. *Force password change* can be set as well.
5. They choose how **existing user details** are treated: *No changes*, *Override with file*, *Override with file and defaults*, or *Fill in missing from file and defaults*.
6. An **Upload users preview** shows the rows and settings before anything is written.
7. The same file can **enrol** users in courses with `course1`, `role1`, `group1`, `enrolperiod1`, … (manual enrolment), and add them to **cohorts** with `cohort1`. Missing groups and cohorts are created.
8. A results screen lists exceptions and a summary. The docs don't mention a downloadable results file.

Moodle can also skip CSVs altogether. Accounts and enrolments can be synchronised from another system through external database authentication and enrolment, flat-file enrolment (a file the server picks up on a schedule), LDAP or SAML sign-in, or web services. Large Moodle deployments usually rely on these rather than on manual uploads.

> Note: Moodle's **flat-file enrolment** is close to Katon 360's folder drop, but Moodle picks the file up automatically on a schedule. Katon 360 needs a developer to do it.

### 4.2 Strengths

- Self-service for authorised administrators, with a preview before any write.
- Clear **create, update or skip rules** that the administrator picks for each upload.
- Passwords can be **generated and emailed**, with a forced change at first sign-in.
- Enrolment, roles, groups and cohorts can be set in the same file.
- Mature sync options for linking to a student information system.

### 4.3 Limitations for a nationwide school system

| # | Limitation | Effect nationwide |
|---|---|---|
| M1 | Standard Moodle is **one site, one institution**. Schools are separated with course categories, cohorts and roles. Real multi-tenancy needs Moodle Workplace (commercial) or IOMAD. | School-by-school separation and branding have to be built and maintained by hand. |
| M2 | Bulk upload is a **system-level** permission. | Onboarding goes back to a small central team. You can't safely let a district officer upload users for their district only. |
| M3 | **Email is a required field**. Password delivery is by email. | Pupils without email need placeholder addresses, and their credentials then have to be delivered some other way. |
| M4 | No idea of **school, region, district, WAEC or EMIS code, or BECE index**. | National identifiers become custom profile fields with no built-in duplicate checks across schools. |
| M5 | Accounts and course enrolment are separate. Classes and subjects must be modelled as courses and groups. | Every school's class and subject structure has to be set up as courses before learners can be enrolled. |
| M6 | No downloadable results file is documented. | Correcting a large upload means reading the results screen. |
| M7 | No regional or district onboarding progress view. | National tracking needs separate reporting. |

------------------------------------------------------------------------

## 5. Katon360 Classroom — current onboarding

*From the product specification (sections 4, 5, 10.1, 22, 23, 61 and 62), the `cp` code and the `cpback` `BACKEND_PLAN.md`. Katon360 Classroom is a working prototype with its data held in the browser. The production backend (`cpback`) is being built to the same design.*

### 5.1 Layer 1 — national reference data (Super Administrator)

- **Countries, regions and districts**, each country with its own words for them (Ghana: Region / District; Nigeria: State / LGA). See spec section 4.1.
- **A catalogue of programmes and subjects for each country**, maintained centrally and bulk-importable (spec section 23.1). Schools choose from it or request additions, so names and codes match across the country and national analytics can be compared.

### 5.2 Layer 2 — school onboarding (Super Administrator)

- **Add School wizard** (spec section 61): country → category (Basic, JHS, SHS, TVET, College, University) and type (Public or Private) → WAEC and GES EMIS codes → region → district → school administrator → academic year and session → activate.
- **Bulk school import** (spec section 5.1, `app/(app)/super-admin/schools/import/page.tsx`):
  - one file per category and type, with each row able to override them;
  - only the school name is required;
  - any WAEC code (7 digits), EMIS code, region, district (which must belong to that region) and country given is checked;
  - duplicate codes are rejected;
  - an optional administrator name and email on each row invites that administrator;
  - schools can be activated at once or left Pending;
  - the summary is broken down by category and type.
- **Profile completion prompt** (spec section 5.2): a school imported without codes, region or district is blocked at its administrator's first sign-in until the missing details are filled in. Until the school has a code, its administrator signs in with their email.

### 5.3 Layer 3 — school setup (school administrator)

- **Setup Guide** (`app/(app)/school/setup/page.tsx`, spec section 62): eleven steps that tick themselves off as the work is done (academic year → session → programmes → classes → subjects → teachers → import students → place in classes → assign teachers → register for subjects → begin teaching), with a "Next:" button.

### 5.4 Layer 4 — people onboarding

The import wizard (`components/tables/import-wizard.tsx`) is used for every import:

```mermaid
flowchart LR
    A[Download template] --> B[Upload Excel ≤ 5 MB]
    B --> C[Headers matched, including common variants]
    C --> D[Row-by-row checks]
    D --> E[Preview: ready, needs attention, warnings]
    E --> F{Errors?}
    F -->|Fix file| B
    F -->|Skip bad rows| G[Confirm]
    F -->|None| G
    G --> H[Accounts created, placed, registered]
    H --> I[Audit log entry]
```

| Import | Who | Key behaviour |
|---|---|---|
| **Students** (spec section 23.2, `components/admin/bulk-imports.tsx`) | School administrator; Super Administrator for any school (country → school → session) | Columns depend on the school's level: exam numbers (`jhs_index_number` in Ghana) and the school's own IDs (`school_id`) are optional; Basic and JHS need gender, date of birth, class and guardian phone; colleges and universities need their own `student_number`. Elsewhere Student IDs are generated. JHS index numbers that lost their leading zeros in Excel are padded back. The 12-digit index number is unique **across the platform**, so a pupil already registered anywhere is caught ("Already registered: *Name (School)*"). Students are placed in this session's classes by class name and can be registered for all the class's subjects. |
| **Teachers** (spec section 23.1) | Super Administrator (and the school, through Teachers) | Columns: `title, first_name, last_name, gender, email, phone, staff_id, specialization`. Each teacher is invited by email. A blank staff ID is generated in the school's pattern. Duplicate emails across the platform and duplicate staff IDs in the school are skipped. Subjects and classes are assigned afterwards. |
| **Programmes and subjects** | Super Administrator | Go into one country's catalogue only, never straight into a school. |

### 5.5 Identity model (spec section 10.1)

| Identifier | Who | Rule |
|---|---|---|
| Platform username (`cp1000417`) | Everyone | Generated, unique on the platform, never changes. Used by other systems to integrate. |
| School username (`0010712-0001-26`) | Students | Built from the WAEC code, a running number and the admission year. Generated in bulk once the school has a WAEC code. |
| Student ID | Students | The school's record number, generated, read-only. |
| Index number (12 digits) | Senior high and TVET students in Ghana | BECE index plus admission year. Used to match students and catch duplicates nationwide. |
| School code (WAEC or EMIS) | School administrators | Their sign-in name, together with their own password. |
| Staff ID | Teachers | Entered by the school. If it isn't unique, the teacher signs in another way. |

**No passwords are ever in an import file.**

### 5.6 Audit

Each import writes an audit entry ("Schools imported — 120 schools: 80 Public SHS, 40 Private SHS (12 with missing details)", "Student imported — 240 records", "Teachers imported").

------------------------------------------------------------------------

## 6. Three-way comparison

### 6.1 Feature by feature

Ratings are for a **nationwide** rollout: ● strong, ◐ partial, ○ weak or missing.

| Area | Katon 360 | Moodle | Katon360 Classroom |
|---|---|---|---|
| Self-service (no developer) | ○ Developer runs every batch | ● Admin upload screen | ● Admin wizards at Super Admin and school level |
| Spreading the work across regions and districts | ○ | ○ System-level permission | ◐ Super Admin and school only; no district or regional onboarding role yet |
| School identity | ○ Free-text name | ○ No school concept | ● WAEC and EMIS codes, country, region and district checked |
| School onboarding | ○ Not in the process | ○ Manual (categories) | ● Wizard, bulk import, profile completion |
| School setup guidance | ○ | ○ | ● Live Setup Guide |
| National learner identity | ○ | ○ Username only | ◐ 12-digit index number, but only for learners with a BECE index |
| Basic and Primary learners | ◐ Name and class only | ◐ Needs email | ○ **Import requires a JHS index number** |
| Class placement | ◐ Free-text class and code | ◐ Through course and group columns | ● Matched to the session's classes; invalid class flagged |
| Subject registration | ○ | ● course/role columns | ● Optional: register for all class subjects |
| Teacher subjects at onboarding | ● Subjects column | ● course/role columns | ◐ Assigned afterwards; specialisation is free text |
| Preview before writing | ○ Unknown | ● | ● With counts and per-row status |
| Row-level errors | ○ Unknown | ◐ On screen | ◐ On screen, grouped by cause; no download |
| Create, update or skip rules | ○ Unknown | ● Four upload types | ◐ Create only; duplicates skipped |
| Credentials | ○ Passwords in spreadsheet | ◐ Generated, emailed, forced change | ◐ No passwords in files; email invites only, no route for pupils without email |
| Batch history and re-runs | ○ | ◐ | ○ One audit line per import; no batch record |
| National progress view | ○ | ○ | ◐ Pending schools and "profile incomplete" filter; no onboarding funnel |
| Phones and weak connections | ○ Files to developers | ◐ | ● File read in the browser; checked before anything is sent; mobile-first screens |
| Several countries | ○ | ◐ | ● Countries, local division names, per-country catalogues |
| Linking to other systems | ○ | ● External DB, LDAP, web services | ◐ Platform username designed for it; API sync planned in `cpback` |
| Audit | ○ Unknown | ● Logs | ◐ Summary entry only |

### 6.2 What each system does best

- **Katon 360:** gets teachers' subjects in at onboarding, and schools already know how to fill the workbooks.
- **Moodle:** clear create, update and skip modes; generated passwords with a forced change; enrolment in the same file; scheduled sync from source systems.
- **Katon360 Classroom:** the national structure (country → region → district → school), official school codes, the index number for nationwide duplicate checks, a profile-completion step, a setup guide, a per-country catalogue, and a consistent import wizard at both central and school level.

### 6.3 Katon360 Classroom gaps found in this review

| # | Gap | Where | Why it matters nationwide |
|---|---|---|---|
| **C1** *(fixed 14 December 2026)* | `jhs_index_number` and `admission_year` were **required for every student import**, including Basic schools and JHS. | `components/admin/bulk-imports.tsx` (`requiredColumns`) | Primary and JHS 1–2 pupils have no BECE index, so most schools in the country couldn't bulk-onboard their pupils. |
| **C2** *(fixed 14 December 2026)* | A student without an email got a made-up address (`first.last.NNNN@students.<school domain>`) and status *invited*, but nothing reached them. | `lib/actions.ts` `createStudents` | Millions of pupils would have had accounts and no way to sign in for the first time. |
| **C3** | Teachers must have an email; there is no phone-only path. | `TeacherImport` | Some teachers, especially in rural schools, may not have a working email address. |
| **C4** | Imports only create records. Matches are skipped, never updated. | All imports | You can't fix a misspelt name, wrong class or missing guardian phone by uploading again. Corrections happen one record at a time. |
| **C5** | No onboarding batch record. Only one audit line, with no per-row results, no downloadable error report and no history. | Schema has no batch table | At national scale you can't answer "which schools in Volta have uploaded, and what failed?" |
| **C6** | Only the Super Administrator and school administrators can onboard. District and regional officers are listed as *future roles*. | Spec section 8 | Everything still goes through one central team or through schools that may need help. |
| **C7** | Teacher subjects and classes are not taken at import. | Spec section 23.1 | An extra manual step for every teacher in the country, which Katon 360's workbook already covers. |
| **C8** | No approval step before a large bulk school import. | Schools import | One wrong file can create hundreds of schools that someone then has to clean up. |
| **C9** | No national onboarding progress view by region, district and school. | Super Admin dashboard | Directorates can't see where onboarding is stuck. |
| **C10** | The 5 MB limit and reading files in the browser suit one school. Central uploads of whole districts need server-side jobs. | Import wizard; `cpback` already plans chunked, resumable jobs | The prototype matches the plan, but it has to be confirmed under real national volumes. |

------------------------------------------------------------------------

## 7. Recommended onboarding process (TO-BE)

Katon360 Classroom's layered structure is the base. To it, add Moodle's update modes and password handling, Katon 360's teacher-subject column, and three things none of the systems have: district delegation, onboarding batches, and a national progress dashboard.

### 7.1 Principles

1. **Choose the scope; don't type it into each row.** Country, school and session are picked before upload (Katon360 Classroom's approach). They are never repeated per row as Katon 360's "Name of School", "School's Email" and "Admin Username" are.
2. **Identify by official code, never by name.** Schools by WAEC or EMIS code; learners by national identifier where one exists; staff by email or phone plus staff ID.
3. **Check everything before writing anything.** Upload → check → preview → confirm. No silent partial success.
4. **No passwords in files.** Ever.
5. **Every upload is a batch** with an ID, an owner, a scope, a status, results for each row, and an error report you can download.
6. **Re-running is safe.** Uploading the same file twice changes nothing. A corrected file only touches the rows that changed.
7. **Push the work to the lowest level that can do it**: national → region → district → school, each limited to their own area.
8. **Developers handle integrations and exceptions only**, never routine batches.

### 7.2 Roles and who does what

| Activity | National (Super Admin) | Regional officer | District officer | School administrator | Developers |
|---|---|---|---|---|---|
| Countries, regions, districts, catalogue | **Owns** | Views | Views | Views | — |
| Register schools (bulk or wizard) | **Owns** (or approves) | Proposes for region | **Submits for district** | — | — |
| Approve bulk school batches | **Approves** | Approves own region (optional) | — | — | — |
| Invite school administrators | Yes | — | **Yes, own district** | — | — |
| Complete school profile | — | — | Can help | **Owns** | — |
| Academic year, classes, subjects | — | — | Can help | **Owns** | — |
| Teacher and student import | Yes (any school) | — | **Yes, own district's schools** | **Owns** | — |
| Credential distribution | — | — | Oversees | **Owns** | — |
| Progress monitoring | National view | Regional view | District view | Setup Guide | — |
| Sync from GES EMIS, placement data or a school's own records system | Agrees the data sharing | — | — | — | **Builds and runs** |

District and regional officers need new roles with permissions **limited to their area**: for example `onboarding.submit`, `onboarding.approve` and `schools.create` granted only within a district or region. These follow the analytics permissions Katon360 Classroom already has (`analytics.district`, `analytics.region`).

### 7.3 End-to-end flow

```mermaid
flowchart TD
    subgraph N[National]
        N1[Reference data: regions, districts, catalogue] --> N2[School registry import by wave]
        N2 --> N3{Approve batch}
    end
    subgraph D[District]
        D1[District officer submits or checks schools] --> N3
        N3 -->|Approved| D2[Schools created, Pending or Active]
        D2 --> D3[School administrators invited]
    end
    subgraph S[School]
        D3 --> S1[First sign-in: complete profile]
        S1 --> S2[Setup Guide: year, session, programmes, classes, subjects]
        S2 --> S3[Teacher import with optional subject and class columns]
        S3 --> S4[Student import by level: BECE index and School ID optional]
        S4 --> S5[Check, preview, choose create/update/skip, confirm]
        S5 --> S6[Batch processed: rows created, updated, skipped, failed]
        S6 --> S7[Download error report, fix, upload again]
        S7 --> S5
        S6 --> S8[Print sign-in slips per class / SMS guardians]
        S8 --> S9[First sign-in: activation code, set own password]
    end
    S6 --> M[National, regional and district progress dashboard]
    S9 --> M
```

### 7.4 Step by step

**Phase A — Get ready (national, once per country or year)**

1. Load and check the region and district lists and the programme and subject catalogue.
2. Agree the **school registry source**: the official WAEC and GES EMIS school lists, which need a data-sharing agreement. Import schools **in regional or district waves**, not all at once.
3. Publish **one template per import type and level** (Basic, JHS, SHS, TVET/College), with the accepted column names for each.

**Phase B — Onboard schools (district-led)**

4. A district officer, or the national team, uploads that district's schools. Codes, region and district are checked, and duplicate codes are blocked.
5. A batch above an agreed size (for example more than 50 schools) goes to a **second person for approval** before it is written.
6. Each school administrator gets an invitation. Without an email address, the district officer hands over a printed activation code.
7. At first sign-in, the administrator completes any missing profile details. This is Katon360 Classroom's current behaviour.

**Phase C — Set up the school (school-led, Setup Guide)**

8. Academic year and session → programmes and subjects from the catalogue → classes. This is already built.

**Phase D — Onboard teachers**

9. Teacher import with **email *or* phone** required, an optional staff ID, and **optional `subject_codes` and `classes` columns** (the strong point of Katon 360's workbook). These are checked against the school's subjects and classes for the session. Unknown subjects or classes are flagged, never created silently.
10. Credentials: an invitation link by email, or an SMS activation code by phone. Teachers set their own password.

**Phase E — Onboard students**

11. The template and checks **depend on the school's level**:
    - **Basic / Primary:** name, gender, date of birth, class and guardian phone required. No BECE index.
    - **JHS:** as Basic. Add the BECE index when it is issued, and match on it from then on.
    - **SHS:** BECE index optional; with the admission year it makes the 12-digit index number. A row with neither an index nor the school's own ID needs gender, date of birth and guardian phone.
    - **TVET / College / University:** the institution's own student number.
12. Duplicate checks in order of strength: index number (where present) → existing Student ID → *likely duplicates* (same name, date of birth and guardian phone). Likely duplicates are **flagged for a decision**, never merged automatically.
13. The administrator chooses an **update mode** (taken from Moodle):
    - *Add new only* (the default);
    - *Add new and update existing*, matched on Student ID or index number, with only the columns that are filled in being changed;
    - *Update existing only*.
14. The preview shows counts: *will create*, *will update*, *unchanged*, *duplicate*, *error*.
15. Confirm → the batch runs as a background job (chunked and resumable, as `cpback` plans) with live progress.
16. The results screen and a **downloadable error report** (the original file plus a *Problem* column) let the school fix only the failed rows and upload again.

**Phase F — Activation and credentials**

17. For pupils without email:
    - a **printable class sign-in slip** (PDF): name, school username, a one-time activation code and a QR code;
    - optionally an **SMS to the guardian's phone**.
    The code is short-lived. At first sign-in, the pupil (or the guardian, for young pupils) sets a password or PIN.
18. Activation codes can be reissued per pupil or per class. Each reissue cancels the earlier code and is logged.

**Phase G — Monitor**

19. **Onboarding dashboard** by country → region → district → school:
    - schools registered, activated, and with a complete profile;
    - setup steps done;
    - teachers imported and activated;
    - students imported and activated;
    - batches with errors.
    Where official enrolment figures are available, show **students onboarded as a share of expected enrolment**.
20. Directorates follow up on schools that are stuck. The Setup Guide shows each school the same information for itself.

### 7.5 Onboarding batch record

Each upload creates one batch. This fills gaps C5 and K10.

| Field | Purpose |
|---|---|
| Batch ID, type (schools, teachers, students, catalogue), level template | Identify the batch |
| Scope: country, region, district, school, session | What it may touch |
| Submitted by, approved by, timestamps | Accountability |
| Mode: create only, create and update, update only | How existing records are treated |
| Status: checked → awaiting approval → running → finished / finished with errors / cancelled | Progress |
| Counts: created, updated, unchanged, skipped, failed | Outcome |
| Result for each row: row number, outcome, issues, record ID it created or matched | Corrections and safe re-runs |
| Original file reference and retention date | Audit, deleted on schedule (see 7.6) |

### 7.6 Security and data protection

- **No passwords in any file.** Import files containing a `password` column are rejected, with a clear message. Katon 360 workbooks being migrated have the column ignored and reported.
- Activation codes are single-use, expire, and are never kept as plain text.
- **Least privilege:** the purpose of Katon 360's "ICT Admin Credential Username" must be settled first. In Katon360 Classroom, an ICT coordinator is a **role with stated permissions**, never a credential column in a learner file.
- Keep uploaded files for a fixed period (for example 90 days), then delete them. Keep the batch results without the file.
- Guardian phones and minors' details should be visible only to people with permission. Exports are logged.
- Confirm that national onboarding complies with Act 843 and register with the Data Protection Commission where required.

### 7.7 Linking to other systems (the national end state)

CSV uploads will always be needed. At national scale, though, the best onboarding is the kind no one has to do by hand:

- **SHS 1 intake:** the BECE placement data, where a data-sharing agreement allows it, could create first-year SHS records already linked by index number.
- **Schools with a records system** (for example TechMawu's SIS and admission products): sync over a signed API using the platform username and Student ID. Moodle's external-database and web-service model, and spec section 10.1's intent, both point this way.
- **School registry:** a scheduled sync from the official school lists instead of repeated uploads.

------------------------------------------------------------------------

## 8. Moving Katon 360 schools across

Katon360 Classroom's import wizard already accepts other column names (`aliases` in `components/admin/bulk-imports.tsx`), so existing Katon 360 workbooks can be loaded with little rework:

| Katon 360 column | Katon360 Classroom handling |
|---|---|
| Name of School | **Not read from rows.** The school is chosen before upload. If the workbook holds several schools, split it by school, or match each row to an official code in a separate school-matching step. |
| Name of student | Accept as `full_name`. Split into first and last name, with a warning so the school can check. |
| Name of Class / Classcode | Match to the session's class by name or code. Unknown classes are flagged. |
| Contact of Gardian | Alias of `guardian_phone` (accept the misspelling). |
| Admin Username / School's Email | Ignored. These belong to the school, not the learner. |
| Teacher's Name | Split into first and last name, with a warning. |
| Subjects | `subject_codes`, matched against the school's subjects (recommendation 9, item P1-3). |
| Username | Ignored. Katon360 Classroom generates sign-in names. Keep it only as a *legacy username* for matching if Katon 360 accounts are being moved across. |
| Password | **Rejected and reported.** Teachers get an invitation or activation code instead. |
| ICT Admin Credential Username | Ignored until its purpose is known, then turned into a role assignment if it is needed. |

------------------------------------------------------------------------

## 9. Recommended changes to Katon360 Classroom (priority order)

**P0 — needed before a nationwide rollout**

1. **Done in the prototype — level-aware student import (C1).** Make `jhs_index_number` and `admission_year` required only for SHS. For Basic and JHS, require name, class and guardian phone, and add a likely-duplicate check on name, date of birth and guardian phone.
2. **Done in the prototype — sign-in for pupils without email (C2).** Stop making up email addresses. Generate activation codes and printable class sign-in slips, with optional guardian SMS. First sign-in sets a password or PIN.
3. **Onboarding batches (C5).** Add an `onboarding_batches` table and a table of row results. Add a batch history page at school and Super Admin level, and a downloadable error report.
4. **District and regional onboarding roles (C6).** Area-limited `onboarding.*` permissions, so district officers can submit schools and import for their district's schools.

**P1 — strongly recommended**

5. **Update modes (C4):** *add new only*, *add and update*, *update only*, matched on Student ID, index number, or teacher email or staff ID.
6. **Phone-only teachers (C3)** with SMS activation.
7. **Teacher subjects and classes at import (C7)**, checked against the school's subjects and classes for the session.
8. **Approval for large bulk school batches (C8).**
9. **National onboarding dashboard (C9):** progress by region, district and school.

**P2 — national end state**

10. API sync from school records systems and official school lists, and use of placement data for SHS 1, all subject to agreements.
11. Accept Katon 360 workbooks as in section 8.
12. Load-test national volumes against `cpback`'s chunked import jobs (C10). `BACKEND_PLAN.md` already sets a 5,000-student import as a test case. Add a test of a whole district's batches run at the same time.

> Each of these is a product change. Under the `cp` rules, each one must also update the product specification (sections 8, 10.1, 22, 23 and 61, plus the Change Log), `database/schema.sql`, the French, Portuguese and Spanish translations, and the matching `cpback` plan row.

------------------------------------------------------------------------

## 10. Verdict

| | Katon 360 today | Moodle | Katon360 Classroom today | Katon360 Classroom + section 9 |
|---|---|---|---|---|
| Ready for a nationwide rollout | No | Only with significant customisation and plugins | Nearly. C1 and C2 are fixed in the prototype; onboarding batches (C5) and district roles (C6) are still needed | **Yes** |

The best onboarding process is **Katon360 Classroom's layered model**:

- national reference data;
- coded schools with a profile-completion step;
- a guided school setup;
- a consistent import wizard;
- national learner identifiers.

To make it complete, add Moodle's **update modes and password handling**, Katon 360's **teacher-subject column**, and the three national additions: **district delegation, onboarding batches, and a progress dashboard**. That removes developers from routine onboarding, which is the main weakness of Katon 360. It also avoids Moodle's single-institution design, which doesn't fit a national school system.

------------------------------------------------------------------------

## 11. Questions to resolve

1. **Who owns school registration** in each country: the national team, regional directorates or district offices? Is approval required?
2. **Official data access:** can the WAEC and GES EMIS school lists, and BECE placement data, be shared with the platform, and under what agreement?
3. **Basic-school identity:** is there a national pupil identifier below JHS (for example from EMIS) that should be used instead of name, date of birth and guardian phone?
4. **Credentials for young pupils:** password, PIN or picture password for lower primary? Do guardians activate on the child's behalf?
5. **SMS cost and sender ID** for activation messages at national volume: who pays?
6. **What "ICT Admin Credential Username"** means in Katon 360, and whether Katon360 Classroom needs an ICT Coordinator role (already listed as a future role in spec section 8).
7. **Retention periods** for uploaded files and batch results.
8. **Rollout waves:** in what order do regions go, and what readiness counts as "onboarded" for a school (profile complete, teachers activated, a given share of students activated)?

------------------------------------------------------------------------

## Sources

- `katon360_onboarding_process_comparison.md` (Katon 360 AS-IS, Moodle overview).
- *Multi-Tenant LMS & Virtual Classroom — Frontend Product Specification.md*, sections 4, 4.1, 5, 5.1, 5.2, 8, 10, 10.1, 22, 23, 43, 61 and 62.
- `cp` code: `components/tables/import-wizard.tsx`, `components/admin/bulk-imports.tsx`, `app/(app)/super-admin/schools/import/page.tsx`, `app/(app)/school/setup/page.tsx`, `lib/actions.ts` (`createStudents`, `createTeachers`).
- `cpback/BACKEND_PLAN.md`: bulk import endpoints, the `bulk` queue (chunked at 500 rows, resumable), and the 5,000-student import exit criterion.
- Moodle Docs, Upload users: <https://docs.moodle.org/501/en/Upload_users>
- Moodle Docs, Add users: <https://docs.moodle.org/502/en/Add_users>
- Moodle Docs, Flat file enrolment and External database enrolment (docs.moodle.org), for the sync options.
