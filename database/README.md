# Database schema

[`schema.sql`](schema.sql) is the database behind Katon360 Classroom, for the Laravel API that replaces the prototype's in-browser store on the working version. It is written for **MySQL 8.0+ or MariaDB 10.6+**. It is checked by loading it into a fresh database: 133 tables and 367 foreign keys (MariaDB 10.11).

```bash
mysql -u root -e "CREATE DATABASE classroom_lms CHARACTER SET utf8mb4"
mysql -u root classroom_lms < database/schema.sql
```

Laravel's own tables (`sessions`, `cache`, `jobs`, `failed_jobs`) come from the framework's migrations and aren't repeated here. `schema.sql` is what cpback's migrations should produce (`php artisan schema:compare --only-migrated`).

## Keeping it up to date

The schema, the spec and `lib/types.ts` describe the same data. When a change adds, changes or removes an entity or a field, update in the same change:

1. `lib/types.ts` and the seed (bump `DB_VERSION`);
2. `database/schema.sql`: the table, its keys and a comment on anything not obvious;
3. this README's collection map, if a collection or table was added;
4. the spec, including its Change Log row.

Then reload `schema.sql` into an empty database to check it still runs.

The shared live demo (spec section 65.1) keeps its data in cpback's own `demo_*` tables: the seed's date plus the records people have changed, as JSON. Those tables hold demo copies, not the product's data model, so they are deliberately not in `schema.sql`, and cpback's `schema:compare` skips them.

## How tenancy works

- **One shared database.** Each school is a tenant: every row a school owns has `school_id`, and the API scopes every query to the signed-in user's school. The Super Administrator sees every school.
- **Academic records also carry `session_id`** (programmes, classes, subjects, enrollments, courses, assessments, live classes, attendance…), so one academic year's data never mixes with another's (spec section 7, section 60).
- **No country is hard-coded.** Each school has a country (`countries`), and its own timezone, currency and locale. Its official codes are rows in `school_identifiers`, typed by `school_identifier_schemes`. Ghana is the first country, seeded with its two schemes: the WAEC code (sign-in, username prefix) and the GES EMIS code (sign-in). Mozambique is the second, with one scheme, the ministry's school code (sign-in only), and `calendar_year` set because its school year is one calendar year. Money is stored as whole minor units (`*_minor`, pesewas for GHS) with its currency beside it.
- **Vacation Classes is a tenant too** (`schools.kind = 'vacation'`), one per country where it runs: `countries.vacation_classes` is the Super Admin's switch, and the generated `schools.vacation_country_id` keeps it to one workspace per country (spec section 49.1.0). A school student who registers for vacation classes gets a second `students` row, in the vacation workspace, for the same user.

## Sign-in names (spec section 10.1)

| Who | Signs in with | Column |
|---|---|---|
| Everyone | Platform username (`KTNC` + number, never changes; older `cp` names keep working) | `users.username` (unique) |
| Everyone with an email | Email | `users.email` (unique) |
| Students at schools with a WAEC code | School username `WAECCODE-NNNN-YY` | `students.school_username` (unique) |
| Teachers | Staff ID | `teachers.staff_number` (unique within a school; the password picks the account if two schools share one) |
| School administrators | Only the school's official code: its ministry code (GES EMIS in Ghana, Código da Escola in Mozambique…) or its WAEC code | `school_identifiers.value` for a scheme with `sign_in` (unique within the scheme) |

## Relationships

```mermaid
erDiagram
  countries ||--o{ regions : has
  countries ||--o{ school_identifier_schemes : defines
  schools ||--o{ school_identifiers : "official codes"
  school_identifier_schemes ||--o{ school_identifiers : types
  regions ||--o{ districts : has
  districts ||--o{ schools : has
  schools ||--o{ users : has
  countries ||--o{ users : "country administrators"
  countries ||--o| schools : "vacation workspace"
  roles ||--o{ users : "given to"
  roles }o--o{ permissions : role_permissions
  schools ||--o{ academic_years : has
  academic_years ||--o{ academic_sessions : has
  academic_sessions ||--o| vacation_batches : "is a batch"
  academic_sessions ||--o{ programmes : has
  programmes ||--o{ classes : has
  academic_sessions ||--o{ subjects : has
  users ||--o{ students : "is a"
  users ||--o{ teachers : "is a"
  students ||--o{ class_placements : "placed by"
  classes ||--o{ class_placements : contains
  schools ||--o{ school_categories : teaches
  schools ||--o{ school_levels : "class levels"
  academic_sessions ||--o{ promotion_runs : "filled by"
  promotion_runs ||--o{ promotion_outcomes : "one per student"
  students ||--o{ class_moves : "moves class"
  class_moves ||--o{ past_enrollments : "ended"
  students ||--o{ student_transfers : "transferred out"
  student_transfers ||--o{ student_transfer_transcripts : "shares"
  students ||--o{ tutor_chats : "asks the tutor"
  students ||--o| tutor_profiles : "tells the tutor how they learn"
  courses ||--o{ tutor_chats : "about"
  tutor_chats ||--o{ tutor_messages : "holds"
  courses ||--o{ flashcard_decks : "revised with"
  flashcard_decks ||--o{ flashcards : "holds"
  students ||--o{ flashcard_progress : "remembers"
  students ||--o{ flashcard_set_aside : "sets aside"
  student_transfer_transcripts ||--o{ student_transfer_transcript_subjects : "one per subject"
  teachers ||--o{ teaching_assignments : teaches
  subjects ||--o{ teaching_assignments : "taught in"
  students ||--o{ enrollments : "registers for"
  subjects ||--o{ courses : "taught as"
  classes ||--o{ courses : takes
  courses ||--o{ course_modules : "sections"
  course_modules ||--o{ content_items : contains
  content_items ||--o{ content_learning_statements : "outcomes and indicators"
  content_items ||--o| scorm_packages : "is a"
  scorm_packages ||--o{ scorm_scos : contains
  scorm_scos ||--o{ scorm_attempts : "run by learners"
  video_assets ||--o{ video_interaction_sets : "questions per lesson and version"
  content_items ||--o{ video_interaction_sets : has
  video_interaction_sets ||--o{ video_interactions : contains
  video_interactions ||--o{ video_interaction_options : has
  video_interactions ||--o{ video_interaction_attempts : "answered in"
  video_interaction_attempts ||--o{ video_interaction_attempt_options : "options chosen"
  video_interaction_sets ||--o{ video_progress : "one per student"
  courses ||--o{ assessments : has
  assessments ||--o{ assessment_questions : has
  question_bank |o--o{ assessment_questions : "copied into"
  assessments ||--o{ submissions : receives
  submissions ||--o{ submission_answers : has
  submissions ||--o{ submission_marks : "marked on the document"
  courses ||--o{ live_sessions : has
  live_sessions ||--o{ recordings : produces
  live_sessions ||--o{ attendance_records : records
  attendance_records ||--o{ attendance_segments : "stretches in the room"
  courses ||--o{ forum_threads : "forum"
  forum_threads ||--o{ forum_posts : has
  conversations ||--o{ messages : has
  conversations ||--o{ chat_meetings : "meetings asked for"
  messages ||--o{ message_reactions : has
  users ||--o| meeting_hours : "takes meetings"
  users ||--o{ flip_charts : owns
  flip_charts ||--o{ flip_chart_pages : has
  vacation_bundles ||--o{ vacation_registrations : "bought as"
  vacation_registrations ||--o{ payments : "paid by"
  vacation_registrations ||--o| vacation_join_codes : "personal join code"
  vacation_bulk_orders ||--o{ vacation_registrations : "groups"
  vacation_bulk_orders ||--o{ payments : "paid at once by"
```

## Table groups

| Group | Tables |
|---|---|
| Platform | `platform_settings`, `sequences`, `countries`, `regions`, `districts`, `catalogue_programmes`, `catalogue_subjects`, `catalogue_subject_programmes` |
| Tenants | `schools`, `school_categories`, `school_levels`, `school_identifier_schemes`, `school_identifiers`, `tenant_placements` |
| Access | `permissions`, `roles`, `role_permissions`, `users`, `user_activation_codes`, `password_reset_tokens`, `refresh_tokens`, `guardian_links` |
| Academic | `academic_years`, `academic_sessions`, `vacation_batches`, `catalogue_requests`, `programmes`, `teachers`, `classes`, `subjects`, `students`, `student_subject_interests`, `class_placements`, `promotion_runs`, `promotion_outcomes`, `class_moves`, `teaching_assignments`, `enrollments`, `past_enrollments`, `student_transfers`, `student_transfer_transcripts`, `student_transfer_transcript_subjects`, `tutor_profiles`, `tutor_chats`, `tutor_messages` |
| Files | `files` |
| LMS | `courses`, `course_modules`, `content_items`, `content_learning_statements`, `lesson_progress`, `library_topics`, `library_materials`, `library_progress`, `flashcard_decks`, `flashcards`, `flashcard_progress`, `flashcard_study_days`, `flashcard_set_aside` |
| SCORM | `scorm_packages`, `scorm_scos`, `scorm_attempts` |
| Interactive video | `video_assets`, `video_caption_tracks`, `video_interaction_sets`, `video_interactions`, `video_interaction_options`, `video_interaction_attempts`, `video_interaction_attempt_options`, `video_interaction_encounters`, `video_progress`, `video_interaction_suggestions`, `learning_events` |
| Assessments | `question_bank`, `assessments`, `assessment_questions`, `submissions`, `submission_answers`, `submission_marks` |
| Live classroom | `live_sessions`, `live_session_pauses`, `live_session_breakouts`, `live_session_removals`, `recordings`, `flip_charts`, `flip_chart_pages` |
| Attendance | `attendance_records`, `attendance_segments` |
| Communication | `notifications`, `notification_reads`, `email_outbox`, `sms_outbox`, `conversations`, `conversation_participants`, `messages`, `message_reads`, `message_attachments`, `message_reactions`, `chat_meetings`, `meeting_hours`, `meeting_hour_windows`, `forum_threads`, `forum_posts`, `forum_thread_reads`, `announcements`, `school_events` |
| Vacation Classes | `vacation_prices`, `vacation_price_classes`, `vacation_bundles`, `vacation_bundle_classes`, `vacation_bundle_subjects`, `vacation_bundle_plans`, `vacation_bundle_sizes`, `vacation_bulk_orders`, `vacation_registrations`, `vacation_registration_subjects`, `vacation_join_codes`, `vacation_incentives`, `vacation_incentive_awards`, `payments` |
| Audit | `audit_logs` |

## From the prototype's store to tables

The prototype keeps lists inside records (for example, who has read a notification). Here those lists are tables of their own.

| Prototype (`lib/data/seed.ts` `DB`) | Tables |
|---|---|
| `settings` | `platform_settings` (a single row) |
| `schools` (`branding`, `contentProtection`) | `schools` (`brand_*`, `*_downloads` columns) |
| `schools[].countryId` (else the region's country) | `schools.country_id` |
| `catalogueProgrammes[].countryId`, `catalogueSubjects[].countryId` (unset = Ghana) | `catalogue_programmes.country_id`, `catalogue_subjects.country_id` (codes unique per country) |
| `COUNTRIES`, `REGIONS[].countryId` in `lib/data/geography.ts` | `countries`, `regions.country_id` |
| `schools[].waecCode`, `schools[].emisCode` | `school_identifiers` (schemes `waec` and `ges_emis` in Ghana; `emisCode` is `ministry` in Mozambique) |
| `COUNTRIES[].waec`, `schoolCodeLabel` | Which `school_identifier_schemes` the country has, their names, and which categories must have each (`required_for`) |
| `COUNTRIES[].subregion`, `dialCode` | `countries.subregion`, `dial_code`. The length of phone numbers (`phoneDigits`, `trunkZero`) stays in code |
| `schools[].categories` | `school_categories` (one row per category) |
| `schools[].registrationMessage` | `schools.registration_email_text`, `registration_sms_text` |
| `COUNTRIES[].calendarYear` | `countries.calendar_year` |
| `COUNTRIES[].semesterCategories` | `countries.semester_categories` |
| Ghana as the only country (geography, GHS prices) | `countries`; `schools.country_id`, `timezone`, `currency`, `locale` |
| Prices and payments in cedis (`fee`, `price`, `amount`) | `*_minor` columns in pesewas, with `currency` |
| `roles[].permissions` | `permissions`, `role_permissions` |
| `users`, `passwords` | `users` (`password` is a hash; a random unusable one until the person chooses a password) |
| `activationCodes` | `user_activation_codes` (one per user, hash only) |
| `guardianLinks` | `guardian_links` (parent user ↔ student, with the relationship) |
| `users[].countryId` (country administrators) | `users.country_id` (spec section 9.2); the built-in `country_admin` role |
| `schools[].parentAccess` | `schools.parent_access` (set by the Super Administrator, spec section 22.3) |
| Interface language (`localStorage` `katon360-classroom-lang` in the prototype, per device) | `users.locale` (`en`, `fr`, `pt`, `es`), so the choice follows the person to every device |
| `academicSessions[].batch` | `vacation_batches` |
| `placements` | `class_placements` |
| `schools[].levels` (unset = the categories' ladder in `lib/promotion.ts`) | `school_levels` (one row per level, by position; the highest position is the school's one final year) |
| `schools[].progressionModel` (unset = from the categories) | `schools.progression_model` (set by the Super Administrator, spec section 22.4) |
| `students[].graduatedOn`, `cohortLabel`, `alumniAccessUntil` | `students.graduated_on`, `cohort_label`, `alumni_access_until` |
| `promotionRuns` (`outcomes`) | `promotion_runs`, `promotion_outcomes` |
| `classMoves` | `class_moves` (spec section 22.5) |
| `pastEnrollments` (`until`, `moveId`) | `past_enrollments` (`until_date`, `move_id`) |
| `enrollments[].from`, `until` | `enrollments.from_date`, `until_date` |
| `students[].transferredOn` | `students.transferred_on`; `status` = `transferred` |
| `students[].transferOutId`, `transferInId` | not columns: `student_transfers.from_student_id` / `to_student_id` |
| `studentTransfers` (`transcript[].subjects`) | `student_transfers`, `student_transfer_transcripts`, `student_transfer_transcript_subjects` (spec section 22.6) |
| `schools[].aiTutor` | `schools.ai_tutor` (set by the Super Administrator, spec section 30.3) |
| `tutorChats`, `tutorMessages` (`text`, `kind`, `refs`, `engine`) | `tutor_chats`, `tutor_messages` (`body`, `kind`, `refs` JSON, `engine`, token counts); the tutor's knowledge isn't stored (spec section 30.3) |
| `tutorProfiles` (`style`, `goal`); `tutorChats[].confidence`, `tutorChats[].struggles` | `tutor_profiles` (one per student); `tutor_chats.confidence`, `tutor_chats.struggles`. What the student told the tutor before starting (spec section 30.3.1) |
| None: the demo has no flashcards | `flashcard_decks` (`student_id` set on a student's own deck; its study settings), `flashcards` (`front_file_id`, `back_file_id` for pictures), `flashcard_progress` (one per student and card: gap, due date, times forgotten), `flashcard_study_days` (answers and new cards per student, course and day), `flashcard_set_aside` (cards a student left out, and until when; spec section 30.4) |
| `modules` | `course_modules` |
| `contents` (`learningOutcomes`, `learningIndicators`) | `content_items`, `content_learning_statements` |
| `contents[].scorm` | `scorm_packages`, `scorm_scos` |
| `contents[].refId` | `content_items.assessment_id` / `live_session_id` / `recording_id` |
| `scormAttempts` | `scorm_attempts` (the CMI data model as JSON) |
| `videoAssets` (`captions`) | `video_assets`, `video_caption_tracks`; `content_items.video_id` links a lesson to its video |
| `videoInteractionSets` | `video_interaction_sets` (one published per lesson, enforced by a unique key on a generated column) |
| `videoInteractions[].options` | `video_interactions`, `video_interaction_options` |
| `videoAttempts` (`response.optionIds`, `response.text`) | `video_interaction_attempts` (`answer_text`; unique per attempt number and per `client_attempt_id`), `video_interaction_attempt_options` |
| `videoProgress` (`encountered`, `skipped`, `watchedRanges`) | `video_progress` (`watched_ranges` as JSON, summary counts), `video_interaction_encounters` |
| `videoAiSuggestions` | `video_interaction_suggestions` (the suggested question as JSON until accepted) |
| `learningEvents` | `learning_events` |
| `assessments[].questions` | `assessment_questions` |
| `questionBank` | `question_bank` |
| `gradingSchemes` (`bands`) | `grading_schemes` (one per country, or a school's own), `grading_bands` |
| `submissions[].answers` | `submission_answers` |
| `submissions[].marks` | `submission_marks` (places as fractions of the page) |
| `liveSessions` (`pauses`, `breakouts`, `removedUserIds`, `controls`) | `live_sessions`, `live_session_pauses`, `live_session_breakouts`, `live_session_removals` |
| `attendance[].segments` | `attendance_segments` |
| `notifications[].readBy` | `notification_reads` |
| `notifications[].hiddenBy` | `notification_reads.hidden_at` (a person's own notification is deleted; a whole-school one is only hidden from whoever deleted it) |
| `emails` | `email_outbox` |
| `smsMessages` | `sms_outbox` (guardian alerts, one per student, class and kind; sign-in codes, with the code blanked out of the stored body) |
| `schools[].guardianAlerts` | `schools.guardian_alert_*` columns |
| `conversations[].participantIds`, `mutedBy`, `hiddenBy` | `conversation_participants` (`muted`, `hidden`) |
| `messages[].readBy` | `message_reads` |
| `messages[].attachments` | `message_attachments` (the file itself in `files`) |
| `messages[].reactions` | `message_reactions` |
| `messages[].call` | `messages.call_status`, `messages.call_seconds` |
| `chatMeetings` | `chat_meetings` |
| `meetingHours` (`windows`) | `meeting_hours`, `meeting_hour_windows` |
| `forumThreads[].readBy` | `forum_thread_reads` |
| `events` | `school_events` |
| `progress` | `lesson_progress` (course items) and `library_progress` (library materials) |
| `libraryTopics`, `libraryMaterials` | `library_topics`, `library_materials` |
| `students[].moocInterests`, `students[].moocHidden` | `student_subject_interests` (`kind` = interest / hidden) |
| `flipCharts[].pages` | `flip_chart_pages` (strokes as JSON) |
| `vacationPrices[].classIds` | `vacation_price_classes` |
| `vacationBundles` (`classIds`, `subjectIds`, `deletedAt`) | `vacation_bundle_classes`, `vacation_bundle_subjects`, `vacation_bundles.deleted_at` |
| `academicSessions[].batch.bundlePlans` (`sizes`) | `vacation_bundle_plans`, `vacation_bundle_sizes` |
| `vacationRegistrations` (`subjectIds`, `payment`) | `vacation_registration_subjects`, `payments`; a personal join code is `vacation_join_codes` (spec section 49.1.4.2) |
| `vacationIncentives`, `vacationIncentiveAwards` | `vacation_incentives`, `vacation_incentive_awards` (spec section 49.1.6) |
| `users[].avatarUrl` | `users.avatar_file_id` |
| School head chosen from staff | `school_document_settings.head_user_id` |
| `vacationBulkOrders` (`registrationIds`, `payment`) | `vacation_bulk_orders`, `vacation_registrations.bulk_order_id`, `payments.bulk_order_id` (spec section 49.1.4.1) |
| `settings.vacationCountries` | `countries.vacation_classes` (spec section 49.1.0) |
| Uploaded files (data URLs and IndexedDB in the prototype) | `files`, referenced by `file_id` columns |
| Analytics time series (synthesised in the prototype) | `analytics_daily_school`, `analytics_daily_course` (BACKEND_PLAN.md section 14) |
| Mobile incremental sync (BACKEND_PLAN.md section 16) | `sync_counters`, `sync_changes` |

**Not stored in the database:**
- `schools[].stats`: headline counts for schools the prototype doesn't load in full. The API computes them.
- The teacher's camera background: remembered on the teacher's own device.
- The live room's moment-to-moment state (who's on stage, hands raised, the laser pointer): it travels through the live video provider. The whiteboard is the exception: it is kept in `flip_charts` (as the class's draft, `draft_live_session_id`) and `flip_chart_pages` while the teacher writes.
- Katon360 Classroom Open course recommendations: they come from Open's partner API, cached for 24 hours (spec section 49.2). Katon360 Classroom Open has **its own, separate database**, in `database/` of the [cpopen repository](https://github.com/Techmawu-Solutions/cpopen).
- The one-session-per-person rule: the video provider enforces it, because a second connection with the same identity replaces the first.
