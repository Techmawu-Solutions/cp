-- =============================================================================
-- ClassRoom LMS Project — database schema
-- =============================================================================
-- Target: MySQL 8.0+ or MariaDB 10.6+ (utf8mb4). One shared database: every
-- tenant-owned row carries school_id, and every academic row also carries
-- session_id, so a school only ever sees its own data and academic years never
-- mix (spec section 3, section 7, section 60).
--
-- This file is the source of truth for the data model behind the prototype's
-- types (lib/types.ts). Keep it in step with the spec: when an entity or field
-- is added, changed or removed, update this file and database/README.md in the
-- same change. Laravel's own framework tables (sessions, cache, jobs,
-- failed_jobs) are created by the framework and are not listed here.
--
-- Conventions
--   * id BIGINT UNSIGNED AUTO_INCREMENT on every table; foreign keys end in _id.
--   * Times are DATETIME in UTC; plain dates are DATE.
--   * Money is a whole number of minor units (pesewas for GHS) in a BIGINT
--     *_minor column, with its ISO 4217 currency beside it.
--   * Nothing is hard-coded to one country: each school has a country,
--     timezone, currency and locale, and its official codes (WAEC, GES EMIS)
--     are rows in school_identifiers. Ghana is the first country.
--   * Lists the prototype keeps inside a record (read-by lists, class lists,
--     outcomes…) are separate tables here. JSON is used only where the shape
--     belongs to something else: SCORM's CMI data, question options, whiteboard
--     strokes.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- 1. Platform: settings, geography, catalogue (spec section 4, section 17.1)
-- -----------------------------------------------------------------------------

CREATE TABLE platform_settings (
  id                        TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  platform_name             VARCHAR(120) NOT NULL DEFAULT 'Katon360 Classroom',
  support_email             VARCHAR(190) NOT NULL,
  allow_self_registration   BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_mode          BOOLEAN NOT NULL DEFAULT FALSE,
  max_upload_mb             INT UNSIGNED NOT NULL DEFAULT 200,
  -- The largest class capacity a school, and a Vacation Classes workspace, may set (spec section 18).
  max_class_capacity        INT UNSIGNED NOT NULL DEFAULT 200,
  max_vacation_class_capacity INT UNSIGNED NOT NULL DEFAULT 1000,
  recording_retention_days  INT UNSIGNED NOT NULL DEFAULT 365,
  -- Students see subject-matched courses from Katon360 Classroom Open (spec section 49.2).
  mooc_recommendations      BOOLEAN NOT NULL DEFAULT TRUE,
  -- Katon AI Tutor may explain from general subject knowledge when no lesson covers the question (spec section 30.3).
  tutor_general_knowledge   BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at                DATETIME NULL,
  CONSTRAINT platform_settings_single_row CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Countries the platform serves. Each names its own first- and second-level
-- divisions, so analytics read "Region / District" in Ghana and
-- "Province / District" in Mozambique.
CREATE TABLE countries (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code             CHAR(2)     NOT NULL UNIQUE,          -- ISO 3166-1 alpha-2, e.g. GH
  name             VARCHAR(80) NOT NULL,
  currency         CHAR(3)     NOT NULL,                 -- ISO 4217, e.g. GHS
  default_locale   VARCHAR(10) NOT NULL DEFAULT 'en',
  default_timezone VARCHAR(64) NOT NULL,                 -- IANA, e.g. Africa/Accra
  region_label     VARCHAR(40) NOT NULL DEFAULT 'Region',
  district_label   VARCHAR(40) NOT NULL DEFAULT 'District',
  subregion        VARCHAR(40) NOT NULL,                 -- groups the country lists, e.g. West Africa
  dial_code        VARCHAR(5)  NOT NULL,                 -- fills in phone numbers, e.g. +233
  -- TRUE when the school year is one calendar year and is named by it ("2027"),
  -- as in Mozambique; FALSE when it crosses two ("2026/2027").
  calendar_year    BOOLEAN NOT NULL DEFAULT FALSE,
  -- The school categories that run semesters; the others run terms (spec section 6.3).
  -- A new school's session_structure starts from it.
  semester_categories SET('SHS','JHS','Primary','TVET','College','University') NOT NULL DEFAULT 'College,University',
  -- Vacation Classes run here (spec section 49.1.0). Set by the Super Admin only.
  -- Off: the country leaves the public page and takes no new registrations;
  -- its vacation workspace and records stay.
  vacation_classes BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE regions (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(80)  NOT NULL,
  capital    VARCHAR(80)  NOT NULL,
  UNIQUE KEY regions_country_name (country_id, name),
  CONSTRAINT regions_country FOREIGN KEY (country_id) REFERENCES countries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE districts (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  region_id  BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(120) NOT NULL,
  UNIQUE KEY districts_region_name (region_id, name),
  CONSTRAINT districts_region FOREIGN KEY (region_id) REFERENCES regions (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The programmes and subjects every school picks from, so names and codes
-- match across tenants (spec section 17.1).
CREATE TABLE catalogue_programmes (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- Each country has its own catalogue; its schools choose only from it (spec section 17.1).
  country_id  BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  code        VARCHAR(20)  NOT NULL,
  description TEXT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  UNIQUE KEY catalogue_programmes_country_code (country_id, code),
  CONSTRAINT catalogue_programmes_country FOREIGN KEY (country_id) REFERENCES countries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE catalogue_subjects (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- Each country has its own catalogue; its schools choose only from it (spec section 17.1).
  country_id  BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  code        VARCHAR(20)  NOT NULL,
  description TEXT NULL,
  category    ENUM('core','elective') NOT NULL,
  -- The kinds of school that teach it, comma-separated as in school_categories (e.g. 'Primary,JHS'); NULL for every kind.
  school_categories VARCHAR(60) NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  UNIQUE KEY catalogue_subjects_country_code (country_id, code),
  CONSTRAINT catalogue_subjects_country FOREIGN KEY (country_id) REFERENCES countries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which catalogue programmes an elective usually belongs to.
CREATE TABLE catalogue_subject_programmes (
  catalogue_subject_id   BIGINT UNSIGNED NOT NULL,
  catalogue_programme_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (catalogue_subject_id, catalogue_programme_id),
  CONSTRAINT csp_subject   FOREIGN KEY (catalogue_subject_id)   REFERENCES catalogue_subjects (id)   ON DELETE CASCADE,
  CONSTRAINT csp_programme FOREIGN KEY (catalogue_programme_id) REFERENCES catalogue_programmes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. Tenants: schools (spec section 3, section 5, section 49.1)
-- -----------------------------------------------------------------------------

CREATE TABLE schools (
  id                           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- 'vacation' is the platform-run Vacation Classes workspace (spec section 49.1): one per country (section 49.1.0).
  kind                         ENUM('school','vacation') NOT NULL DEFAULT 'school',
  name                         VARCHAR(190) NOT NULL,
  short_name                   VARCHAR(15)  NOT NULL,
  -- The sender ID phones show on the school's texts, exactly as typed (spec section 5); NULL = the country's (sms_providers.sender_id).
  sms_name                     VARCHAR(11)  NULL,
  -- What the school teaches (one or more categories) is in school_categories.
  ownership                    ENUM('public','private') NOT NULL,
  -- Official codes (WAEC, GES EMIS) are in school_identifiers.
  country_id                   BIGINT UNSIGNED NOT NULL,
  -- Defaults for everyone at the school, taken from the country when the school is created.
  timezone                     VARCHAR(64) NOT NULL,           -- IANA, e.g. Africa/Accra
  currency                     CHAR(3)     NOT NULL,           -- ISO 4217, e.g. GHS
  locale                       VARCHAR(10) NOT NULL DEFAULT 'en',
  -- NULL until known: an import may leave them out, and the school fills them in at its first sign-in (spec sections 5.1 and 5.2).
  region_id                    BIGINT UNSIGNED NULL,
  district_id                  BIGINT UNSIGNED NULL,
  address                      VARCHAR(255) NULL,
  phone                        VARCHAR(20)  NULL,
  email                        VARCHAR(190) NULL,
  website                      VARCHAR(255) NULL,
  -- What the school calls the junior high exam number, outside Ghana (spec section 22.1); NULL = the usual name.
  exam_number_name             VARCHAR(60)  NULL,
  logo_color                   CHAR(7) NOT NULL DEFAULT '#2563eb',
  logo_file_id                 BIGINT UNSIGNED NULL,          -- spec section 5.3; its link is added with the report card tables
  brand_primary                CHAR(7) NULL,
  brand_sidebar                CHAR(7) NULL,
  -- Content protection (spec section 5.2): recordings are watch-only unless allowed.
  student_recording_downloads  BOOLEAN NOT NULL DEFAULT FALSE,
  teacher_recording_downloads  BOOLEAN NOT NULL DEFAULT FALSE,
  student_document_downloads   BOOLEAN NOT NULL DEFAULT TRUE,
  -- How much the school may keep in files, in MB; NULL = the platform's usual limit, 0 = no limit (spec section 26).
  storage_quota_mb             INT UNSIGNED NULL,
  session_structure            ENUM('semester','term','vacation') NOT NULL DEFAULT 'semester',
  -- Vacation Classes: text a student's guardian when they miss or leave a live class (spec section 49.1.8).
  guardian_alerts_enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  guardian_alert_late_minutes  TINYINT UNSIGNED NOT NULL DEFAULT 10,
  guardian_alert_away_minutes  TINYINT UNSIGNED NOT NULL DEFAULT 5,
  -- Vacation Classes: remind people who registered but haven't paid, by SMS and email,
  -- 3 hours and 24 hours after they registered (spec section 49.1.4.4).
  payment_reminders_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  -- Vacation Classes: the coordinator's own words once a place is confirmed, with fields such as
  -- {first_name}; NULL = the standard receipt email and text (spec section 49.1.4.7).
  registration_email_text      TEXT NULL,
  registration_sms_text        VARCHAR(480) NULL,
  -- Parents may sign in and follow their wards (spec section 22.3). Set by the Super
  -- Administrator at onboarding (default: on when it runs Primary or JHS); never by the school.
  parent_access                BOOLEAN NOT NULL DEFAULT FALSE,
  -- Katon AI Tutor for the school's students (spec section 30.3); set by the Super Administrator.
  ai_tutor                     BOOLEAN NOT NULL DEFAULT FALSE,
  -- How students move on each year (spec section 22.4), set by the Super Administrator:
  -- 'cohort' = classes move up a level together (Basic, JHS, SHS, most TVET);
  -- 'credit' = each student progresses on their own results (universities, most colleges).
  -- Taken from the categories when the school is created: 'credit' only when all are College or University.
  progression_model            ENUM('cohort','credit') NOT NULL DEFAULT 'cohort',
  status                       ENUM('active','suspended','pending','archived') NOT NULL DEFAULT 'pending',
  onboarded_on                 DATE NULL,
  created_at                   DATETIME NULL,
  updated_at                   DATETIME NULL,
  -- At most one vacation workspace per country (NULL for ordinary schools, which don't clash).
  vacation_country_id          BIGINT UNSIGNED AS (CASE WHEN kind = 'vacation' THEN country_id END) STORED,
  UNIQUE KEY schools_one_vacation_per_country (vacation_country_id),
  KEY schools_country_idx (country_id),
  KEY schools_region_idx (region_id),
  KEY schools_district_idx (district_id),
  KEY schools_ownership_idx (ownership),
  CONSTRAINT schools_country  FOREIGN KEY (country_id)  REFERENCES countries (id),
  CONSTRAINT schools_region   FOREIGN KEY (region_id)   REFERENCES regions (id),
  CONSTRAINT schools_district FOREIGN KEY (district_id) REFERENCES districts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What a school teaches: one or more categories, e.g. Primary + JHS or SHS + TVET (spec section 5).
-- They decide its default class levels, which codes it needs and what is recorded about its students.
CREATE TABLE school_categories (
  school_id  BIGINT UNSIGNED NOT NULL,
  -- 'Primary' is shown as "Basic School (Primary 1–6)".
  category   ENUM('SHS','JHS','Primary','TVET','College','University') NOT NULL,
  PRIMARY KEY (school_id, category),
  KEY school_categories_category_idx (category),
  CONSTRAINT school_categories_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The school's class levels, lowest first (spec section 22.4): Basic 1–6, JHS 1–3,
-- SHS 1–3 or Level 100–400 by default, created from the categories with the school.
-- Promotion moves each class one position up, except from the final year, whose
-- students graduate. A school has one final year: its highest position. A school
-- that runs Basic and JHS together has both on one ladder. classes.level holds the name a class had when it was set,
-- so closed sessions keep their levels when the ladder changes later.
CREATE TABLE school_levels (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(30) NOT NULL,
  position   SMALLINT UNSIGNED NOT NULL,      -- 1 = lowest
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  UNIQUE KEY school_levels_school_name (school_id, name),
  UNIQUE KEY school_levels_school_position (school_id, position),
  CONSTRAINT school_levels_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kinds of official school code in each country (Ghana: the WAEC code and the
-- GES EMIS code). A scheme says what its codes are used for, so another
-- country's codes work without code changes (spec section 10.1):
--   * sign_in: school administrators sign in with this code;
--   * prefixes_usernames: student school usernames start with it.
CREATE TABLE school_identifier_schemes (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id         BIGINT UNSIGNED NOT NULL,
  code               VARCHAR(40)  NOT NULL,          -- e.g. waec, ges_emis
  name               VARCHAR(80)  NOT NULL,          -- e.g. "WAEC code", "GES EMIS code"
  pattern            VARCHAR(120) NULL,              -- validation regex, e.g. ^[0-9]{7}$
  sign_in            BOOLEAN NOT NULL DEFAULT FALSE,
  prefixes_usernames BOOLEAN NOT NULL DEFAULT FALSE,
  -- The categories (school_categories.category) whose schools must have this code: those that sit
  -- WAEC exams for the WAEC code. '' = optional for every school.
  required_for       SET('SHS','JHS','Primary','TVET','College','University') NOT NULL DEFAULT '',
  UNIQUE KEY school_identifier_schemes_code (country_id, code),
  CONSTRAINT sis_country FOREIGN KEY (country_id) REFERENCES countries (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A school's official codes. Each code is unique within its scheme: sign-in
-- codes identify the school, and username prefixes must not collide. A school
-- without a code yet simply has no row (spec section 5.2).
CREATE TABLE school_identifiers (
  school_id  BIGINT UNSIGNED NOT NULL,
  scheme_id  BIGINT UNSIGNED NOT NULL,
  value      VARCHAR(40) NOT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (school_id, scheme_id),
  UNIQUE KEY school_identifiers_value (scheme_id, value),
  CONSTRAINT si_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT si_scheme FOREIGN KEY (scheme_id) REFERENCES school_identifier_schemes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which database holds each school's rows (cpback BACKEND_PLAN.md decision D1).
-- Every school is in the shared database ('default') for now; moving a large
-- school to a database of its own later means copying its rows and changing
-- this one row.
CREATE TABLE tenant_placements (
  school_id  BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  connection VARCHAR(64) NOT NULL DEFAULT 'default',   -- the API's database connection name
  region     VARCHAR(32) NULL,                         -- data region, once there is more than one
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  CONSTRAINT tenant_placements_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. Access: permissions, roles, users (spec sections 8–10.1)
-- -----------------------------------------------------------------------------

-- Permission keys such as 'students.view' or 'scorm.export' (lib/permissions.ts).
CREATE TABLE permissions (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `key`       VARCHAR(80)  NOT NULL UNIQUE,
  group_key   VARCHAR(40)  NOT NULL,
  label       VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The UI checks permissions, never role names, so custom roles need no code.
CREATE TABLE roles (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `key`       VARCHAR(60)  NOT NULL UNIQUE,
  name        VARCHAR(120) NOT NULL,
  description TEXT NULL,
  -- Built-in roles can have their permissions edited but can't be deleted.
  is_system   BOOLEAN NOT NULL DEFAULT FALSE,
  -- Platform roles (Super Admin, national officers) aren't tied to a school.
  scope       ENUM('platform','school') NOT NULL,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  role_id       BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT rp_role       FOREIGN KEY (role_id)       REFERENCES roles (id)       ON DELETE CASCADE,
  CONSTRAINT rp_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  -- NULL for platform-level users (Super Admin, country administrators, national officers).
  school_id           BIGINT UNSIGNED NULL,
  -- Platform users only: the one country they are limited to (spec section 9.2).
  -- Set for country administrators; NULL means every country.
  country_id          BIGINT UNSIGNED NULL,
  -- Every user has exactly one role (spec section 9).
  role_id             BIGINT UNSIGNED NOT NULL,
  -- A person's name is asked for in parts (first, middle, last); name is the
  -- three joined, kept in step by the API, for display and search.
  first_name          VARCHAR(80)  NOT NULL,
  middle_name         VARCHAR(80)  NULL,
  last_name           VARCHAR(80)  NOT NULL,
  name                VARCHAR(190) NOT NULL,
  -- NULL for anyone without one, most often students. Never made up: they first
  -- sign in with a one-time code (user_activation_codes).
  email               VARCHAR(190) NULL UNIQUE,
  -- Platform username ('KTNC' + number; older 'cp' names keep working): generated,
  -- unique platform-wide, never changed (spec section 10.1).
  username            VARCHAR(40)  NOT NULL UNIQUE,
  phone               VARCHAR(20)  NULL,
  password            VARCHAR(255) NOT NULL,
  status              ENUM('active','invited','disabled') NOT NULL DEFAULT 'invited',
  email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  locale              VARCHAR(10)  NOT NULL DEFAULT 'en',   -- interface language: en, fr, pt, es (spec section 50.2)
  timezone            VARCHAR(64)  NULL,                    -- IANA; NULL = the school's timezone
  avatar_color        CHAR(7) NOT NULL DEFAULT '#64748b',
  -- Profile photo (spec Profile). The link to files is added after files exists.
  avatar_file_id      BIGINT UNSIGNED NULL,
  last_active_at      DATETIME NULL,
  -- When a student was asked whether they have a Vacation Classes account of
  -- their own to join with this one (spec section 10.1.1). NULL: not asked yet.
  vacation_link_asked_at DATETIME NULL,
  remember_token      VARCHAR(100) NULL,
  -- Two-step sign-in (spec section 10.1): the authenticator secret and the
  -- recovery codes (hashed), both encrypted by the application. Required for
  -- the Super Administrator and Country Administrators. Confirmed once the
  -- first code was typed; until then it isn't in force.
  two_factor_secret         TEXT NULL,
  two_factor_recovery_codes TEXT NULL,
  two_factor_confirmed_at   DATETIME NULL,
  created_at          DATETIME NULL,
  updated_at          DATETIME NULL,
  KEY users_school_role_idx (school_id, role_id),
  -- Who was active lately (the dashboards' "active in the last 7 days").
  KEY users_active_idx (last_active_at),
  CONSTRAINT users_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT users_country FOREIGN KEY (country_id) REFERENCES countries (id),
  CONSTRAINT users_role    FOREIGN KEY (role_id)    REFERENCES roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One-time sign-in codes for students and parents without an email (spec sections 10.1 and 22.3). The
-- school prints them on slips or texts them to guardians; the student uses one to
-- choose a password. One row per user: a new code replaces the old one. Only the
-- hash is kept, and the code stops working once used, expired (14 days; 24 hours when it replaces a password) or after
-- 5 wrong tries.
CREATE TABLE user_activation_codes (
  user_id    BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  code_hash  VARCHAR(255) NOT NULL,
  attempts   TINYINT UNSIGNED NOT NULL DEFAULT 0,   -- wrong tries since it was issued
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  issued_by  BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  CONSTRAINT uac_user   FOREIGN KEY (user_id)   REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT uac_issuer FOREIGN KEY (issued_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Usernames of accounts joined with another one (spec section 10.1.1): a
-- student's own Vacation Classes account becomes part of the one their school
-- gave them, and its old username still signs them in. Never given out again.
CREATE TABLE former_usernames (
  username   VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL,
  KEY former_usernames_user_idx (user_id),
  CONSTRAINT former_usernames_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE password_reset_tokens (
  email      VARCHAR(190) NOT NULL PRIMARY KEY,
  token      VARCHAR(255) NOT NULL,
  created_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The mobile app's refresh tokens (cpback BACKEND_PLAN.md decision D4). Each
-- sign-in on a device starts a family; every refresh uses up its token and
-- issues the next one. A used token presented again means it was copied, so
-- the whole family is revoked. The web uses cookie sessions instead.
CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NOT NULL,
  family_id   CHAR(36) NOT NULL,                -- one sign-in on one device
  token_hash  CHAR(64) NOT NULL UNIQUE,         -- SHA-256; the token itself is never stored
  device_name VARCHAR(120) NULL,
  expires_at  DATETIME NOT NULL,                -- 30 days after it was issued
  used_at     DATETIME NULL,                    -- exchanged for the next token
  revoked_at  DATETIME NULL,                    -- signed out, or the family was revoked
  created_at  DATETIME NULL,
  KEY refresh_tokens_family_idx (family_id),
  KEY refresh_tokens_user_idx (user_id),
  CONSTRAINT refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Counters handed out under a row lock (spec section 10.1): 'platform_username'
-- numbers every user's cp username. Never worked out from existing rows, so two
-- accounts created at once can't get the same number.
CREATE TABLE sequences (
  name       VARCHAR(60) NOT NULL PRIMARY KEY,
  last_value BIGINT UNSIGNED NOT NULL,
  updated_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. Academic structure (spec section 6, sections 17–23)
-- -----------------------------------------------------------------------------

CREATE TABLE academic_years (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(20) NOT NULL,           -- "2026/2027", or "2027" where countries.calendar_year
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  UNIQUE KEY academic_years_school_name (school_id, name),
  CONSTRAINT academic_years_school FOREIGN KEY (school_id) REFERENCES schools (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A semester, term or vacation batch. One per school is 'active' at a time.
CREATE TABLE academic_sessions (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  academic_year_id BIGINT UNSIGNED NOT NULL,
  type             ENUM('semester','term','vacation') NOT NULL,
  name             VARCHAR(60) NOT NULL,       -- "Semester 1", "Term 2", "Batch 3"
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  status           ENUM('active','upcoming','closed') NOT NULL DEFAULT 'upcoming',
  -- When it was made active, and the session that activation closed. The Super
  -- Administrator may undo an activation for 24 hours while nothing has been
  -- recorded in this session (spec section 6.5).
  activated_at        DATETIME NULL,
  replaced_session_id BIGINT UNSIGNED NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  KEY academic_sessions_school_status_idx (school_id, status),
  CONSTRAINT academic_sessions_school FOREIGN KEY (school_id)        REFERENCES schools (id),
  CONSTRAINT academic_sessions_year   FOREIGN KEY (academic_year_id) REFERENCES academic_years (id),
  CONSTRAINT academic_sessions_replaced FOREIGN KEY (replaced_session_id) REFERENCES academic_sessions (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vacation Classes run in batches; each batch is a session of the vacation
-- workspace with a registration window and, once closed, a close-out (Section 49.1.7).
CREATE TABLE vacation_batches (
  session_id            BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  number                INT UNSIGNED NOT NULL,
  registration_opens    DATE NULL,
  registration_closes   DATE NULL,
  closed_at             DATETIME NULL,
  closed_by             BIGINT UNSIGNED NULL,
  -- Students keep read-only access until then; NULL = no time limit.
  access_until          DATE NULL,
  students_completed    INT UNSIGNED NULL,
  unpaid_cancelled      INT UNSIGNED NULL,
  teachers_released     INT UNSIGNED NULL,
  teachers_deactivated  INT UNSIGNED NULL,
  reports_sent          BOOLEAN NOT NULL DEFAULT FALSE,
  invited_to_session_id BIGINT UNSIGNED NULL,
  -- Teacher pay (Section 49.1.5): the batch's rate per hour of live class held,
  -- unless a teacher has their own in vacation_teacher_rates.
  teacher_hourly_rate_minor INT UNSIGNED NULL,
  -- The public Vacation Classes page lists the batch's teachers (name, photo, subjects).
  show_teachers         BOOLEAN NOT NULL DEFAULT TRUE,
  -- The fewest subjects a registration may have, compulsory ones included,
  -- before it can be paid for (spec section 49.1.3).
  min_subjects          TINYINT UNSIGNED NOT NULL DEFAULT 1,
  -- A percentage added to every subject fee (Section 49.1.3). vacation_prices and
  -- vacation_bundles keep the fees without it; registrations keep the amount with it.
  markup_percent        DECIMAL(5,2) UNSIGNED NOT NULL DEFAULT 0,
  -- A fee for each subject, or a price for a number of them (vacation_bundle_plans).
  -- New registrations follow it; earlier ones keep their amount.
  price_by              ENUM('subject','bundle') NOT NULL DEFAULT 'subject',
  CONSTRAINT vacation_batches_session FOREIGN KEY (session_id)            REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT vacation_batches_closer  FOREIGN KEY (closed_by)             REFERENCES users (id),
  CONSTRAINT vacation_batches_invited FOREIGN KEY (invited_to_session_id) REFERENCES academic_sessions (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A school's request for a programme or subject missing from the catalogue (Section 17.2).
CREATE TABLE catalogue_requests (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id    BIGINT UNSIGNED NOT NULL,
  kind         ENUM('programme','subject') NOT NULL,
  name         VARCHAR(120) NOT NULL,
  code         VARCHAR(20)  NOT NULL,
  description  TEXT NULL,
  reason       TEXT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  status       ENUM('pending','approved','declined') NOT NULL DEFAULT 'pending',
  resolved_at  DATETIME NULL,
  resolved_by  BIGINT UNSIGNED NULL,
  note         TEXT NULL,
  -- The catalogue entry created (or matched) when approved.
  catalogue_programme_id BIGINT UNSIGNED NULL,
  catalogue_subject_id   BIGINT UNSIGNED NULL,
  created_at   DATETIME NULL,
  updated_at   DATETIME NULL,
  KEY catalogue_requests_status_idx (status),
  CONSTRAINT catalogue_requests_school    FOREIGN KEY (school_id)              REFERENCES schools (id),
  CONSTRAINT catalogue_requests_requester FOREIGN KEY (requested_by)           REFERENCES users (id),
  CONSTRAINT catalogue_requests_resolver  FOREIGN KEY (resolved_by)            REFERENCES users (id),
  CONSTRAINT catalogue_requests_programme FOREIGN KEY (catalogue_programme_id) REFERENCES catalogue_programmes (id),
  CONSTRAINT catalogue_requests_subject   FOREIGN KEY (catalogue_subject_id)   REFERENCES catalogue_subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE programmes (
  id                     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id              BIGINT UNSIGNED NOT NULL,
  session_id             BIGINT UNSIGNED NOT NULL,
  catalogue_programme_id BIGINT UNSIGNED NULL,
  name                   VARCHAR(120) NOT NULL,
  code                   VARCHAR(20)  NOT NULL,
  description            TEXT NULL,
  status                 ENUM('active','inactive') NOT NULL DEFAULT 'active',
  -- Vacation Classes: the "All programmes" row of year groups for every programme, never a student's choice (spec section 49.1.4).
  covers_all             TINYINT(1) NOT NULL DEFAULT 0,
  created_at             DATETIME NULL,
  updated_at             DATETIME NULL,
  UNIQUE KEY programmes_session_code (session_id, code),
  KEY programmes_school_idx (school_id),
  CONSTRAINT programmes_school    FOREIGN KEY (school_id)              REFERENCES schools (id),
  CONSTRAINT programmes_session   FOREIGN KEY (session_id)             REFERENCES academic_sessions (id),
  CONSTRAINT programmes_catalogue FOREIGN KEY (catalogue_programme_id) REFERENCES catalogue_programmes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE teachers (
  id                      BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                 BIGINT UNSIGNED NOT NULL,
  school_id               BIGINT UNSIGNED NOT NULL,
  -- Staff ID collected from the teacher; also a sign-in name (spec section 10.1).
  staff_number            VARCHAR(40) NOT NULL,
  title                   ENUM('Mr.','Mrs.','Ms.','Dr.','Rev.') NOT NULL,
  first_name              VARCHAR(80) NOT NULL,
  middle_name             VARCHAR(80) NULL,
  last_name               VARCHAR(80) NOT NULL,
  gender                  ENUM('M','F') NOT NULL,
  specialization          VARCHAR(120) NULL,
  phone                   VARCHAR(20) NULL,
  status                  ENUM('active','on_leave','inactive') NOT NULL DEFAULT 'active',
  -- Granted by a school administrator; recordings are watch-only otherwise.
  can_download_recordings BOOLEAN NOT NULL DEFAULT FALSE,
  created_at              DATETIME NULL,
  updated_at              DATETIME NULL,
  UNIQUE KEY teachers_user_school (user_id, school_id),
  UNIQUE KEY teachers_school_staff (school_id, staff_number),
  KEY teachers_staff_idx (staff_number),
  CONSTRAINT teachers_user   FOREIGN KEY (user_id)   REFERENCES users (id),
  CONSTRAINT teachers_school FOREIGN KEY (school_id) REFERENCES schools (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE classes (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  session_id       BIGINT UNSIGNED NOT NULL,
  programme_id     BIGINT UNSIGNED NOT NULL,
  name             VARCHAR(60) NOT NULL,      -- "SHS 2 Science A"
  level            VARCHAR(30) NOT NULL,      -- "SHS 2": a school_levels name (kept as text; see school_levels)
  class_teacher_id BIGINT UNSIGNED NULL,
  capacity         INT UNSIGNED NOT NULL DEFAULT 45,
  status           ENUM('active','inactive') NOT NULL DEFAULT 'active',
  -- A cover picture (files.purpose 'thumbnail'); a session copy shares it.
  thumbnail_file_id BIGINT UNSIGNED NULL,
  -- Vacation Classes: the full class this one was made by itself to continue (spec section 49.1.4.2).
  overflow_of_id   BIGINT UNSIGNED NULL,
  -- Vacation Classes: a teaching group of this year group, for a subject split by programme. Never listed as a class (spec section 49.1.5).
  group_of_id      BIGINT UNSIGNED NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY classes_session_name (session_id, name),
  KEY classes_school_idx (school_id),
  CONSTRAINT classes_school    FOREIGN KEY (school_id)        REFERENCES schools (id),
  CONSTRAINT classes_session   FOREIGN KEY (session_id)       REFERENCES academic_sessions (id),
  CONSTRAINT classes_programme FOREIGN KEY (programme_id)     REFERENCES programmes (id),
  CONSTRAINT classes_teacher   FOREIGN KEY (class_teacher_id) REFERENCES teachers (id) ON DELETE SET NULL,
  CONSTRAINT classes_overflow  FOREIGN KEY (overflow_of_id)   REFERENCES classes (id) ON DELETE SET NULL,
  CONSTRAINT classes_group_of  FOREIGN KEY (group_of_id)      REFERENCES classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subjects (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id            BIGINT UNSIGNED NOT NULL,
  session_id           BIGINT UNSIGNED NOT NULL,
  catalogue_subject_id BIGINT UNSIGNED NULL,
  -- Electives belong to a programme; core subjects don't.
  programme_id         BIGINT UNSIGNED NULL,
  name                 VARCHAR(120) NOT NULL,
  code                 VARCHAR(20)  NOT NULL,
  description          TEXT NULL,
  color                CHAR(7) NOT NULL DEFAULT '#2563eb',
  -- A cover picture (files.purpose 'thumbnail'); a session copy shares it.
  thumbnail_file_id    BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  UNIQUE KEY subjects_session_code (session_id, code),
  KEY subjects_school_idx (school_id),
  CONSTRAINT subjects_school    FOREIGN KEY (school_id)            REFERENCES schools (id),
  CONSTRAINT subjects_session   FOREIGN KEY (session_id)           REFERENCES academic_sessions (id),
  CONSTRAINT subjects_catalogue FOREIGN KEY (catalogue_subject_id) REFERENCES catalogue_subjects (id),
  CONSTRAINT subjects_programme FOREIGN KEY (programme_id)         REFERENCES programmes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE students (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           BIGINT UNSIGNED NOT NULL,
  -- A school student who also joins Vacation Classes has a second row here,
  -- in the vacation workspace, for the same user (spec section 49.1.1).
  school_id         BIGINT UNSIGNED NOT NULL,
  -- Student ID (spec section 22.1): generated, e.g. 0010712-0042-26, or the
  -- institution's own student number at colleges, universities and some TVET schools.
  student_number    VARCHAR(40) NOT NULL,
  -- WAEC code, sequence in the admission year and the year: 0010712-0042-26.
  -- NULL until the school has a WAEC code, and always outside Ghana (spec section 10.1).
  school_username   VARCHAR(40) NULL UNIQUE,
  -- The ID the school's own management system gave the student, if it uses one
  -- (spec section 22.1). Optional, once in each school, not carried by a transfer.
  school_system_id  VARCHAR(40) NULL,
  first_name        VARCHAR(80) NOT NULL,
  middle_name       VARCHAR(80) NULL,
  last_name         VARCHAR(80) NOT NULL,
  gender            ENUM('M','F') NOT NULL,
  date_of_birth     DATE NULL,
  guardian_name     VARCHAR(190) NULL,
  guardian_phone    VARCHAR(20)  NULL,
  -- The number from the national exam at the end of junior high, under the country's
  -- own name (spec section 22.1). Ghana: the JHS (BECE) index number, 10 digits or 14,
  -- recorded at JHS, SHS and TVET. Elsewhere letters and digits. Always optional;
  -- NULL for basic school pupils. Also typed to ask for password help (section 10.1).
  jhs_index_number  VARCHAR(30) NULL,
  admission_year    SMALLINT UNSIGNED NULL,
  -- JHS index + two-digit admission year (12 digits), or 14 digits in special
  -- cases, unique platform-wide. SHS and
  -- TVET in Ghana only; a JHS admission year would make a different number.
  index_number      VARCHAR(14) NULL UNIQUE,
  -- 'transferred': moved to another school (spec section 22.6). The row stays,
  -- read-only; the receiving school has its own row for the same user. The
  -- transfer itself is in student_transfers (from_student_id / to_student_id).
  status            ENUM('active','withdrawn','graduated','transferred') NOT NULL DEFAULT 'active',
  -- The day the transfer took effect: work due from it no longer counts here.
  transferred_on    DATE NULL,
  -- Graduation (spec section 22.4). Graduates sign in read-only until
  -- alumni_access_until (inclusive); NULL = no access after graduating.
  graduated_on        DATE NULL,
  cohort_label        VARCHAR(40) NULL,        -- "Class of 2027"
  alumni_access_until DATE NULL,
  created_at        DATETIME NULL,
  updated_at        DATETIME NULL,
  UNIQUE KEY students_user_school (user_id, school_id),
  UNIQUE KEY students_school_number (school_id, student_number),
  UNIQUE KEY students_school_system (school_id, school_system_id),
  -- A student who can't sign in is found by either number, in the school they chose (spec section 10.1);
  -- a new student's index number also finds the Vacation Classes account they may have (section 10.1.1).
  KEY students_system_idx (school_system_id),
  KEY students_jhs_idx (jhs_index_number),
  -- Finds a pupil who may already be registered, at any school (spec section 22.1).
  KEY students_birth_idx (date_of_birth),
  CONSTRAINT students_user   FOREIGN KEY (user_id)   REFERENCES users (id),
  CONSTRAINT students_school FOREIGN KEY (school_id) REFERENCES schools (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Parents and guardians (spec section 22.3). The parent is a user with the 'guardian'
-- role in the student's school; one account follows all their children there.
-- Parents see a read-only report of each ward and nothing else.
CREATE TABLE guardian_links (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id         BIGINT UNSIGNED NOT NULL,
  guardian_user_id  BIGINT UNSIGNED NOT NULL,
  student_id        BIGINT UNSIGNED NOT NULL,
  relationship      ENUM('mother','father','guardian','other') NOT NULL DEFAULT 'guardian',
  created_at        DATETIME NULL,
  UNIQUE KEY guardian_links_pair (guardian_user_id, student_id),
  KEY guardian_links_student_idx (student_id),
  CONSTRAINT guardian_links_school   FOREIGN KEY (school_id)        REFERENCES schools (id),
  CONSTRAINT guardian_links_user     FOREIGN KEY (guardian_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT guardian_links_student  FOREIGN KEY (student_id)       REFERENCES students (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Katon360 Classroom Open recommendations (spec section 49.2): subjects a student is interested
-- in beyond their own ('interest'), and own subjects they don't want suggestions
-- for ('hidden'). Codes are catalogue subject codes. The recommended courses
-- themselves come from Open's partner API and aren't stored.
CREATE TABLE student_subject_interests (
  student_id   BIGINT UNSIGNED NOT NULL,
  subject_code VARCHAR(20) NOT NULL,
  kind         ENUM('interest','hidden') NOT NULL,
  created_at   DATETIME NULL,
  PRIMARY KEY (student_id, subject_code, kind),
  CONSTRAINT student_subject_interests_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which class a student is in for a session.
CREATE TABLE class_placements (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  class_id   BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NULL,
  UNIQUE KEY class_placements_session_student (session_id, student_id),
  KEY class_placements_class_idx (class_id),
  CONSTRAINT class_placements_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT class_placements_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT class_placements_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT class_placements_class   FOREIGN KEY (class_id)   REFERENCES classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Moving a school's students into a new academic year (spec section 22.4). The run
-- creates class_placements and enrollments in to_session_id; from_session_id is
-- only read, so its records never change. A run can be undone while its target
-- session is still upcoming. At most one applied run per target session (checked
-- by the API; undone runs are kept as history).
CREATE TABLE promotion_runs (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id           BIGINT UNSIGNED NOT NULL,
  from_session_id     BIGINT UNSIGNED NOT NULL,
  to_session_id       BIGINT UNSIGNED NOT NULL,
  status              ENUM('applied','undone') NOT NULL DEFAULT 'applied',
  -- Given to the students who graduate in this run.
  graduated_on        DATE NULL,
  cohort_label        VARCHAR(40) NULL,
  alumni_access_until DATE NULL,
  created_by          BIGINT UNSIGNED NOT NULL,
  undone_at           DATETIME NULL,
  undone_by           BIGINT UNSIGNED NULL,
  created_at          DATETIME NULL,
  updated_at          DATETIME NULL,
  KEY promotion_runs_target_idx (to_session_id, status),
  KEY promotion_runs_school_idx (school_id),
  CONSTRAINT promotion_runs_school  FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT promotion_runs_from    FOREIGN KEY (from_session_id) REFERENCES academic_sessions (id),
  CONSTRAINT promotion_runs_to      FOREIGN KEY (to_session_id)   REFERENCES academic_sessions (id),
  CONSTRAINT promotion_runs_creator FOREIGN KEY (created_by)      REFERENCES users (id),
  CONSTRAINT promotion_runs_undoer  FOREIGN KEY (undone_by)       REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per student in a promotion run: what happened to them, and what undo puts back.
CREATE TABLE promotion_outcomes (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  run_id               BIGINT UNSIGNED NOT NULL,
  student_id           BIGINT UNSIGNED NOT NULL,
  from_class_id        BIGINT UNSIGNED NOT NULL,
  outcome              ENUM('promote','repeat','graduate','leave') NOT NULL,
  -- The class in the target session; set for 'promote' and 'repeat' only.
  to_class_id          BIGINT UNSIGNED NULL,
  previous_status      ENUM('active','withdrawn','graduated','transferred') NOT NULL,
  previous_user_status ENUM('active','invited','disabled') NOT NULL,
  UNIQUE KEY promotion_outcomes_run_student (run_id, student_id),
  KEY promotion_outcomes_student_idx (student_id),
  CONSTRAINT promotion_outcomes_run     FOREIGN KEY (run_id)        REFERENCES promotion_runs (id) ON DELETE CASCADE,
  CONSTRAINT promotion_outcomes_student FOREIGN KEY (student_id)    REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT promotion_outcomes_from    FOREIGN KEY (from_class_id) REFERENCES classes (id),
  CONSTRAINT promotion_outcomes_to      FOREIGN KEY (to_class_id)   REFERENCES classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A student moved to another class part-way through a session (spec section 22.5).
-- class_placements then holds the new class; the registrations the move ended are
-- kept in past_enrollments. Before the session starts a move is just a new placement
-- and leaves no row here.
CREATE TABLE class_moves (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id     BIGINT UNSIGNED NOT NULL,
  session_id    BIGINT UNSIGNED NOT NULL,
  student_id    BIGINT UNSIGNED NOT NULL,
  from_class_id BIGINT UNSIGNED NOT NULL,
  to_class_id   BIGINT UNSIGNED NOT NULL,
  -- First day in the new class: work due before it counts in the old class.
  moved_on      DATE NOT NULL,
  reason        VARCHAR(500) NULL,
  created_by    BIGINT UNSIGNED NOT NULL,
  created_at    DATETIME NULL,
  KEY class_moves_student_idx (student_id, session_id),
  CONSTRAINT class_moves_school  FOREIGN KEY (school_id)     REFERENCES schools (id),
  CONSTRAINT class_moves_session FOREIGN KEY (session_id)    REFERENCES academic_sessions (id),
  CONSTRAINT class_moves_student FOREIGN KEY (student_id)    REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT class_moves_from    FOREIGN KEY (from_class_id) REFERENCES classes (id),
  CONSTRAINT class_moves_to      FOREIGN KEY (to_class_id)   REFERENCES classes (id),
  CONSTRAINT class_moves_creator FOREIGN KEY (created_by)    REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Teacher ↔ subject ↔ class (spec section 20): one teacher per subject per class.
CREATE TABLE teaching_assignments (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  class_id   BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NULL,
  UNIQUE KEY teaching_assignments_subject_class (session_id, subject_id, class_id),
  KEY teaching_assignments_teacher_idx (teacher_id, session_id),
  CONSTRAINT teaching_assignments_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT teaching_assignments_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT teaching_assignments_subject FOREIGN KEY (subject_id) REFERENCES subjects (id),
  CONSTRAINT teaching_assignments_class   FOREIGN KEY (class_id)   REFERENCES classes (id),
  CONSTRAINT teaching_assignments_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Student subject registration (spec section 21).
CREATE TABLE enrollments (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  session_id  BIGINT UNSIGNED NOT NULL,
  student_id  BIGINT UNSIGNED NOT NULL,
  class_id    BIGINT UNSIGNED NOT NULL,
  subject_id  BIGINT UNSIGNED NOT NULL,
  enrolled_at DATETIME NOT NULL,
  -- Joined the class part-way through, by a class change or a transfer (spec
  -- sections 22.5 and 22.6): work due before this day doesn't count for them.
  from_date   DATE NULL,
  -- Transferred to another school part-way through: work due from this day doesn't count.
  until_date  DATE NULL,
  UNIQUE KEY enrollments_student_subject (session_id, student_id, subject_id),
  KEY enrollments_class_subject_idx (class_id, subject_id),
  CONSTRAINT enrollments_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT enrollments_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT enrollments_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT enrollments_class   FOREIGN KEY (class_id)   REFERENCES classes (id),
  CONSTRAINT enrollments_subject FOREIGN KEY (subject_id) REFERENCES subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Registrations a class change ended (spec section 22.5): the old class's gradebooks
-- keep the student, counting only work due between from_date and until_date.
-- move_id is the class move; for a returning transfer student it is NULL.
CREATE TABLE past_enrollments (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  session_id  BIGINT UNSIGNED NOT NULL,
  student_id  BIGINT UNSIGNED NOT NULL,
  class_id    BIGINT UNSIGNED NOT NULL,
  subject_id  BIGINT UNSIGNED NOT NULL,
  enrolled_at DATETIME NOT NULL,
  from_date   DATE NULL,
  -- The day they moved out (exclusive): work due before it counts.
  until_date  DATE NOT NULL,
  move_id     BIGINT UNSIGNED NULL,
  KEY past_enrollments_student_idx (student_id, session_id),
  KEY past_enrollments_class_subject_idx (class_id, subject_id),
  CONSTRAINT past_enrollments_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT past_enrollments_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT past_enrollments_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT past_enrollments_class   FOREIGN KEY (class_id)   REFERENCES classes (id),
  CONSTRAINT past_enrollments_subject FOREIGN KEY (subject_id) REFERENCES subjects (id),
  CONSTRAINT past_enrollments_move    FOREIGN KEY (move_id)    REFERENCES class_moves (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A student moving to another school (spec section 22.6). The sending school
-- issues a one-time code (hash only, like user_activation_codes); the receiving
-- school enters it with the student's date of birth, which creates its own
-- students row for the same user. Only to_school_id can use the code when it is
-- set; a school not on the platform is only named.
CREATE TABLE student_transfers (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id              BIGINT UNSIGNED NOT NULL,
  from_school_id       BIGINT UNSIGNED NOT NULL,
  from_student_id      BIGINT UNSIGNED NOT NULL,
  to_school_id         BIGINT UNSIGNED NULL,
  to_school_name       VARCHAR(190) NOT NULL,
  transferred_on       DATE NOT NULL,
  reason               VARCHAR(500) NULL,            -- seen by the sending school only
  last_class_name      VARCHAR(80) NULL,
  code_hash            VARCHAR(255) NOT NULL UNIQUE,
  code_expires_at      DATETIME NOT NULL,
  -- Wrong dates of birth with the right code; 5 lock it.
  attempts             TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status               ENUM('pending','accepted','cancelled') NOT NULL DEFAULT 'pending',
  -- What cancelling puts back on the account.
  previous_user_status ENUM('active','invited','disabled') NOT NULL,
  created_by           BIGINT UNSIGNED NOT NULL,
  accepted_at          DATETIME NULL,
  accepted_by          BIGINT UNSIGNED NULL,
  to_student_id        BIGINT UNSIGNED NULL,
  cancelled_at         DATETIME NULL,
  cancelled_by         BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  KEY student_transfers_user_idx (user_id, status),
  KEY student_transfers_from_idx (from_student_id),
  CONSTRAINT student_transfers_user         FOREIGN KEY (user_id)         REFERENCES users (id),
  CONSTRAINT student_transfers_from_school  FOREIGN KEY (from_school_id)  REFERENCES schools (id),
  CONSTRAINT student_transfers_from_student FOREIGN KEY (from_student_id) REFERENCES students (id),
  CONSTRAINT student_transfers_to_school    FOREIGN KEY (to_school_id)    REFERENCES schools (id),
  CONSTRAINT student_transfers_to_student   FOREIGN KEY (to_student_id)   REFERENCES students (id),
  CONSTRAINT student_transfers_creator      FOREIGN KEY (created_by)      REFERENCES users (id),
  CONSTRAINT student_transfers_acceptor     FOREIGN KEY (accepted_by)     REFERENCES users (id),
  CONSTRAINT student_transfers_canceller    FOREIGN KEY (cancelled_by)    REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The transcript the sending school chose to share, copied on the day of the
-- transfer so it never changes: one row per session at that school...
CREATE TABLE student_transfer_transcripts (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transfer_id     BIGINT UNSIGNED NOT NULL,
  position        SMALLINT UNSIGNED NOT NULL,
  session_label   VARCHAR(120) NOT NULL,    -- "2026/2027 First Term"
  class_name      VARCHAR(80) NOT NULL,
  -- Share of finished live classes attended, 0-100; NULL when there were none.
  live_attendance TINYINT UNSIGNED NULL,
  UNIQUE KEY student_transfer_transcripts_order (transfer_id, position),
  CONSTRAINT student_transfer_transcripts_transfer FOREIGN KEY (transfer_id) REFERENCES student_transfers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ...and one row per subject in it. percent is NULL when nothing was marked.
CREATE TABLE student_transfer_transcript_subjects (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transcript_id BIGINT UNSIGNED NOT NULL,
  subject_name  VARCHAR(120) NOT NULL,
  percent       TINYINT UNSIGNED NULL,
  grade         VARCHAR(4) NULL,           -- "B2"
  KEY student_transfer_transcript_subjects_idx (transcript_id),
  CONSTRAINT student_transfer_transcript_subjects_transcript FOREIGN KEY (transcript_id) REFERENCES student_transfer_transcripts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Files (uploads, submissions, recordings, SCORM packages)
-- -----------------------------------------------------------------------------

-- Every uploaded file lives in storage; rows point at it here. Files open
-- in-app, with new tab and download as options (spec section 27).
CREATE TABLE files (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  disk        VARCHAR(30)  NOT NULL DEFAULT 's3',
  path        VARCHAR(500) NOT NULL,
  name        VARCHAR(255) NOT NULL,          -- original file name
  mime_type   VARCHAR(120) NOT NULL,
  size_bytes  BIGINT UNSIGNED NOT NULL,
  purpose     VARCHAR(20) NOT NULL DEFAULT 'document', -- what it may be attached to
  -- Announced, then arrived and being checked for viruses, then openable. Only
  -- a 'ready' file can be opened.
  status      ENUM('uploading','checking','ready','refused') NOT NULL DEFAULT 'uploading',
  sha256          CHAR(64) NULL,              -- of the bytes kept; NULL = kept before this was recorded
  received_sha256 CHAR(64) NULL,              -- of the bytes sent: a photo is written again without its hidden details
  -- NULL = no virus scanner has looked at it, which never means it is clean.
  scan_result ENUM('clean','infected','failed') NULL,
  scanned_at  DATETIME NULL,
  created_at  DATETIME NULL,
  KEY files_school_idx (school_id),
  CONSTRAINT files_school   FOREIGN KEY (school_id)   REFERENCES schools (id),
  CONSTRAINT files_uploader FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. LMS: courses, sections, content, outcomes, progress (spec sections 24–26)
-- -----------------------------------------------------------------------------

-- A course is one subject taught to one class in one session.
CREATE TABLE courses (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id     BIGINT UNSIGNED NOT NULL,
  session_id    BIGINT UNSIGNED NOT NULL,
  subject_id    BIGINT UNSIGNED NOT NULL,
  class_id      BIGINT UNSIGNED NOT NULL,
  teacher_id    BIGINT UNSIGNED NOT NULL,
  title         VARCHAR(190) NOT NULL,
  description   TEXT NULL,
  -- What the teacher calls the course's sections.
  section_label ENUM('Section','Module','Topic','Week','Unit') NOT NULL DEFAULT 'Section',
  created_at    DATETIME NULL,
  updated_at    DATETIME NULL,
  UNIQUE KEY courses_subject_class (session_id, subject_id, class_id),
  KEY courses_teacher_idx (teacher_id, session_id),
  KEY courses_school_idx (school_id),
  CONSTRAINT courses_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT courses_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT courses_subject FOREIGN KEY (subject_id) REFERENCES subjects (id),
  CONSTRAINT courses_class   FOREIGN KEY (class_id)   REFERENCES classes (id),
  CONSTRAINT courses_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Published + available_from in the future = scheduled release (spec section 25).
CREATE TABLE course_modules (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id      BIGINT UNSIGNED NOT NULL,
  title          VARCHAR(190) NOT NULL,
  description    TEXT NULL,
  position       INT UNSIGNED NOT NULL DEFAULT 0,
  published      BOOLEAN NOT NULL DEFAULT FALSE,
  available_from DATETIME NULL,
  created_at     DATETIME NULL,
  updated_at     DATETIME NULL,
  KEY course_modules_course_idx (course_id, position),
  CONSTRAINT course_modules_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One item in a section. assessment_id / live_session_id / recording_id link
-- the item to its record for those types, and video_id a video lesson to its
-- video asset (foreign keys added in section 14).
CREATE TABLE content_items (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  module_id            BIGINT UNSIGNED NOT NULL,
  course_id            BIGINT UNSIGNED NOT NULL,
  -- 'document' covers every uploaded file; what kind (PDF, slides, Word,
  -- spreadsheet, image) comes from the file itself (spec section 26).
  type                 ENUM('text','video','document','assignment','quiz','assessment','link','live','recording','scorm') NOT NULL,
  title                VARCHAR(190) NOT NULL,
  description          TEXT NULL,
  body                 MEDIUMTEXT NULL,          -- text lessons
  url                  VARCHAR(1000) NULL,       -- links, embedded video
  file_id              BIGINT UNSIGNED NULL,     -- uploaded document, video or SCORM zip
  duration_minutes     INT UNSIGNED NULL,
  assessment_id        BIGINT UNSIGNED NULL,
  live_session_id      BIGINT UNSIGNED NULL,
  recording_id         BIGINT UNSIGNED NULL,
  video_id             BIGINT UNSIGNED NULL,     -- interactive video lessons (section 7b)
  position             INT UNSIGNED NOT NULL DEFAULT 0,
  published            BOOLEAN NOT NULL DEFAULT FALSE,
  available_from       DATETIME NULL,
  -- Learning outcomes / indicators (spec section 25.2): who last saved them, when.
  outcomes_updated_at  DATETIME NULL,
  outcomes_updated_by  BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  KEY content_items_module_idx (module_id, position),
  KEY content_items_course_type_idx (course_id, type),
  CONSTRAINT content_items_module   FOREIGN KEY (module_id)           REFERENCES course_modules (id) ON DELETE CASCADE,
  CONSTRAINT content_items_course   FOREIGN KEY (course_id)           REFERENCES courses (id)        ON DELETE CASCADE,
  CONSTRAINT content_items_file     FOREIGN KEY (file_id)             REFERENCES files (id)          ON DELETE SET NULL,
  CONSTRAINT content_items_outcomes FOREIGN KEY (outcomes_updated_by) REFERENCES users (id)          ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The teacher's learning outcomes and learning indicators for a lesson, one
-- per row in the teacher's order. Staff only: never returned to students.
CREATE TABLE content_learning_statements (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  content_id BIGINT UNSIGNED NOT NULL,
  kind       ENUM('outcome','indicator') NOT NULL,
  position   INT UNSIGNED NOT NULL,
  text       TEXT NOT NULL,
  KEY content_learning_statements_content_idx (content_id, kind, position),
  CONSTRAINT cls_content FOREIGN KEY (content_id) REFERENCES content_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The Katon360 Classroom library (spec section 25.3): learning materials the Super
-- Administrator publishes for a catalogue subject at one level. Every class at
-- that level taking the subject — in every school — sees them in its course.
CREATE TABLE library_topics (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  catalogue_subject_id BIGINT UNSIGNED NOT NULL,
  level_code           VARCHAR(10)  NOT NULL,            -- BASIC1–BASIC6, JHS1–JHS3, SHS1–SHS3
  title                VARCHAR(190) NOT NULL,
  description          TEXT NULL,
  position             INT UNSIGNED NOT NULL DEFAULT 0,
  published            BOOLEAN NOT NULL DEFAULT TRUE,
  created_by           BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  KEY library_topics_subject_level_idx (catalogue_subject_id, level_code, position),
  CONSTRAINT library_topics_subject FOREIGN KEY (catalogue_subject_id) REFERENCES catalogue_subjects (id),
  CONSTRAINT library_topics_creator FOREIGN KEY (created_by)           REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE library_materials (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  topic_id         BIGINT UNSIGNED NOT NULL,
  type             ENUM('text','video','document','link') NOT NULL,
  title            VARCHAR(190) NOT NULL,
  description      TEXT NULL,
  body             MEDIUMTEXT NULL,
  url              VARCHAR(1000) NULL,
  file_id          BIGINT UNSIGNED NULL,
  duration_minutes INT UNSIGNED NULL,
  position         INT UNSIGNED NOT NULL DEFAULT 0,
  published        BOOLEAN NOT NULL DEFAULT TRUE,
  created_by       BIGINT UNSIGNED NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  KEY library_materials_topic_idx (topic_id, position),
  CONSTRAINT library_materials_topic   FOREIGN KEY (topic_id)   REFERENCES library_topics (id) ON DELETE CASCADE,
  CONSTRAINT library_materials_file    FOREIGN KEY (file_id)    REFERENCES files (id)          ON DELETE SET NULL,
  CONSTRAINT library_materials_creator FOREIGN KEY (created_by) REFERENCES users (id)          ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A student completed a library material (library items count in course progress).
CREATE TABLE library_progress (
  student_id   BIGINT UNSIGNED NOT NULL,
  material_id  BIGINT UNSIGNED NOT NULL,
  completed_at DATETIME NOT NULL,
  PRIMARY KEY (student_id, material_id),
  CONSTRAINT library_progress_student  FOREIGN KEY (student_id)  REFERENCES students (id)          ON DELETE CASCADE,
  CONSTRAINT library_progress_material FOREIGN KEY (material_id) REFERENCES library_materials (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Class materials (spec section 25.4): videos, documents and links for chosen
-- classes. A school administrator adds them for their school's classes; a
-- country administrator for classes in many of the country's schools at once.
-- owner_school_id is the school that added it, or NULL when the country did:
-- only the owner changes it, and a country administrator deletes only the
-- country's. A school removes a country material from its classes by deleting
-- its own rows in class_material_classes. Videos are links, not uploads.
CREATE TABLE class_materials (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id           BIGINT UNSIGNED NOT NULL,
  owner_school_id      BIGINT UNSIGNED NULL,
  -- Optional: the material also shows in this subject's course for its classes.
  catalogue_subject_id BIGINT UNSIGNED NULL,
  type                 ENUM('video','document','link') NOT NULL,
  title                VARCHAR(190) NOT NULL,
  description          TEXT NULL,
  url                  VARCHAR(1000) NULL,
  file_id              BIGINT UNSIGNED NULL,
  created_by           BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  KEY class_materials_country_idx (country_id, owner_school_id),
  KEY class_materials_school_idx (owner_school_id),
  CONSTRAINT class_materials_country FOREIGN KEY (country_id)           REFERENCES countries (id),
  CONSTRAINT class_materials_school  FOREIGN KEY (owner_school_id)      REFERENCES schools (id),
  CONSTRAINT class_materials_subject FOREIGN KEY (catalogue_subject_id) REFERENCES catalogue_subjects (id) ON DELETE SET NULL,
  CONSTRAINT class_materials_file    FOREIGN KEY (file_id)              REFERENCES files (id)              ON DELETE SET NULL,
  CONSTRAINT class_materials_creator FOREIGN KEY (created_by)           REFERENCES users (id)              ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The classes a class material is for. school_id is the class's school, so each
-- school reads and removes only its own rows.
CREATE TABLE class_material_classes (
  material_id BIGINT UNSIGNED NOT NULL,
  class_id    BIGINT UNSIGNED NOT NULL,
  school_id   BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (material_id, class_id),
  KEY class_material_classes_school_idx (school_id, class_id),
  KEY class_material_classes_class_idx (class_id),
  CONSTRAINT cmc_material FOREIGN KEY (material_id) REFERENCES class_materials (id) ON DELETE CASCADE,
  CONSTRAINT cmc_class    FOREIGN KEY (class_id)    REFERENCES classes (id)         ON DELETE CASCADE,
  CONSTRAINT cmc_school   FOREIGN KEY (school_id)   REFERENCES schools (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A student marked a lesson complete.
CREATE TABLE lesson_progress (
  student_id   BIGINT UNSIGNED NOT NULL,
  content_id   BIGINT UNSIGNED NOT NULL,
  completed_at DATETIME NOT NULL,
  PRIMARY KEY (student_id, content_id),
  KEY lesson_progress_content_idx (content_id),
  CONSTRAINT lesson_progress_student FOREIGN KEY (student_id) REFERENCES students (id)      ON DELETE CASCADE,
  CONSTRAINT lesson_progress_content FOREIGN KEY (content_id) REFERENCES content_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. SCORM 1.2 / 2004 (spec section 26.2)
-- -----------------------------------------------------------------------------

-- A SCORM package as read from its imsmanifest.xml; the zip is content_items.file_id.
CREATE TABLE scorm_packages (
  content_id     BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  version        ENUM('1.2','2004') NOT NULL,
  version_label  VARCHAR(60)  NOT NULL,          -- "SCORM 2004 4th Edition"
  identifier     VARCHAR(190) NOT NULL,          -- manifest identifier
  -- Where the unpacked package is served from.
  extracted_path VARCHAR(500) NULL,
  -- The package's score is recorded in the gradebook (spec section 26.2).
  counts_in_gradebook BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT scorm_packages_content FOREIGN KEY (content_id) REFERENCES content_items (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The launchable items (SCOs and assets) in the package, in manifest order.
CREATE TABLE scorm_scos (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  content_id           BIGINT UNSIGNED NOT NULL,
  sco_identifier       VARCHAR(190) NOT NULL,
  title                VARCHAR(255) NOT NULL,
  href                 VARCHAR(500) NOT NULL,
  position             INT UNSIGNED NOT NULL,
  is_asset             BOOLEAN NOT NULL DEFAULT FALSE,
  mastery_score        DECIMAL(5,2) NULL,        -- SCORM 1.2 adlcp:masteryscore
  scaled_passing_score DECIMAL(5,4) NULL,        -- SCORM 2004 imsss:minNormalizedMeasure
  completion_threshold DECIMAL(5,4) NULL,
  launch_data          TEXT NULL,
  UNIQUE KEY scorm_scos_identifier (content_id, sco_identifier),
  CONSTRAINT scorm_scos_package FOREIGN KEY (content_id) REFERENCES scorm_packages (content_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One learner's run-time data for one SCO: the full CMI data model exactly as
-- the SCO set it (cmi.suspend_data, cmi.interactions.n.*…), plus the results.
CREATE TABLE scorm_attempts (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id         BIGINT UNSIGNED NOT NULL,
  course_id         BIGINT UNSIGNED NOT NULL,
  content_id        BIGINT UNSIGNED NOT NULL,
  sco_id            BIGINT UNSIGNED NOT NULL,
  student_id        BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  version           ENUM('1.2','2004') NOT NULL,
  cmi               JSON NOT NULL,
  completion_status ENUM('not attempted','incomplete','completed','unknown') NOT NULL DEFAULT 'not attempted',
  success_status    ENUM('passed','failed','unknown') NOT NULL DEFAULT 'unknown',
  score_percent     DECIMAL(5,2) NULL,
  total_seconds     INT UNSIGNED NOT NULL DEFAULT 0,
  sessions          INT UNSIGNED NOT NULL DEFAULT 0,
  first_launched_at DATETIME NOT NULL,
  completed_at      DATETIME NULL,
  updated_at        DATETIME NOT NULL,
  UNIQUE KEY scorm_attempts_learner_sco (sco_id, student_id),
  KEY scorm_attempts_content_idx (content_id),
  KEY scorm_attempts_course_idx (course_id),
  CONSTRAINT scorm_attempts_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT scorm_attempts_course  FOREIGN KEY (course_id)  REFERENCES courses (id)       ON DELETE CASCADE,
  CONSTRAINT scorm_attempts_content FOREIGN KEY (content_id) REFERENCES content_items (id) ON DELETE CASCADE,
  CONSTRAINT scorm_attempts_sco     FOREIGN KEY (sco_id)     REFERENCES scorm_scos (id)    ON DELETE CASCADE,
  CONSTRAINT scorm_attempts_student FOREIGN KEY (student_id) REFERENCES students (id)      ON DELETE CASCADE,
  CONSTRAINT scorm_attempts_user    FOREIGN KEY (user_id)    REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7b. Interactive video (spec section 26.3)
-- -----------------------------------------------------------------------------
-- The video stays an ordinary asset; its questions live here as timestamped
-- rows. Nothing is burnt into the file, so one video can carry different
-- questions in different courses, and a course can publish a new version of
-- its questions without touching earlier results:
--   video_assets ─< video_interaction_sets (one per lesson, versioned)
--                     ─< video_interactions ─< video_interaction_options
--   students answer → video_interaction_attempts (+ the options they chose)
--   students watch  → video_progress, video_interaction_encounters
-- Every answer is scored by the server from the stored configuration; the
-- browser's own idea of "correct" or "points" is never accepted.

-- A video that lessons can use: an uploaded file or a YouTube / Vimeo video.
-- Owned by one school; any of its courses can reuse it.
CREATE TABLE video_assets (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  title            VARCHAR(190) NOT NULL,
  description      TEXT NULL,
  provider         ENUM('file','youtube','vimeo') NOT NULL,
  file_id          BIGINT UNSIGNED NULL,            -- provider = file
  url              VARCHAR(1000) NULL,              -- the file's address, or the YouTube / Vimeo link
  provider_ref     VARCHAR(64) NULL,                -- the YouTube / Vimeo video id
  duration_seconds DECIMAL(9,3) NOT NULL,           -- interaction timestamps are checked against it
  thumbnail_url    VARCHAR(1000) NULL,
  -- What is said in the video. Read by question suggestion (AI) and shown as
  -- a transcript for students who can't listen.
  transcript       MEDIUMTEXT NULL,
  status           ENUM('processing','ready','failed') NOT NULL DEFAULT 'ready',
  created_by       BIGINT UNSIGNED NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  KEY video_assets_school_idx (school_id),
  UNIQUE KEY video_assets_provider_ref (school_id, provider, provider_ref),
  CONSTRAINT video_assets_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT video_assets_file    FOREIGN KEY (file_id)    REFERENCES files (id) ON DELETE SET NULL,
  CONSTRAINT video_assets_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Captions / subtitles, one row per language (WebVTT).
CREATE TABLE video_caption_tracks (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  video_id   BIGINT UNSIGNED NOT NULL,
  language   VARCHAR(10)  NOT NULL,                 -- BCP 47: en, fr, pt, es
  label      VARCHAR(60)  NOT NULL,
  file_id    BIGINT UNSIGNED NULL,
  url        VARCHAR(1000) NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY video_caption_tracks_language (video_id, language),
  CONSTRAINT video_caption_tracks_video FOREIGN KEY (video_id) REFERENCES video_assets (id) ON DELETE CASCADE,
  CONSTRAINT video_caption_tracks_file  FOREIGN KEY (file_id)  REFERENCES files (id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The questions one lesson (content item) puts on a video. Teachers edit a
-- draft; publishing it archives the version students were using. At most one
-- published set per lesson: published_slot is 1 only while published (NULL
-- otherwise, and NULLs never clash), so the unique key enforces it.
CREATE TABLE video_interaction_sets (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id            BIGINT UNSIGNED NOT NULL,
  course_id            BIGINT UNSIGNED NOT NULL,
  content_id           BIGINT UNSIGNED NOT NULL,
  video_id             BIGINT UNSIGNED NOT NULL,
  version              INT UNSIGNED NOT NULL,
  status               ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  published_slot       TINYINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'published' THEN 1 END) STORED,
  -- Students can't seek past a required question they haven't answered.
  prevent_skipping     BOOLEAN NOT NULL DEFAULT TRUE,
  -- How much of the video must be watched (with every required question
  -- answered) for the lesson to count as complete.
  completion_percent   TINYINT UNSIGNED NOT NULL DEFAULT 90,
  based_on_set_id      BIGINT UNSIGNED NULL,        -- the version this draft was copied from
  created_by           BIGINT UNSIGNED NULL,
  published_by         BIGINT UNSIGNED NULL,
  published_at         DATETIME NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  UNIQUE KEY video_interaction_sets_version (content_id, version),
  UNIQUE KEY video_interaction_sets_one_published (content_id, published_slot),
  KEY video_interaction_sets_video_idx (video_id),
  KEY video_interaction_sets_course_idx (course_id),
  CONSTRAINT vis_school    FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT vis_course    FOREIGN KEY (course_id)       REFERENCES courses (id)                ON DELETE CASCADE,
  CONSTRAINT vis_content   FOREIGN KEY (content_id)      REFERENCES content_items (id)          ON DELETE CASCADE,
  CONSTRAINT vis_video     FOREIGN KEY (video_id)        REFERENCES video_assets (id),
  CONSTRAINT vis_based_on  FOREIGN KEY (based_on_set_id) REFERENCES video_interaction_sets (id) ON DELETE SET NULL,
  CONSTRAINT vis_creator   FOREIGN KEY (created_by)      REFERENCES users (id)                  ON DELETE SET NULL,
  CONSTRAINT vis_publisher FOREIGN KEY (published_by)    REFERENCES users (id)                  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One question, poll or checkpoint at a moment in the video.
CREATE TABLE video_interactions (
  id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  set_id                BIGINT UNSIGNED NOT NULL,
  -- New types are added here and in lib/interactive-video/engine.ts.
  type                  ENUM('mcq','true_false','multi_select','poll','short_answer') NOT NULL,
  timestamp_seconds     DECIMAL(9,3) NOT NULL,  -- 0 to the video's duration
  position              INT UNSIGNED NOT NULL DEFAULT 0, -- order among interactions at the same moment
  title                 VARCHAR(190) NULL,               -- overlay heading; "Quick check" when empty
  question              TEXT NOT NULL,
  description           TEXT NULL,
  explanation           TEXT NULL,                       -- shown with the feedback
  model_answer          TEXT NULL,                       -- short answer: what the teacher looks for
  points                DECIMAL(6,2) NOT NULL DEFAULT 1,  -- 0 for polls
  required              BOOLEAN NOT NULL DEFAULT TRUE,
  allow_retry           BOOLEAN NOT NULL DEFAULT TRUE,
  max_attempts          SMALLINT UNSIGNED NULL,          -- NULL = unlimited; ignored without retry
  show_feedback         BOOLEAN NOT NULL DEFAULT TRUE,
  pause_video           BOOLEAN NOT NULL DEFAULT TRUE,
  resume_after_submit   BOOLEAN NOT NULL DEFAULT FALSE,  -- carry on playing without "Continue"
  display_position      ENUM('center','bottom','side') NOT NULL DEFAULT 'center',
  -- Who wrote it. AI suggestions only get here once a teacher accepts them.
  source                ENUM('teacher','ai') NOT NULL DEFAULT 'teacher',
  -- The concept it checks, for mastery and review recommendations later.
  outcome_statement_id  BIGINT UNSIGNED NULL,
  concept               VARCHAR(190) NULL,
  created_at            DATETIME NULL,
  updated_at            DATETIME NULL,
  KEY video_interactions_set_time_idx (set_id, timestamp_seconds, position),
  CONSTRAINT video_interactions_set     FOREIGN KEY (set_id)               REFERENCES video_interaction_sets (id)      ON DELETE CASCADE,
  CONSTRAINT video_interactions_outcome FOREIGN KEY (outcome_statement_id) REFERENCES content_learning_statements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Answer options. True / false questions have two rows (True, False).
CREATE TABLE video_interaction_options (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  interaction_id BIGINT UNSIGNED NOT NULL,
  position       INT UNSIGNED NOT NULL,
  option_text    VARCHAR(500) NOT NULL,
  is_correct     BOOLEAN NOT NULL DEFAULT FALSE,     -- always FALSE for polls
  feedback       TEXT NULL,                           -- why this option is right or wrong
  created_at     DATETIME NULL,
  updated_at     DATETIME NULL,
  KEY video_interaction_options_idx (interaction_id, position),
  CONSTRAINT vio_interaction FOREIGN KEY (interaction_id) REFERENCES video_interactions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One submitted answer. attempt_number counts from 1 per student and
-- question; the unique keys make a double click or a retried request land on
-- the same row instead of using up an attempt (client_attempt_id is a UUID
-- the browser makes once per answer and resends on retry).
CREATE TABLE video_interaction_attempts (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id         BIGINT UNSIGNED NOT NULL,
  set_id            BIGINT UNSIGNED NOT NULL,
  interaction_id    BIGINT UNSIGNED NOT NULL,
  student_id        BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  attempt_number    SMALLINT UNSIGNED NOT NULL,
  client_attempt_id CHAR(36) NOT NULL,
  answer_text       TEXT NULL,                       -- short answer; options are in the next table
  -- Set by the server: NULL for polls and for short answers until reviewed.
  is_correct        BOOLEAN NULL,
  points_earned     DECIMAL(6,2) NULL,
  points_possible   DECIMAL(6,2) NOT NULL,           -- the question's points when answered
  review_status     ENUM('auto','pending','reviewed') NOT NULL DEFAULT 'auto',
  reviewed_by       BIGINT UNSIGNED NULL,
  reviewed_at       DATETIME NULL,
  review_feedback   TEXT NULL,
  -- Where the student was in the video, and how long they took to answer.
  video_seconds     DECIMAL(9,3) NULL,
  response_ms       INT UNSIGNED NULL,
  started_at        DATETIME NULL,                   -- when the question appeared
  submitted_at      DATETIME NOT NULL,
  UNIQUE KEY video_attempts_number (interaction_id, student_id, attempt_number),
  UNIQUE KEY video_attempts_client (interaction_id, student_id, client_attempt_id),
  KEY video_attempts_set_student_idx (set_id, student_id),
  KEY video_attempts_review_idx (review_status, set_id),
  CONSTRAINT via_school      FOREIGN KEY (school_id)      REFERENCES schools (id),
  CONSTRAINT via_set         FOREIGN KEY (set_id)         REFERENCES video_interaction_sets (id) ON DELETE CASCADE,
  CONSTRAINT via_interaction FOREIGN KEY (interaction_id) REFERENCES video_interactions (id)     ON DELETE CASCADE,
  CONSTRAINT via_student     FOREIGN KEY (student_id)     REFERENCES students (id)               ON DELETE CASCADE,
  CONSTRAINT via_user        FOREIGN KEY (user_id)        REFERENCES users (id),
  CONSTRAINT via_reviewer    FOREIGN KEY (reviewed_by)    REFERENCES users (id)                  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The options a student picked in an attempt (one for MCQ, true / false and
-- polls; several for multiple select). Drives "most selected wrong answer".
CREATE TABLE video_interaction_attempt_options (
  attempt_id BIGINT UNSIGNED NOT NULL,
  option_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (attempt_id, option_id),
  KEY viao_option_idx (option_id),
  CONSTRAINT viao_attempt FOREIGN KEY (attempt_id) REFERENCES video_interaction_attempts (id) ON DELETE CASCADE,
  CONSTRAINT viao_option  FOREIGN KEY (option_id)  REFERENCES video_interaction_options (id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A question reached the screen for a student, and whether they skipped it
-- (optional questions only). Counts "encountered" and "skipped".
CREATE TABLE video_interaction_encounters (
  interaction_id BIGINT UNSIGNED NOT NULL,
  student_id     BIGINT UNSIGNED NOT NULL,
  first_shown_at DATETIME NOT NULL,
  skipped_at     DATETIME NULL,
  PRIMARY KEY (interaction_id, student_id),
  KEY vie_student_idx (student_id),
  CONSTRAINT vie_interaction FOREIGN KEY (interaction_id) REFERENCES video_interactions (id) ON DELETE CASCADE,
  CONSTRAINT vie_student     FOREIGN KEY (student_id)     REFERENCES students (id)           ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One student's progress through one version of a lesson's questions. Saved
-- every ~15 seconds of playback and on pause, seek, end and leaving the page,
-- never every second. The counts are a summary the server keeps up to date
-- from the attempts and encounters, so reports don't recount them.
CREATE TABLE video_progress (
  id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id             BIGINT UNSIGNED NOT NULL,
  set_id                BIGINT UNSIGNED NOT NULL,
  content_id            BIGINT UNSIGNED NOT NULL,
  student_id            BIGINT UNSIGNED NOT NULL,
  started_at            DATETIME NOT NULL,
  last_position_seconds DECIMAL(9,3) NOT NULL DEFAULT 0,  -- where "Resume" starts
  furthest_seconds      DECIMAL(9,3) NOT NULL DEFAULT 0,
  watch_seconds         INT UNSIGNED NOT NULL DEFAULT 0,  -- time spent playing, rewatches included
  -- The parts of the video actually played, as merged [start, end] pairs in
  -- seconds. Completion % is their total length over the duration, so
  -- skipping to the end doesn't count as watching.
  watched_ranges        JSON NOT NULL,
  completion_percent    DECIMAL(5,2) NOT NULL DEFAULT 0,
  interactions_total    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  encountered_count     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  completed_count       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  skipped_count         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  correct_count         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  incorrect_count       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  attempts_count        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  score_points          DECIMAL(8,2) NOT NULL DEFAULT 0,
  max_points            DECIMAL(8,2) NOT NULL DEFAULT 0,
  status                ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress',
  completed_at          DATETIME NULL,
  last_activity_at      DATETIME NOT NULL,
  UNIQUE KEY video_progress_student (set_id, student_id),
  KEY video_progress_content_idx (content_id, status),
  KEY video_progress_student_idx (student_id),
  CONSTRAINT vp_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT vp_set     FOREIGN KEY (set_id)     REFERENCES video_interaction_sets (id) ON DELETE CASCADE,
  CONSTRAINT vp_content FOREIGN KEY (content_id) REFERENCES content_items (id)          ON DELETE CASCADE,
  CONSTRAINT vp_student FOREIGN KEY (student_id) REFERENCES students (id)               ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Questions suggested by a generator (an AI reading the transcript). They
-- never reach students on their own: a teacher accepts one into a draft
-- (it becomes a video_interactions row with source = 'ai'), edits it, and
-- publishes the draft.
CREATE TABLE video_interaction_suggestions (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id         BIGINT UNSIGNED NOT NULL,
  video_id          BIGINT UNSIGNED NOT NULL,
  set_id            BIGINT UNSIGNED NULL,            -- the draft it was requested for
  generator         VARCHAR(60) NOT NULL,            -- which generator / model wrote it
  status            ENUM('pending','accepted','dismissed') NOT NULL DEFAULT 'pending',
  -- The suggested question in the same shape as an interaction with its
  -- options; only copied into real rows when accepted.
  suggestion        JSON NOT NULL,
  rationale         TEXT NULL,                       -- the part of the transcript it came from
  requested_by      BIGINT UNSIGNED NULL,
  decided_by        BIGINT UNSIGNED NULL,
  decided_at        DATETIME NULL,
  accepted_as_id    BIGINT UNSIGNED NULL,
  created_at        DATETIME NULL,
  KEY video_suggestions_video_idx (video_id, status),
  CONSTRAINT vsug_school    FOREIGN KEY (school_id)      REFERENCES schools (id),
  CONSTRAINT vsug_video     FOREIGN KEY (video_id)       REFERENCES video_assets (id)           ON DELETE CASCADE,
  CONSTRAINT vsug_set       FOREIGN KEY (set_id)         REFERENCES video_interaction_sets (id) ON DELETE SET NULL,
  CONSTRAINT vsug_requester FOREIGN KEY (requested_by)   REFERENCES users (id)                  ON DELETE SET NULL,
  CONSTRAINT vsug_decider   FOREIGN KEY (decided_by)     REFERENCES users (id)                  ON DELETE SET NULL,
  CONSTRAINT vsug_accepted  FOREIGN KEY (accepted_as_id) REFERENCES video_interactions (id)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Learning events (xAPI-style "student – verb – object"), written alongside
-- attempts and progress. Nothing reads them for decisions yet: they are the
-- feed a mastery model and spaced-repetition review will use, keyed by the
-- concept / learning outcome each question checks.
CREATE TABLE learning_events (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id            BIGINT UNSIGNED NOT NULL,
  student_id           BIGINT UNSIGNED NOT NULL,
  course_id            BIGINT UNSIGNED NULL,
  content_id           BIGINT UNSIGNED NULL,
  verb                 ENUM('started','answered','skipped','reviewed','completed') NOT NULL,
  object_type          ENUM('video','video_interaction') NOT NULL,
  object_id            BIGINT UNSIGNED NOT NULL,
  outcome_statement_id BIGINT UNSIGNED NULL,
  concept              VARCHAR(190) NULL,
  is_correct           BOOLEAN NULL,
  score                DECIMAL(8,2) NULL,
  max_score            DECIMAL(8,2) NULL,
  attempt_number       SMALLINT UNSIGNED NULL,
  response_ms          INT UNSIGNED NULL,
  occurred_at          DATETIME NOT NULL,
  KEY learning_events_student_idx (student_id, occurred_at),
  KEY learning_events_concept_idx (school_id, concept),
  KEY learning_events_object_idx (object_type, object_id),
  CONSTRAINT le_school  FOREIGN KEY (school_id)            REFERENCES schools (id),
  CONSTRAINT le_student FOREIGN KEY (student_id)           REFERENCES students (id)                    ON DELETE CASCADE,
  CONSTRAINT le_course  FOREIGN KEY (course_id)            REFERENCES courses (id)                     ON DELETE SET NULL,
  CONSTRAINT le_content FOREIGN KEY (content_id)           REFERENCES content_items (id)               ON DELETE SET NULL,
  CONSTRAINT le_outcome FOREIGN KEY (outcome_statement_id) REFERENCES content_learning_statements (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. Assessments and the gradebook (spec sections 35–38)
-- -----------------------------------------------------------------------------

CREATE TABLE assessments (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id         BIGINT UNSIGNED NOT NULL,
  session_id        BIGINT UNSIGNED NOT NULL,
  course_id         BIGINT UNSIGNED NOT NULL,
  subject_id        BIGINT UNSIGNED NOT NULL,
  class_id          BIGINT UNSIGNED NOT NULL,
  teacher_id        BIGINT UNSIGNED NOT NULL,
  title             VARCHAR(190) NOT NULL,
  description       TEXT NULL,
  type              ENUM('quiz','assignment','test','project','examination') NOT NULL,
  total_marks       DECIMAL(7,2) NOT NULL,
  duration_minutes  INT UNSIGNED NULL,
  due_at            DATETIME NOT NULL,
  status            ENUM('draft','published','closed') NOT NULL DEFAULT 'draft',
  shuffle_questions BOOLEAN NOT NULL DEFAULT FALSE,
  shuffle_options   BOOLEAN NOT NULL DEFAULT FALSE,
  -- Set when this grade item records a SCORM package's score; it then has no
  -- questions of its own.
  scorm_content_id  BIGINT UNSIGNED NULL UNIQUE,
  created_at        DATETIME NULL,
  updated_at        DATETIME NULL,
  KEY assessments_course_idx (course_id, status),
  KEY assessments_class_session_idx (class_id, session_id),
  KEY assessments_school_idx (school_id),
  CONSTRAINT assessments_school  FOREIGN KEY (school_id)        REFERENCES schools (id),
  CONSTRAINT assessments_session FOREIGN KEY (session_id)       REFERENCES academic_sessions (id),
  CONSTRAINT assessments_course  FOREIGN KEY (course_id)        REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT assessments_subject FOREIGN KEY (subject_id)       REFERENCES subjects (id),
  CONSTRAINT assessments_class   FOREIGN KEY (class_id)         REFERENCES classes (id),
  CONSTRAINT assessments_teacher FOREIGN KEY (teacher_id)       REFERENCES teachers (id),
  CONSTRAINT assessments_scorm   FOREIGN KEY (scorm_content_id) REFERENCES content_items (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The question bank (spec section 37.3): questions staff keep to use again. They
-- belong to a subject (the catalogue subject, or the school's own code, which
-- stay the same from session to session), not to a course. An assessment takes
-- a copy, pictures included. The question columns are assessment_questions'.
CREATE TABLE question_bank (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id     BIGINT UNSIGNED NOT NULL,
  owner_user_id BIGINT UNSIGNED NULL,          -- who added it; NULL once their account is gone
  catalogue_subject_id BIGINT UNSIGNED NULL,
  subject_code  VARCHAR(20) NOT NULL,          -- upper case
  subject_name  VARCHAR(120) NOT NULL,         -- as it was called when saved
  level         VARCHAR(30) NULL,              -- year group ("SHS 1")
  topic         VARCHAR(120) NULL,
  difficulty    ENUM('easy','medium','hard') NOT NULL DEFAULT 'medium',
  shared        BOOLEAN NOT NULL DEFAULT FALSE,  -- with the school's other teachers of the subject
  fingerprint   CHAR(64) NOT NULL,             -- SHA-256 of the question, to tell the same one again
  type          ENUM('mcq','multi_select','true_false','fill_blank','numeric','matching','ordering','drag_words','short_answer','long_answer','essay','file') NOT NULL,
  prompt        TEXT NOT NULL,
  marks         DECIMAL(6,2) NOT NULL,         -- what it starts with in an assessment
  options       JSON NULL,
  answer        TEXT NULL,
  answers       JSON NULL,
  distractors   JSON NULL,
  tolerance     DECIMAL(12,4) NULL,
  image_file_id BIGINT UNSIGNED NULL,
  image_alt     VARCHAR(500) NULL,
  option_images JSON NULL,
  pairs         JSON NULL,
  created_at    DATETIME NULL,
  updated_at    DATETIME NULL,
  KEY question_bank_subject_idx (school_id, subject_code),
  KEY question_bank_fingerprint_idx (school_id, fingerprint),
  CONSTRAINT question_bank_school    FOREIGN KEY (school_id)            REFERENCES schools (id),
  CONSTRAINT question_bank_owner     FOREIGN KEY (owner_user_id)        REFERENCES users (id)              ON DELETE SET NULL,
  CONSTRAINT question_bank_catalogue FOREIGN KEY (catalogue_subject_id) REFERENCES catalogue_subjects (id) ON DELETE SET NULL,
  CONSTRAINT question_bank_image     FOREIGN KEY (image_file_id)        REFERENCES files (id)              ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Twelve question types (spec section 37; lib/questions.ts for how each is marked).
-- options / answers / distractors / option_images / pairs vary by type, so
-- they're JSON in the same shape the question builder uses.
CREATE TABLE assessment_questions (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assessment_id BIGINT UNSIGNED NOT NULL,
  position      INT UNSIGNED NOT NULL,
  bank_question_id BIGINT UNSIGNED NULL,  -- the bank question it was copied from (section 37.3)
  type          ENUM('mcq','multi_select','true_false','fill_blank','numeric','matching','ordering','drag_words','short_answer','long_answer','essay','file') NOT NULL,
  prompt        TEXT NOT NULL,
  marks         DECIMAL(6,2) NOT NULL,
  options       JSON NULL,       -- choices (mcq, multi_select) or items in correct order (ordering)
  answer        TEXT NULL,       -- option index, "true"/"false", accepted text ("a|b"), or a number
  answers       JSON NULL,       -- correct option indices (multi_select) or blank words (drag_words)
  distractors   JSON NULL,       -- extra wrong words (drag_words)
  tolerance     DECIMAL(12,4) NULL,  -- accepted ± for numeric
  image_file_id BIGINT UNSIGNED NULL,
  image_alt     VARCHAR(500) NULL,
  option_images JSON NULL,       -- file ids parallel to options
  pairs         JSON NULL,       -- [{left, right}] (matching)
  KEY assessment_questions_assessment_idx (assessment_id, position),
  CONSTRAINT aq_assessment FOREIGN KEY (assessment_id) REFERENCES assessments (id) ON DELETE CASCADE,
  CONSTRAINT aq_image      FOREIGN KEY (image_file_id) REFERENCES files (id)       ON DELETE SET NULL,
  CONSTRAINT aq_bank_question FOREIGN KEY (bank_question_id) REFERENCES question_bank (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A student's submission; its score is the gradebook entry (spec section 38). SCORM
-- grade items get one submission per learner holding the best score.
CREATE TABLE submissions (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assessment_id BIGINT UNSIGNED NOT NULL,
  student_id    BIGINT UNSIGNED NOT NULL,
  submitted_at  DATETIME NOT NULL,
  file_id       BIGINT UNSIGNED NULL,     -- uploaded work (assignments)
  text          MEDIUMTEXT NULL,          -- typed work
  score         DECIMAL(7,2) NULL,        -- NULL until graded
  feedback      TEXT NULL,
  graded_at     DATETIME NULL,
  graded_by     BIGINT UNSIGNED NULL,
  status        ENUM('submitted','graded','late') NOT NULL DEFAULT 'submitted',
  UNIQUE KEY submissions_assessment_student (assessment_id, student_id),
  KEY submissions_student_idx (student_id),
  CONSTRAINT submissions_assessment FOREIGN KEY (assessment_id) REFERENCES assessments (id) ON DELETE CASCADE,
  CONSTRAINT submissions_student    FOREIGN KEY (student_id)    REFERENCES students (id)    ON DELETE CASCADE,
  CONSTRAINT submissions_file       FOREIGN KEY (file_id)       REFERENCES files (id)       ON DELETE SET NULL,
  CONSTRAINT submissions_grader     FOREIGN KEY (graded_by)     REFERENCES users (id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE submission_answers (
  submission_id BIGINT UNSIGNED NOT NULL,
  question_id   BIGINT UNSIGNED NOT NULL,
  answer        TEXT NULL,
  file_id       BIGINT UNSIGNED NULL,     -- 'file' questions
  marks_awarded DECIMAL(6,2) NULL,
  PRIMARY KEY (submission_id, question_id),
  CONSTRAINT sa_submission FOREIGN KEY (submission_id) REFERENCES submissions (id)          ON DELETE CASCADE,
  CONSTRAINT sa_question   FOREIGN KEY (question_id)   REFERENCES assessment_questions (id) ON DELETE CASCADE,
  CONSTRAINT sa_file       FOREIGN KEY (file_id)       REFERENCES files (id)                ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- When a student began a timed quiz (spec section 36.3). The server keeps the
-- clock, so reloading the page doesn't restart it.
CREATE TABLE assessment_starts (
  assessment_id BIGINT UNSIGNED NOT NULL,
  student_id    BIGINT UNSIGNED NOT NULL,
  started_at    DATETIME NOT NULL,
  PRIMARY KEY (assessment_id, student_id),
  KEY assessment_starts_student_idx (student_id),
  CONSTRAINT astart_assessment FOREIGN KEY (assessment_id) REFERENCES assessments (id) ON DELETE CASCADE,
  CONSTRAINT astart_student    FOREIGN KEY (student_id)    REFERENCES students (id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The teacher's marks on a submitted PDF or picture (spec section 37.2). Places
-- are fractions of the page (0-1); an area comment also has a width and height.
-- Students see them once the submission is graded.
CREATE TABLE submission_marks (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  submission_id BIGINT UNSIGNED NOT NULL,
  page          SMALLINT UNSIGNED NOT NULL,          -- 1-based; a picture has one page
  x             DECIMAL(5,4) NOT NULL,
  y             DECIMAL(5,4) NOT NULL,
  w             DECIMAL(5,4) NULL,
  h             DECIMAL(5,4) NULL,
  kind          ENUM('comment','tick','cross') NOT NULL,
  body          VARCHAR(1000) NULL,                  -- the comment; NULL for a tick or cross
  created_by    BIGINT UNSIGNED NULL,
  created_at    DATETIME NOT NULL,
  KEY submission_marks_submission_idx (submission_id, page),
  CONSTRAINT submission_marks_submission FOREIGN KEY (submission_id) REFERENCES submissions (id) ON DELETE CASCADE,
  CONSTRAINT submission_marks_author     FOREIGN KEY (created_by)    REFERENCES users (id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. Live classroom, recordings, flip charts (spec sections 31–34)
-- -----------------------------------------------------------------------------

-- The subject teacher is always the host: nobody else is ever made host, and
-- the class ends by itself at its planned end (scheduled_at + duration +
-- breaks), even if the teacher's connection dropped (spec section 33.1).
CREATE TABLE live_sessions (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id           BIGINT UNSIGNED NOT NULL,
  session_id          BIGINT UNSIGNED NOT NULL,
  course_id           BIGINT UNSIGNED NOT NULL,
  subject_id          BIGINT UNSIGNED NOT NULL,
  class_id            BIGINT UNSIGNED NOT NULL,
  teacher_id          BIGINT UNSIGNED NOT NULL,
  title               VARCHAR(190) NOT NULL,
  description         TEXT NULL,
  scheduled_at        DATETIME NOT NULL,
  duration_minutes    INT UNSIGNED NOT NULL,
  -- Added by the teacher while the class ran; the class ends this much later.
  extended_minutes    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status              ENUM('scheduled','live','ended','cancelled') NOT NULL DEFAULT 'scheduled',
  started_at          DATETIME NULL,
  ended_at            DATETIME NULL,
  waiting_room        BOOLEAN NOT NULL DEFAULT FALSE,
  -- What students may do; the host can change these during class.
  allow_video         BOOLEAN NOT NULL DEFAULT TRUE,
  allow_unmute        BOOLEAN NOT NULL DEFAULT TRUE,
  -- While paused for a break: when, and when the teacher expects to resume.
  paused_at           DATETIME NULL,
  paused_until        DATETIME NULL,
  -- A class continued in several sittings: its part number and the part it continues.
  part                SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  continuation_of     BIGINT UNSIGNED NULL,
  -- Room name at the video provider (LiveKit).
  provider_room       VARCHAR(120) NULL UNIQUE,
  -- Since when its recording couldn't be started (spec section 34); null while it is recorded.
  recording_failed_at DATETIME NULL,
  created_at          DATETIME NULL,
  updated_at          DATETIME NULL,
  KEY live_sessions_course_idx (course_id, scheduled_at),
  KEY live_sessions_class_idx (class_id, scheduled_at),
  KEY live_sessions_status_time_idx (status, scheduled_at),
  KEY live_sessions_school_idx (school_id),
  CONSTRAINT live_sessions_school    FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT live_sessions_session   FOREIGN KEY (session_id)      REFERENCES academic_sessions (id),
  CONSTRAINT live_sessions_course    FOREIGN KEY (course_id)       REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT live_sessions_subject   FOREIGN KEY (subject_id)      REFERENCES subjects (id),
  CONSTRAINT live_sessions_class     FOREIGN KEY (class_id)        REFERENCES classes (id),
  CONSTRAINT live_sessions_teacher   FOREIGN KEY (teacher_id)      REFERENCES teachers (id),
  CONSTRAINT live_sessions_continues FOREIGN KEY (continuation_of) REFERENCES live_sessions (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Breaks: not counted in class length, recording or attendance minutes.
CREATE TABLE live_session_pauses (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  live_session_id BIGINT UNSIGNED NOT NULL,
  paused_from     DATETIME NOT NULL,
  paused_to       DATETIME NOT NULL,
  KEY live_session_pauses_live_idx (live_session_id),
  CONSTRAINT lsp_live FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE live_session_breakouts (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  live_session_id BIGINT UNSIGNED NOT NULL,
  started_at      DATETIME NOT NULL,
  ended_at        DATETIME NOT NULL,
  group_count     SMALLINT UNSIGNED NOT NULL,
  KEY live_session_breakouts_live_idx (live_session_id),
  CONSTRAINT lsb_live FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Files the teacher shared with the class during a live class (section 32): a
-- worksheet, a reading or a picture everyone in the room can open or download.
CREATE TABLE live_session_files (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  live_session_id BIGINT UNSIGNED NOT NULL,
  file_id         BIGINT UNSIGNED NOT NULL,
  shared_by       BIGINT UNSIGNED NOT NULL,
  created_at      DATETIME NULL,
  KEY live_session_files_live_idx (live_session_id),
  CONSTRAINT lsf_live FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE,
  CONSTRAINT lsf_file FOREIGN KEY (file_id)         REFERENCES files (id)         ON DELETE CASCADE,
  CONSTRAINT lsf_user FOREIGN KEY (shared_by)       REFERENCES users (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- People the host removed; they can't rejoin until the host lets them back in.
CREATE TABLE live_session_removals (
  live_session_id BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  removed_at      DATETIME NOT NULL,
  PRIMARY KEY (live_session_id, user_id),
  CONSTRAINT lsr_live FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE,
  CONSTRAINT lsr_user FOREIGN KEY (user_id)         REFERENCES users (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One recording per class (part). Watch-only unless the school allows downloads.
CREATE TABLE recordings (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  session_id       BIGINT UNSIGNED NOT NULL,
  live_session_id  BIGINT UNSIGNED NOT NULL,
  -- A class has one more recording each time everyone left and people came back.
  number           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  course_id        BIGINT UNSIGNED NOT NULL,
  class_id         BIGINT UNSIGNED NOT NULL,
  subject_id       BIGINT UNSIGNED NOT NULL,
  teacher_id       BIGINT UNSIGNED NOT NULL,
  title            VARCHAR(190) NOT NULL,
  recorded_on      DATE NOT NULL,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  size_mb          DECIMAL(10,2) NOT NULL DEFAULT 0,
  status           ENUM('processing','ready') NOT NULL DEFAULT 'processing',
  -- The video provider's id for it, and where its file is written, to finish one whose "done" message was lost.
  egress_id        VARCHAR(64) NULL,
  storage_path     VARCHAR(255) NULL,
  views            INT UNSIGNED NOT NULL DEFAULT 0,
  file_id          BIGINT UNSIGNED NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY recordings_live_number_unique (live_session_id, number),
  UNIQUE KEY recordings_egress_unique (egress_id),
  KEY recordings_course_idx (course_id),
  KEY recordings_school_idx (school_id),
  CONSTRAINT recordings_school  FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT recordings_session FOREIGN KEY (session_id)      REFERENCES academic_sessions (id),
  CONSTRAINT recordings_live    FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE,
  CONSTRAINT recordings_course  FOREIGN KEY (course_id)       REFERENCES courses (id),
  CONSTRAINT recordings_class   FOREIGN KEY (class_id)        REFERENCES classes (id),
  CONSTRAINT recordings_subject FOREIGN KEY (subject_id)      REFERENCES subjects (id),
  CONSTRAINT recordings_teacher FOREIGN KEY (teacher_id)      REFERENCES teachers (id),
  CONSTRAINT recordings_file    FOREIGN KEY (file_id)         REFERENCES files (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A teacher's saved whiteboard, reopened in another class and carried on.
CREATE TABLE flip_charts (
  id                     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id              BIGINT UNSIGNED NOT NULL,
  owner_user_id          BIGINT UNSIGNED NOT NULL,
  title                  VARCHAR(190) NOT NULL,
  subject_id             BIGINT UNSIGNED NULL,
  source_live_session_id BIGINT UNSIGNED NULL,
  -- The board of a class that is running, kept as the teacher writes; not a saved flip chart yet.
  draft_live_session_id  BIGINT UNSIGNED NULL,
  draft_writer           VARCHAR(40) NULL,     -- the browser tab that wrote it
  created_at             DATETIME NULL,
  updated_at             DATETIME NULL,
  UNIQUE KEY flip_charts_draft_unique (draft_live_session_id),
  KEY flip_charts_owner_idx (owner_user_id),
  CONSTRAINT flip_charts_school  FOREIGN KEY (school_id)              REFERENCES schools (id),
  CONSTRAINT flip_charts_owner   FOREIGN KEY (owner_user_id)          REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT flip_charts_subject FOREIGN KEY (subject_id)             REFERENCES subjects (id) ON DELETE SET NULL,
  CONSTRAINT flip_charts_live    FOREIGN KEY (source_live_session_id) REFERENCES live_sessions (id) ON DELETE SET NULL,
  CONSTRAINT flip_charts_draft   FOREIGN KEY (draft_live_session_id)  REFERENCES live_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Strokes are the whiteboard's own editable items (pen, shapes, text, maths,
-- graphs, pictures) in 0–1 board coordinates, as JSON. A picture item keeps its
-- uploaded file (files, purpose "board") as `file:<file id>` in `src`, with its
-- box in `pts`; the API swaps in a fresh address when the chart is read, and
-- lists the page's pictures in flip_chart_pictures. A page can sit on a document
-- page or picture (an imported PDF page, a presented slide).
CREATE TABLE flip_chart_pages (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  flip_chart_id      BIGINT UNSIGNED NOT NULL,
  position           INT UNSIGNED NOT NULL,
  page_key           VARCHAR(40) NULL,         -- the page's key on the teacher's screen (a running class's board)
  strokes            JSON NOT NULL,
  background_file_id BIGINT UNSIGNED NULL,
  background_width   INT UNSIGNED NULL,
  background_height  INT UNSIGNED NULL,
  background_label   VARCHAR(255) NULL,     -- "worksheet.pdf · page 3"
  image_file_id      BIGINT UNSIGNED NULL,     -- a picture of the whole page (a running class's board)
  KEY flip_chart_pages_chart_idx (flip_chart_id, position),
  CONSTRAINT fcp_chart      FOREIGN KEY (flip_chart_id)      REFERENCES flip_charts (id) ON DELETE CASCADE,
  CONSTRAINT fcp_background FOREIGN KEY (background_file_id) REFERENCES files (id)       ON DELETE SET NULL,
  CONSTRAINT fcp_image      FOREIGN KEY (image_file_id)      REFERENCES files (id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The pictures a flip chart page's items show, so a file stays while a page uses it.
CREATE TABLE flip_chart_pictures (
  flip_chart_page_id BIGINT UNSIGNED NOT NULL,
  file_id            BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (flip_chart_page_id, file_id),
  KEY flip_chart_pictures_file_idx (file_id),
  CONSTRAINT fcpic_page FOREIGN KEY (flip_chart_page_id) REFERENCES flip_chart_pages (id) ON DELETE CASCADE,
  CONSTRAINT fcpic_file FOREIGN KEY (file_id)            REFERENCES files (id)            ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. Attendance (spec section 40)
-- -----------------------------------------------------------------------------

-- Physical, live-class or activity attendance. For live classes: first join,
-- last leave, and minutes actually in the room (every stretch, minus breaks);
-- lateness is judged on the first join.
CREATE TABLE attendance_records (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  session_id       BIGINT UNSIGNED NOT NULL,
  class_id         BIGINT UNSIGNED NOT NULL,
  student_id       BIGINT UNSIGNED NOT NULL,
  attended_on      DATE NOT NULL,
  kind             ENUM('physical','live','activity') NOT NULL,
  live_session_id  BIGINT UNSIGNED NULL,
  join_time        DATETIME NULL,
  leave_time       DATETIME NULL,
  duration_minutes INT UNSIGNED NULL,
  status           ENUM('present','late','absent','excused') NOT NULL,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY attendance_live_student (live_session_id, student_id),
  KEY attendance_class_date_idx (class_id, attended_on),
  KEY attendance_student_idx (student_id, session_id),
  CONSTRAINT attendance_school  FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT attendance_session FOREIGN KEY (session_id)      REFERENCES academic_sessions (id),
  CONSTRAINT attendance_class   FOREIGN KEY (class_id)        REFERENCES classes (id),
  CONSTRAINT attendance_student FOREIGN KEY (student_id)      REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT attendance_live    FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Each stretch a student was in a live class; leaving and rejoining adds a
-- row, and ending the class never overwrites earlier rows.
CREATE TABLE attendance_segments (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  attendance_record_id BIGINT UNSIGNED NOT NULL,
  join_time            DATETIME NOT NULL,
  leave_time           DATETIME NOT NULL,
  device_label         VARCHAR(120) NULL,   -- "Chrome on Windows"
  KEY attendance_segments_record_idx (attendance_record_id, join_time),
  CONSTRAINT attendance_segments_record FOREIGN KEY (attendance_record_id) REFERENCES attendance_records (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 11. Communication: notifications, email, messages, forums, calendar (sections 41–42)
-- -----------------------------------------------------------------------------

-- user_id set = to one person; user_id NULL + school_id = to a whole school.
CREATE TABLE notifications (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NULL,
  school_id  BIGINT UNSIGNED NULL,
  kind       ENUM('assignment','quiz','material','live_upcoming','live_starting','graded','announcement','recording','meeting','system') NOT NULL,
  title      VARCHAR(190) NOT NULL,
  body       TEXT NOT NULL,
  href       VARCHAR(500) NULL,
  created_at DATETIME NOT NULL,
  KEY notifications_user_idx (user_id, created_at),
  KEY notifications_school_idx (school_id, created_at),
  CONSTRAINT notifications_user   FOREIGN KEY (user_id)   REFERENCES users (id)   ON DELETE CASCADE,
  CONSTRAINT notifications_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notification_reads (
  notification_id BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  read_at         DATETIME NOT NULL,
  -- When this person deleted a whole-school notification from their own list.
  hidden_at       DATETIME NULL,
  PRIMARY KEY (notification_id, user_id),
  CONSTRAINT nr_notification FOREIGN KEY (notification_id) REFERENCES notifications (id) ON DELETE CASCADE,
  CONSTRAINT nr_user         FOREIGN KEY (user_id)         REFERENCES users (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every email the platform sends (the mailer's outbox and history), including
-- invitations and password links, whose stored body has the link blanked out.
CREATE TABLE email_outbox (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NULL,
  school_id  BIGINT UNSIGNED NULL,
  to_address VARCHAR(190) NOT NULL,
  subject    VARCHAR(255) NOT NULL,
  body       MEDIUMTEXT NOT NULL,
  html       MEDIUMTEXT NULL,     -- designed version (Vacation Classes receipts, spec section 49.1.4); body is still sent as the plain-text part
  logo_file_id BIGINT UNSIGNED NULL, -- the logo embedded in the designed version
  kind       ENUM('assignment','quiz','material','live_upcoming','live_starting','graded','announcement','recording','meeting','system') NOT NULL,
  href       VARCHAR(500) NULL,
  status     ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  failure    VARCHAR(255) NULL,   -- why the mailer refused it
  queued_at  DATETIME NOT NULL,
  sent_at    DATETIME NULL,
  KEY email_outbox_status_idx (status, queued_at),
  KEY email_outbox_user_idx (user_id),
  KEY email_outbox_logo_idx (logo_file_id),
  CONSTRAINT email_outbox_user   FOREIGN KEY (user_id)   REFERENCES users (id)   ON DELETE SET NULL,
  CONSTRAINT email_outbox_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE SET NULL,
  CONSTRAINT email_outbox_logo   FOREIGN KEY (logo_file_id) REFERENCES files (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every SMS the platform sends: the SMS provider's outbox and delivery history.
-- Today: guardian alerts for Vacation Classes (spec section 49.1.8) — one per
-- student, live class and kind, which the unique key enforces; and sign-in codes
-- (spec section 10.1), which have no live class and whose stored body has the code
-- blanked out.
CREATE TABLE sms_outbox (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id       BIGINT UNSIGNED NOT NULL,
  student_id      BIGINT UNSIGNED NULL,
  live_session_id BIGINT UNSIGNED NULL,
  kind            ENUM('live_absent','live_left_early','signin_code','payment_reminder','vacation_group','bulk_message') NOT NULL,
  to_phone        VARCHAR(20)  NOT NULL,
  body            VARCHAR(480) NOT NULL,
  status          ENUM('queued','sent','delivered','failed') NOT NULL DEFAULT 'queued',
  -- Which partner sent it (sms_providers.driver), so its delivery report is asked of the same partner.
  provider        VARCHAR(30)  NULL,
  provider_ref    VARCHAR(120) NULL,
  -- Why it failed: the partner's answer, or "No SMS partner is set up for Mozambique".
  failure         VARCHAR(255) NULL,
  queued_at       DATETIME NOT NULL,
  sent_at         DATETIME NULL,
  delivered_at    DATETIME NULL,
  UNIQUE KEY uq_sms_outbox_alert (live_session_id, student_id, kind),
  KEY sms_outbox_school_idx (school_id, queued_at),
  KEY sms_outbox_status_idx (status, sent_at),
  CONSTRAINT sms_outbox_school  FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT sms_outbox_student FOREIGN KEY (student_id)      REFERENCES students (id)      ON DELETE SET NULL,
  CONSTRAINT sms_outbox_live    FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The Message Center (spec section 41.5): SMS, WhatsApp and email from staff with
-- messages.send to many people. Saved templates belong to the workspace.
CREATE TABLE message_templates (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(80)  NOT NULL,
  subject    VARCHAR(150) NULL,                 -- for email
  body       TEXT NOT NULL,                     -- with fields such as {first_name}
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  UNIQUE KEY message_templates_name (school_id, name),
  CONSTRAINT message_templates_school FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT message_templates_user   FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One message to many people, sent at scheduled_at. Who gets it is worked out from
-- audience when it goes, so people who joined meanwhile are included. request_key
-- comes from the page: a double click never sends twice.
CREATE TABLE bulk_messages (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id    BIGINT UNSIGNED NOT NULL,
  session_id   BIGINT UNSIGNED NOT NULL,
  request_key  CHAR(36) NOT NULL,
  channels     JSON NOT NULL,                   -- any of sms, whatsapp, email
  audience     JSON NOT NULL,                   -- who: students, guardians, teachers; all or by programme, class, subject or person
  subject      VARCHAR(150) NULL,
  body         TEXT NOT NULL,
  status       ENUM('scheduled','sent','cancelled','failed') NOT NULL DEFAULT 'scheduled',
  failure      VARCHAR(40) NULL,                -- session_closed, nobody or error
  scheduled_at DATETIME NOT NULL,
  sent_at      DATETIME NULL,
  created_by   BIGINT UNSIGNED NULL,
  created_at   DATETIME NULL,
  updated_at   DATETIME NULL,
  UNIQUE KEY bulk_messages_request (school_id, request_key),
  KEY bulk_messages_session_idx (session_id, id),
  KEY bulk_messages_due_idx (status, scheduled_at),
  CONSTRAINT bulk_messages_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT bulk_messages_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT bulk_messages_user    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Each phone or address a message went to. What became of a text or an email is in
-- its outbox row. WhatsApp is sent by a person: body is the text ready to open, and
-- done_at when they marked it sent.
CREATE TABLE bulk_message_recipients (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  message_id BIGINT UNSIGNED NOT NULL,
  channel    ENUM('sms','whatsapp','email') NOT NULL,
  student_id BIGINT UNSIGNED NULL,
  name       VARCHAR(190) NOT NULL,
  address    VARCHAR(190) NOT NULL,
  body       TEXT NULL,
  sms_id     BIGINT UNSIGNED NULL,
  email_id   BIGINT UNSIGNED NULL,
  done_at    DATETIME NULL,
  done_by    BIGINT UNSIGNED NULL,
  KEY bulk_message_recipients_idx (message_id, channel, id),
  CONSTRAINT bmr_message FOREIGN KEY (message_id) REFERENCES bulk_messages (id) ON DELETE CASCADE,
  CONSTRAINT bmr_student FOREIGN KEY (student_id) REFERENCES students (id)      ON DELETE SET NULL,
  CONSTRAINT bmr_sms     FOREIGN KEY (sms_id)     REFERENCES sms_outbox (id)    ON DELETE SET NULL,
  CONSTRAINT bmr_email   FOREIGN KEY (email_id)   REFERENCES email_outbox (id)  ON DELETE SET NULL,
  CONSTRAINT bmr_done_by FOREIGN KEY (done_by)    REFERENCES users (id)         ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Each country's SMS partner (BACKEND_PLAN.md section 13, decision D7). Partners
-- differ by country: Arkesel in Ghana, another partner elsewhere. The platform
-- administrator sets one per country; a text goes through its school's
-- country's partner, and a country with none (or switched off) records its
-- texts as failed rather than sending them another way. Keys are encrypted
-- with the application key and never sent back to a browser.
CREATE TABLE sms_providers (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id  BIGINT UNSIGNED NOT NULL,
  driver      VARCHAR(30)  NOT NULL,            -- arkesel, twilio or log (records without sending)
  sender_id   VARCHAR(20)  NOT NULL,            -- what the phone shows: a name (11 letters at most) or a number
  base_url    VARCHAR(255) NULL,                -- an Arkesel-compatible gateway's address; NULL means the partner's own
  credentials TEXT NULL,                        -- encrypted JSON: api_key, or account_sid and auth_token
  enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by  BIGINT UNSIGNED NULL,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  UNIQUE KEY sms_providers_country_uq (country_id),
  CONSTRAINT sms_providers_country    FOREIGN KEY (country_id) REFERENCES countries (id),
  CONSTRAINT sms_providers_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The phones and browsers that take push notifications (BACKEND_PLAN.md section
-- 13; spec section 41). A browser registers its Web Push subscription when its
-- user turns on device notifications: `token` is the push service's address,
-- which must be at a known push service (Google, Mozilla, Apple, Microsoft),
-- with the browser's keys for encrypting what is sent. The mobile app's FCM
-- tokens (Phase 9) go in the same table. A token belongs to one person: when
-- someone else signs in on that browser and turns notifications on, it moves
-- to them. A push service saying the address is gone deletes the row.
CREATE TABLE device_tokens (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NOT NULL,
  platform     ENUM('web','android','ios') NOT NULL,
  provider     ENUM('webpush','fcm') NOT NULL,
  token        TEXT NOT NULL,                  -- web push: the subscription's endpoint; fcm: the registration token
  token_hash   CHAR(64) NOT NULL,              -- SHA-256 of token, so one browser is stored once
  p256dh       VARCHAR(120) NULL,              -- web push: the browser's public key
  auth_secret  VARCHAR(40) NULL,               -- web push: the browser's auth secret
  label        VARCHAR(120) NULL,              -- what the person sees, e.g. "Chrome on Windows"
  created_at   DATETIME NULL,
  last_seen_at DATETIME NULL,
  UNIQUE KEY device_tokens_hash_uq (token_hash),
  KEY device_tokens_user_idx (user_id),
  CONSTRAINT device_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every push notification sent, one row per device (BACKEND_PLAN.md section 13):
-- the bell's notification, in the person's language, sent to each of their
-- devices. `failure` says why one didn't go. Rows stay when a device is
-- removed (signing out removes that browser).
CREATE TABLE push_outbox (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         BIGINT UNSIGNED NULL,
  school_id       BIGINT UNSIGNED NULL,
  device_token_id BIGINT UNSIGNED NULL,
  platform        ENUM('web','android','ios') NOT NULL,
  device_label    VARCHAR(120) NULL,              -- the device's name when sent, kept after the device is removed
  kind            ENUM('assignment','quiz','material','live_upcoming','live_starting','graded','announcement','recording','meeting','system') NOT NULL,
  title           VARCHAR(255) NOT NULL,
  body            VARCHAR(500) NOT NULL,
  href            VARCHAR(500) NULL,
  status          ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  failure         VARCHAR(255) NULL,
  queued_at       DATETIME NOT NULL,
  sent_at         DATETIME NULL,
  KEY push_outbox_status_idx (status, queued_at),
  KEY push_outbox_user_idx (user_id),
  KEY push_outbox_school_idx (school_id, queued_at),
  CONSTRAINT push_outbox_user   FOREIGN KEY (user_id)         REFERENCES users (id)         ON DELETE SET NULL,
  CONSTRAINT push_outbox_school FOREIGN KEY (school_id)       REFERENCES schools (id)       ON DELETE SET NULL,
  CONSTRAINT push_outbox_device FOREIGN KEY (device_token_id) REFERENCES device_tokens (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Direct messages (spec section 41.2). Participants always share a school.
CREATE TABLE conversations (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id       BIGINT UNSIGNED NULL,
  subject         VARCHAR(190) NULL,
  created_at      DATETIME NOT NULL,
  last_message_at DATETIME NOT NULL,
  KEY conversations_school_idx (school_id),
  CONSTRAINT conversations_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- muted/hidden are this person's own choices (spec section 41.2.1); a new
-- message clears hidden for everyone.
CREATE TABLE conversation_participants (
  conversation_id BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  muted           BOOLEAN NOT NULL DEFAULT FALSE,
  hidden          BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (conversation_id, user_id),
  KEY conversation_participants_user_idx (user_id),
  CONSTRAINT cp_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT cp_user         FOREIGN KEY (user_id)         REFERENCES users (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Meetings asked for in a chat (spec section 41.2.2). awaiting_id is whose answer
-- it waits for; suggesting another time hands it back to the other person.
CREATE TABLE chat_meetings (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id       BIGINT UNSIGNED NULL,
  conversation_id BIGINT UNSIGNED NOT NULL,
  requested_by    BIGINT UNSIGNED NOT NULL,
  awaiting_id     BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(120) NOT NULL,
  note            VARCHAR(500) NULL,
  student_id      BIGINT UNSIGNED NULL,                -- the child it is about, when a parent is involved
  starts_at       DATETIME NOT NULL,
  minutes         SMALLINT UNSIGNED NOT NULL,          -- 15, 20, 30, 45 or 60
  place           ENUM('online','school') NOT NULL,
  status          ENUM('requested','accepted','declined','cancelled') NOT NULL DEFAULT 'requested',
  reason          VARCHAR(300) NULL,                   -- why it was declined or cancelled
  created_at      DATETIME NOT NULL,
  KEY chat_meetings_conversation_idx (conversation_id, starts_at),
  KEY chat_meetings_awaiting_idx (awaiting_id, status),
  CONSTRAINT chat_meetings_school       FOREIGN KEY (school_id)       REFERENCES schools (id)       ON DELETE CASCADE,
  CONSTRAINT chat_meetings_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT chat_meetings_requested_by FOREIGN KEY (requested_by)    REFERENCES users (id)         ON DELETE CASCADE,
  CONSTRAINT chat_meetings_awaiting     FOREIGN KEY (awaiting_id)     REFERENCES users (id)         ON DELETE CASCADE,
  CONSTRAINT chat_meetings_student      FOREIGN KEY (student_id)      REFERENCES students (id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The weekly times a member of staff takes meetings, per school; parents and
-- students pick from the free slots (spec section 41.2.2).
CREATE TABLE meeting_hours (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id    BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  slot_minutes SMALLINT UNSIGNED NOT NULL,
  UNIQUE KEY meeting_hours_school_user (school_id, user_id),
  CONSTRAINT meeting_hours_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT meeting_hours_user   FOREIGN KEY (user_id)   REFERENCES users (id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE meeting_hour_windows (
  meeting_hours_id BIGINT UNSIGNED NOT NULL,
  weekday          TINYINT UNSIGNED NOT NULL,          -- 0 = Sunday … 6 = Saturday
  starts           TIME NOT NULL,
  ends             TIME NOT NULL,
  PRIMARY KEY (meeting_hours_id, weekday, starts),
  CONSTRAINT mhw_hours FOREIGN KEY (meeting_hours_id) REFERENCES meeting_hours (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- body is empty for a call or a meeting post. A call keeps its outcome and length.
CREATE TABLE messages (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_id       BIGINT UNSIGNED NOT NULL,
  body            TEXT NOT NULL,
  reply_to_id     BIGINT UNSIGNED NULL,
  meeting_id      BIGINT UNSIGNED NULL,
  call_status     ENUM('completed','missed') NULL,
  call_seconds    INT UNSIGNED NULL,
  pinned_at       DATETIME NULL,
  sent_at         DATETIME NOT NULL,
  KEY messages_conversation_idx (conversation_id, sent_at),
  KEY messages_pinned_idx (conversation_id, pinned_at),
  CONSTRAINT messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT messages_sender       FOREIGN KEY (sender_id)       REFERENCES users (id),
  CONSTRAINT messages_reply_to     FOREIGN KEY (reply_to_id)     REFERENCES messages (id)      ON DELETE SET NULL,
  CONSTRAINT messages_meeting      FOREIGN KEY (meeting_id)      REFERENCES chat_meetings (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Files and pictures sent in a chat: up to 10 a message, 25 MB each.
CREATE TABLE message_attachments (
  message_id BIGINT UNSIGNED NOT NULL,
  file_id    BIGINT UNSIGNED NOT NULL,
  position   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (message_id, file_id),
  KEY message_attachments_file_idx (file_id),
  CONSTRAINT ma_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
  CONSTRAINT ma_file    FOREIGN KEY (file_id)    REFERENCES files (id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One reaction per person per message; choosing it again removes it.
CREATE TABLE message_reactions (
  message_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  emoji      VARCHAR(16) NOT NULL,
  reacted_at DATETIME NOT NULL,
  PRIMARY KEY (message_id, user_id),
  CONSTRAINT mreact_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
  CONSTRAINT mreact_user    FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE message_reads (
  message_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  read_at    DATETIME NOT NULL,
  PRIMARY KEY (message_id, user_id),
  CONSTRAINT mr_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
  CONSTRAINT mr_user    FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One forum per course (subject × class × session); access = teaching or
-- being enrolled in the course (spec section 41.3).
CREATE TABLE forum_threads (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  session_id       BIGINT UNSIGNED NOT NULL,
  course_id        BIGINT UNSIGNED NOT NULL,
  author_id        BIGINT UNSIGNED NOT NULL,
  title            VARCHAR(190) NOT NULL,
  body             TEXT NOT NULL,
  pinned           BOOLEAN NOT NULL DEFAULT FALSE,
  locked           BOOLEAN NOT NULL DEFAULT FALSE,
  is_question      BOOLEAN NOT NULL DEFAULT FALSE,
  accepted_post_id BIGINT UNSIGNED NULL,
  created_at       DATETIME NOT NULL,
  last_activity_at DATETIME NOT NULL,
  KEY forum_threads_course_idx (course_id, pinned, last_activity_at),
  CONSTRAINT forum_threads_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT forum_threads_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT forum_threads_course  FOREIGN KEY (course_id)  REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT forum_threads_author  FOREIGN KEY (author_id)  REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE forum_posts (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  thread_id  BIGINT UNSIGNED NOT NULL,
  author_id  BIGINT UNSIGNED NOT NULL,
  body       TEXT NOT NULL,
  created_at DATETIME NOT NULL,
  KEY forum_posts_thread_idx (thread_id, created_at),
  CONSTRAINT forum_posts_thread FOREIGN KEY (thread_id) REFERENCES forum_threads (id) ON DELETE CASCADE,
  CONSTRAINT forum_posts_author FOREIGN KEY (author_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE forum_thread_reads (
  thread_id BIGINT UNSIGNED NOT NULL,
  user_id   BIGINT UNSIGNED NOT NULL,
  read_at   DATETIME NOT NULL,
  PRIMARY KEY (thread_id, user_id),
  CONSTRAINT ftr_thread FOREIGN KEY (thread_id) REFERENCES forum_threads (id) ON DELETE CASCADE,
  CONSTRAINT ftr_user   FOREIGN KEY (user_id)   REFERENCES users (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- course_id NULL = a school-wide announcement.
CREATE TABLE announcements (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id    BIGINT UNSIGNED NOT NULL,
  session_id   BIGINT UNSIGNED NOT NULL,
  course_id    BIGINT UNSIGNED NULL,
  author_id    BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(190) NOT NULL,
  body         TEXT NOT NULL,
  audience     JSON NULL,                 -- {to, by, ids, names}; NULL: everyone at the school, or the course's students
  send_email   BOOLEAN NOT NULL DEFAULT FALSE,
  status       ENUM('scheduled','sent','failed') NOT NULL DEFAULT 'sent',  -- failed: the session had closed by its time
  scheduled_at DATETIME NULL,             -- when it goes, or went, out
  told         INT UNSIGNED NULL,         -- how many people were told
  request_key  CHAR(36) NULL,             -- the same key again sends nothing new
  created_at   DATETIME NOT NULL,
  UNIQUE KEY announcements_request (school_id, request_key),
  KEY announcements_due_idx (status, scheduled_at),
  KEY announcements_school_idx (school_id, session_id, created_at),
  KEY announcements_course_idx (course_id),
  CONSTRAINT announcements_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT announcements_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT announcements_course  FOREIGN KEY (course_id)  REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT announcements_author  FOREIGN KEY (author_id)  REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Announcements to many schools at once (spec section 41.4.1), from the platform or a country's office.
CREATE TABLE platform_announcements (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id   BIGINT UNSIGNED NULL,      -- the country office it is from; NULL: the platform
  author_id    BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(190) NOT NULL,
  body         TEXT NOT NULL,
  audience     JSON NOT NULL,             -- {to, country_ids, region_ids, district_ids, kinds, ownership, school_ids, names}
  send_email   BOOLEAN NOT NULL DEFAULT FALSE,
  status       ENUM('scheduled','sent','failed') NOT NULL DEFAULT 'scheduled',  -- failed: no school matched at its time
  scheduled_at DATETIME NOT NULL,
  request_key  CHAR(36) NOT NULL,
  created_at   DATETIME NOT NULL,
  UNIQUE KEY platform_announcements_request (request_key),
  KEY platform_announcements_due_idx (status, scheduled_at),
  CONSTRAINT platform_announcements_country FOREIGN KEY (country_id) REFERENCES countries (id),
  CONSTRAINT platform_announcements_author  FOREIGN KEY (author_id)  REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The schools one went to, and how many people were told in each (NULL until they are).
CREATE TABLE platform_announcement_schools (
  announcement_id BIGINT UNSIGNED NOT NULL,
  school_id       BIGINT UNSIGNED NOT NULL,
  told            INT UNSIGNED NULL,
  PRIMARY KEY (announcement_id, school_id),
  KEY platform_ann_schools_school_idx (school_id, announcement_id),
  CONSTRAINT pas_announcement FOREIGN KEY (announcement_id) REFERENCES platform_announcements (id) ON DELETE CASCADE,
  CONSTRAINT pas_school       FOREIGN KEY (school_id)       REFERENCES schools (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- School calendar (spec section 42): events, holidays, exams.
CREATE TABLE school_events (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id  BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(190) NOT NULL,
  event_date DATE NOT NULL,
  kind       ENUM('event','holiday','exam') NOT NULL,
  created_at DATETIME NULL,
  KEY school_events_school_date_idx (school_id, event_date),
  CONSTRAINT school_events_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT school_events_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 12. Vacation Classes: pricing, bundles, registration, payment (spec section 49.1)
-- -----------------------------------------------------------------------------

-- Fee for one subject in a vacation batch, and the levels it's offered to.
CREATE TABLE vacation_prices (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  fee_minor  BIGINT UNSIGNED NOT NULL,   -- in minor units of currency (pesewas for GHS)
  currency   CHAR(3) NOT NULL,
  -- Every registration in the classes it is offered to includes it, at this fee,
  -- whatever subjects or bundle they pick (spec section 49.1.3).
  compulsory BOOLEAN NOT NULL DEFAULT FALSE,
  -- Costs nothing and takes no place in a bundle; its fee is 0 too. A paid subject
  -- without a fee isn't on offer while the batch charges by subject.
  free       BOOLEAN NOT NULL DEFAULT FALSE,
  -- What a dearer subject adds to the price of a number of subjects.
  surcharge_minor BIGINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY vacation_prices_session_subject (session_id, subject_id),
  CONSTRAINT vacation_prices_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT vacation_prices_subject FOREIGN KEY (subject_id) REFERENCES subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_price_classes (
  vacation_price_id BIGINT UNSIGNED NOT NULL,
  class_id          BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (vacation_price_id, class_id),
  CONSTRAINT vpc_price FOREIGN KEY (vacation_price_id) REFERENCES vacation_prices (id) ON DELETE CASCADE,
  CONSTRAINT vpc_class FOREIGN KEY (class_id)          REFERENCES classes (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What a number of subjects costs (spec section 49.1.3), when the batch's price_by
-- is 'bundle': one plan for every year group (class_id NULL, one per batch), and one
-- for each year group with prices of its own. Prices are without the markup.
CREATE TABLE vacation_bundle_plans (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id  BIGINT UNSIGNED NOT NULL,
  class_id    BIGINT UNSIGNED NULL,
  -- Each subject past the biggest bundle, and each added after paying once the bundle is full.
  extra_minor BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY vacation_bundle_plans_class (class_id),
  KEY vacation_bundle_plans_session_idx (session_id),
  CONSTRAINT vbp_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT vbp_class   FOREIGN KEY (class_id)   REFERENCES classes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The price of up to this many subjects. A student with fewer pays the smallest that fits.
CREATE TABLE vacation_bundle_sizes (
  plan_id     BIGINT UNSIGNED NOT NULL,
  subjects    TINYINT UNSIGNED NOT NULL,
  price_minor BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (plan_id, subjects),
  CONSTRAINT vbz_plan FOREIGN KEY (plan_id) REFERENCES vacation_bundle_plans (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Subjects sold together. No class rows = open to any level. Its price is
-- the sum of its subjects' fees, kept up to date when a fee changes (spec section 49.1.3).
CREATE TABLE vacation_bundles (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id  BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  description TEXT NULL,
  price_minor BIGINT UNSIGNED NOT NULL,  -- in minor units of currency
  currency    CHAR(3) NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  featured    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  -- Deleted by the coordinator: never offered again. The row stays, so students who chose it still have its name.
  deleted_at  DATETIME NULL,
  KEY vacation_bundles_session_idx (session_id, active),
  CONSTRAINT vacation_bundles_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_bundle_classes (
  bundle_id BIGINT UNSIGNED NOT NULL,
  class_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (bundle_id, class_id),
  CONSTRAINT vbc_bundle FOREIGN KEY (bundle_id) REFERENCES vacation_bundles (id) ON DELETE CASCADE,
  CONSTRAINT vbc_class  FOREIGN KEY (class_id)  REFERENCES classes (id)          ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_bundle_subjects (
  bundle_id  BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (bundle_id, subject_id),
  CONSTRAINT vbs_bundle  FOREIGN KEY (bundle_id)  REFERENCES vacation_bundles (id) ON DELETE CASCADE,
  CONSTRAINT vbs_subject FOREIGN KEY (subject_id) REFERENCES subjects (id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Group or channel links for a batch, on WhatsApp and Katon Chat (spec section
-- 49.1.4.5). For each app: the class's own link, else its programme's, else the one for everyone (both ids empty).
CREATE TABLE vacation_group_links (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id   BIGINT UNSIGNED NOT NULL,
  programme_id BIGINT UNSIGNED NULL,
  class_id     BIGINT UNSIGNED NULL,
  app          ENUM('whatsapp','katon_chat') NOT NULL,
  url          VARCHAR(160) NOT NULL,
  created_at   DATETIME NULL,
  updated_at   DATETIME NULL,
  UNIQUE KEY vacation_group_links_programme (programme_id, app),
  UNIQUE KEY vacation_group_links_class (class_id, app),
  KEY vacation_group_links_session_idx (session_id),
  CONSTRAINT vgl_session   FOREIGN KEY (session_id)   REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT vgl_programme FOREIGN KEY (programme_id) REFERENCES programmes (id)        ON DELETE CASCADE,
  CONSTRAINT vgl_class     FOREIGN KEY (class_id)     REFERENCES classes (id)           ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bulk registration (spec section 49.1.4.1): one uploaded list of students,
-- priced row by row and paid with one payment. The payer is a school
-- administrator (payer_user_id set) or a member of the public (parent,
-- sponsor, organisation), whose contact details are kept as given.
CREATE TABLE vacation_bulk_orders (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id         BIGINT UNSIGNED NOT NULL,
  payer_user_id      BIGINT UNSIGNED NULL,
  payer_name         VARCHAR(190) NOT NULL,
  payer_phone        VARCHAR(20) NOT NULL,
  payer_email        VARCHAR(190) NULL,
  payer_organisation VARCHAR(190) NULL,
  file_name          VARCHAR(255) NOT NULL,
  student_count      INT UNSIGNED NOT NULL,
  amount_minor       BIGINT UNSIGNED NOT NULL,   -- sum of its registrations, in minor units
  currency           CHAR(3) NOT NULL,
  status             ENUM('awaiting_payment','paid','cancelled') NOT NULL DEFAULT 'awaiting_payment',
  created_at         DATETIME NOT NULL,
  updated_at         DATETIME NULL,
  KEY vacation_bulk_orders_status_idx (session_id, status),
  CONSTRAINT vbo_session FOREIGN KEY (session_id)    REFERENCES academic_sessions (id),
  CONSTRAINT vbo_payer   FOREIGN KEY (payer_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Referral codes (spec section 49.1.4.6): each student with a confirmed place has
-- one (user_id); the coordinator makes others for agents, schools and events (name).
-- They belong to the workspace, so they work in every batch.
CREATE TABLE vacation_referral_codes (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  code        VARCHAR(16) NOT NULL,            -- capitals and numbers only
  user_id     BIGINT UNSIGNED NULL,
  name        VARCHAR(120) NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_by  BIGINT UNSIGNED NULL,
  created_at  DATETIME NOT NULL,
  updated_at  DATETIME NULL,
  UNIQUE KEY vacation_referral_codes_code (school_id, code),
  UNIQUE KEY vacation_referral_codes_user (school_id, user_id),
  CONSTRAINT vrc_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT vrc_user    FOREIGN KEY (user_id)    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT vrc_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The programmes a Vacation Classes year group is offered to (spec section 49.1.4). No rows: every programme.
CREATE TABLE vacation_class_programmes (
  class_id     BIGINT UNSIGNED NOT NULL,
  programme_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (class_id, programme_id),
  CONSTRAINT vcp_class     FOREIGN KEY (class_id)     REFERENCES classes (id) ON DELETE CASCADE,
  CONSTRAINT vcp_programme FOREIGN KEY (programme_id) REFERENCES programmes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A subject of a year group shared between teachers by programme (spec section
-- 49.1.5): this programme's students have the subject in the teaching group.
CREATE TABLE vacation_subject_groups (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id      BIGINT UNSIGNED NOT NULL,
  session_id     BIGINT UNSIGNED NOT NULL,
  class_id       BIGINT UNSIGNED NOT NULL,
  subject_id     BIGINT UNSIGNED NOT NULL,
  programme_id   BIGINT UNSIGNED NOT NULL,
  group_class_id BIGINT UNSIGNED NOT NULL,   -- classes.group_of_id = class_id
  created_at     DATETIME NOT NULL,
  UNIQUE KEY vacation_subject_groups_programme (class_id, subject_id, programme_id),
  KEY vacation_subject_groups_session_idx (session_id),
  CONSTRAINT vsg_school    FOREIGN KEY (school_id)      REFERENCES schools (id),
  CONSTRAINT vsg_session   FOREIGN KEY (session_id)     REFERENCES academic_sessions (id),
  CONSTRAINT vsg_class     FOREIGN KEY (class_id)       REFERENCES classes (id),
  CONSTRAINT vsg_subject   FOREIGN KEY (subject_id)     REFERENCES subjects (id),
  CONSTRAINT vsg_programme FOREIGN KEY (programme_id)   REFERENCES programmes (id),
  CONSTRAINT vsg_group     FOREIGN KEY (group_class_id) REFERENCES classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_registrations (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id       BIGINT UNSIGNED NOT NULL,
  user_id          BIGINT UNSIGNED NOT NULL,
  -- The student record inside the vacation workspace.
  student_id       BIGINT UNSIGNED NOT NULL,
  -- Empty until the student is placed (spec section 49.1.4.2).
  class_id         BIGINT UNSIGNED NULL,
  -- The programme the student does, asked of SHS students (spec section 49.1.4).
  programme_id     BIGINT UNSIGNED NULL,
  bundle_id        BIGINT UNSIGNED NULL,
  -- How many subjects were paid for as a bundle (vacation_bundle_sizes); NULL = priced by subject, or all free.
  bundle_size      TINYINT UNSIGNED NULL,
  amount_minor     BIGINT UNSIGNED NOT NULL,   -- in minor units of currency
  currency         CHAR(3) NOT NULL,
  status           ENUM('awaiting_payment','paid','cancelled','refunded') NOT NULL DEFAULT 'awaiting_payment',
  -- A paid student asks for a refund; granting it takes them out of the class (spec section 49.1.4.3).
  refund_requested_at DATETIME NULL,
  refund_reason    VARCHAR(300) NULL,
  refunded_at      DATETIME NULL,
  refunded_by      BIGINT UNSIGNED NULL,
  -- 'existing' = already had an account; 'new' = registered here.
  source           ENUM('existing','new') NOT NULL,
  -- The student's current school: picked from the list (home_school_id), or
  -- typed when it isn't listed (home_school_name), plus its level.
  home_school_id   BIGINT UNSIGNED NULL,
  home_school_name VARCHAR(190) NULL,
  home_school_type ENUM('SHS','JHS','Primary','TVET','College','University') NULL,
  -- Set when the registration came from a bulk upload (spec section 49.1.4.1).
  bulk_order_id    BIGINT UNSIGNED NULL,
  -- Who referred them, and how they heard about us (spec section 49.1.4.6). Group registrations aren't asked.
  referral_code_id BIGINT UNSIGNED NULL,
  heard_from       ENUM('facebook','whatsapp','instagram','tiktok','youtube','google','friend','school','radio_tv','flyer','other') NULL,
  heard_from_other VARCHAR(120) NULL,
  created_at       DATETIME NOT NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY vacation_registrations_student (session_id, student_id),
  KEY vacation_registrations_status_idx (session_id, status),
  KEY vacation_registrations_bulk_idx (bulk_order_id),
  KEY vacation_registrations_referral_idx (referral_code_id),
  CONSTRAINT vacation_registrations_programme FOREIGN KEY (programme_id) REFERENCES programmes (id),
  CONSTRAINT vr_session FOREIGN KEY (session_id)     REFERENCES academic_sessions (id),
  CONSTRAINT vr_user    FOREIGN KEY (user_id)        REFERENCES users (id),
  CONSTRAINT vr_student FOREIGN KEY (student_id)     REFERENCES students (id),
  CONSTRAINT vr_class   FOREIGN KEY (class_id)       REFERENCES classes (id),
  CONSTRAINT vr_bundle  FOREIGN KEY (bundle_id)      REFERENCES vacation_bundles (id) ON DELETE SET NULL,
  CONSTRAINT vr_home    FOREIGN KEY (home_school_id) REFERENCES schools (id)          ON DELETE SET NULL,
  CONSTRAINT vr_bulk    FOREIGN KEY (bulk_order_id)  REFERENCES vacation_bulk_orders (id) ON DELETE SET NULL,
  CONSTRAINT vr_referral FOREIGN KEY (referral_code_id) REFERENCES vacation_referral_codes (id) ON DELETE SET NULL,
  CONSTRAINT vr_refunder FOREIGN KEY (refunded_by)   REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A join code for one paid student who was not placed automatically (spec section 49.1.4.2).
-- The code is stored hashed. It belongs to that registration alone.
CREATE TABLE vacation_join_codes (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id  BIGINT UNSIGNED NOT NULL,
  student_id       BIGINT UNSIGNED NOT NULL,
  class_id         BIGINT UNSIGNED NOT NULL,
  code_hash        CHAR(64) NOT NULL,
  issued_at        DATETIME NOT NULL,
  used_at          DATETIME NULL,
  revoked_at       DATETIME NULL,
  UNIQUE KEY vacation_join_codes_registration (registration_id),
  UNIQUE KEY vacation_join_codes_hash (code_hash),
  CONSTRAINT vjc_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id) ON DELETE CASCADE,
  CONSTRAINT vjc_student      FOREIGN KEY (student_id)      REFERENCES students (id),
  CONSTRAINT vjc_class        FOREIGN KEY (class_id)        REFERENCES classes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_registration_subjects (
  registration_id BIGINT UNSIGNED NOT NULL,
  subject_id      BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (registration_id, subject_id),
  CONSTRAINT vrs_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id) ON DELETE CASCADE,
  CONSTRAINT vrs_subject      FOREIGN KEY (subject_id)      REFERENCES subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Subjects added to a registration that is already paid, with a payment of their own
-- (spec section 49.1.4.8). Once paid, they are also in vacation_registration_subjects
-- and their fee is in vacation_registrations.amount_minor.
CREATE TABLE vacation_additions (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  amount_minor    BIGINT UNSIGNED NOT NULL,   -- each subject's full fee, whenever it is added
  currency        CHAR(3) NOT NULL,
  status          ENUM('awaiting_payment','paid','cancelled','refunded') NOT NULL DEFAULT 'awaiting_payment',
  added_by        BIGINT UNSIGNED NULL,       -- the coordinator, when they added them
  added_at        DATETIME NULL,              -- when the subjects were opened to the student
  created_at      DATETIME NOT NULL,
  updated_at      DATETIME NULL,
  KEY vacation_additions_registration_idx (registration_id, status),
  CONSTRAINT va_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id) ON DELETE CASCADE,
  CONSTRAINT va_adder        FOREIGN KEY (added_by)        REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vacation_addition_subjects (
  addition_id BIGINT UNSIGNED NOT NULL,
  subject_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (addition_id, subject_id),
  CONSTRAINT vas_addition FOREIGN KEY (addition_id) REFERENCES vacation_additions (id) ON DELETE CASCADE,
  CONSTRAINT vas_subject  FOREIGN KEY (subject_id)  REFERENCES subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An incentive for a vacation batch, such as free internet data (spec section 49.1.6).
CREATE TABLE vacation_incentives (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id    BIGINT UNSIGNED NOT NULL,
  session_id   BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(120) NOT NULL,
  -- 'data' is free internet data; 'other' is anything else the coordinator records.
  kind         ENUM('data','other') NOT NULL DEFAULT 'data',
  quantity     DECIMAL(10,2) NULL,          -- e.g. 2.00
  unit         VARCHAR(20) NULL,            -- e.g. GB
  description  VARCHAR(300) NULL,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_by   BIGINT UNSIGNED NULL,
  created_at   DATETIME NOT NULL,
  updated_at   DATETIME NULL,
  KEY vacation_incentives_session_idx (session_id),
  CONSTRAINT vi_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT vi_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT vi_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Who is owed or has received a vacation incentive. A paid registration gets a pending award.
CREATE TABLE vacation_incentive_awards (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id        BIGINT UNSIGNED NOT NULL,
  incentive_id     BIGINT UNSIGNED NOT NULL,
  registration_id  BIGINT UNSIGNED NOT NULL,
  student_id       BIGINT UNSIGNED NOT NULL,
  status           ENUM('pending','issued','cancelled') NOT NULL DEFAULT 'pending',
  -- The data bundle reference, voucher or note recorded when it was issued.
  reference        VARCHAR(80) NULL,
  note             VARCHAR(300) NULL,
  issued_at        DATETIME NULL,
  issued_by        BIGINT UNSIGNED NULL,
  created_at       DATETIME NOT NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY vacation_incentive_awards_once (incentive_id, registration_id),
  KEY vacation_incentive_awards_status_idx (incentive_id, status),
  CONSTRAINT vinca_school       FOREIGN KEY (school_id)       REFERENCES schools (id),
  CONSTRAINT vinca_incentive    FOREIGN KEY (incentive_id)    REFERENCES vacation_incentives (id) ON DELETE CASCADE,
  CONSTRAINT vinca_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id) ON DELETE CASCADE,
  CONSTRAINT vinca_student      FOREIGN KEY (student_id)      REFERENCES students (id),
  CONSTRAINT vinca_issuer       FOREIGN KEY (issued_by)       REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One teacher's own hourly rate for a vacation batch (spec section 49.1.5).
-- Without one, the batch's teacher_hourly_rate_minor applies.
CREATE TABLE vacation_teacher_rates (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id          BIGINT UNSIGNED NOT NULL,
  session_id         BIGINT UNSIGNED NOT NULL,
  teacher_id         BIGINT UNSIGNED NOT NULL,
  hourly_rate_minor  INT UNSIGNED NOT NULL,
  updated_by         BIGINT UNSIGNED NULL,
  created_at         DATETIME NOT NULL,
  updated_at         DATETIME NULL,
  UNIQUE KEY vtr_once (session_id, teacher_id),
  CONSTRAINT vtr_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT vtr_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT vtr_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE CASCADE,
  CONSTRAINT vtr_editor  FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Money paid to a vacation teacher for a batch. What is owed comes from the
-- hours of live classes they held times their rate; payments are recorded here.
CREATE TABLE vacation_teacher_payouts (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id     BIGINT UNSIGNED NOT NULL,
  session_id    BIGINT UNSIGNED NOT NULL,
  teacher_id    BIGINT UNSIGNED NOT NULL,
  amount_minor  INT UNSIGNED NOT NULL,
  method        ENUM('mobile_money','bank','cash','other') NOT NULL,
  reference     VARCHAR(80) NULL,
  note          VARCHAR(300) NULL,
  paid_on       DATE NOT NULL,
  recorded_by   BIGINT UNSIGNED NULL,
  created_at    DATETIME NOT NULL,
  KEY vtp_teacher_idx (session_id, teacher_id),
  CONSTRAINT vtp_school   FOREIGN KEY (school_id)   REFERENCES schools (id),
  CONSTRAINT vtp_session  FOREIGN KEY (session_id)  REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT vtp_teacher  FOREIGN KEY (teacher_id)  REFERENCES teachers (id),
  CONSTRAINT vtp_recorder FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mobile money or card payments. A registration can have failed attempts
-- before the one that succeeds. A payment is for one registration or for a
-- whole bulk order (spec section 49.1.4.1), never both.
CREATE TABLE payments (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT UNSIGNED NULL,
  bulk_order_id   BIGINT UNSIGNED NULL,
  addition_id     BIGINT UNSIGNED NULL,      -- set with registration_id, for subjects added to a paid registration
  -- Mobile money by country (spec section 49.1.0): MTN, Telecel, AirtelTigo in Ghana; M-Pesa, e-Mola, mKesh in Mozambique.
  method          ENUM('momo_mtn','momo_telecel','momo_airteltigo','mpesa','emola','mkesh','card','cash') NOT NULL,
  amount_minor    BIGINT UNSIGNED NOT NULL,   -- in minor units of currency
  currency        CHAR(3) NOT NULL,
  reference       VARCHAR(80) NOT NULL UNIQUE,
  status          ENUM('pending','succeeded','failed','refunded') NOT NULL DEFAULT 'pending',
  phone           VARCHAR(20) NULL,         -- mobile money number
  card_last4      CHAR(4) NULL,
  paid_at         DATETIME NULL,
  created_at      DATETIME NOT NULL,
  -- When a succeeded payment was applied: the student placed, or (for a
  -- duplicate or late payment) a refund recorded. Empty = still to apply, so
  -- applying it again after a crash is safe (spec section 49.1.4).
  settled_at      DATETIME NULL,
  recorded_by     BIGINT UNSIGNED NULL,      -- the staff member who took a cash payment (spec section 49.1.4.4)
  -- What the payment partner says about it (spec section 49.1.4.4), for the payments audit.
  -- provider: the gateway that took it (paystack, saopay, test, record); empty for cash.
  provider        VARCHAR(20)  NULL,
  provider_id     VARCHAR(40)  NULL,          -- the partner's own transaction id
  -- The partner's last status (Paystack: success, failed, abandoned, ongoing, pending,
  -- reversed…) and its reason in its own words (Paystack gateway_response). Staff only.
  provider_status VARCHAR(30)  NULL,
  provider_message VARCHAR(255) NULL,
  channel         VARCHAR(30)  NULL,          -- how it was paid at the partner: mobile_money, card…
  fees_minor      BIGINT UNSIGNED NULL,       -- the partner's fee
  provider_amount_minor BIGINT UNSIGNED NULL, -- what the partner says was paid; flagged when it differs
  provider_checked_at DATETIME NULL,
  KEY payments_registration_idx (registration_id),
  KEY payments_bulk_order_idx (bulk_order_id),
  KEY payments_addition_idx (addition_id),
  CONSTRAINT payments_addition FOREIGN KEY (addition_id) REFERENCES vacation_additions (id),
  KEY payments_recorder_idx (recorded_by),
  CONSTRAINT payments_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id),
  CONSTRAINT payments_bulk_order   FOREIGN KEY (bulk_order_id)   REFERENCES vacation_bulk_orders (id),
  CONSTRAINT payments_recorder     FOREIGN KEY (recorded_by)     REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT payments_one_target CHECK ((registration_id IS NULL) <> (bulk_order_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Money going back to a payer (spec section 49.1.4.3). A payment is marked
-- 'refunded' only once its refunds are completed, never when one is granted.
-- registration_id says whose place the refund is for; a group payment can
-- have several, one per student.
CREATE TABLE payment_refunds (
  id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id         BIGINT UNSIGNED NOT NULL,
  registration_id    BIGINT UNSIGNED NULL,
  amount_minor       BIGINT UNSIGNED NOT NULL,   -- in minor units of currency
  currency           CHAR(3) NOT NULL,
  -- granted = the coordinator granted the student's request;
  -- duplicate = a second payment for a place that was already paid;
  -- late = a payment confirmed after its registration was cancelled, started again or its batch closed.
  reason             ENUM('granted','duplicate','late') NOT NULL,
  -- processing = sent to the payment partner, waiting for its answer;
  -- completed = the partner confirmed it, or a coordinator recorded paying it back by hand;
  -- failed = the partner refused it (try again, or pay it back by hand);
  -- manual = cash, or a partner with no refunds by API: pay it back by hand, then record it.
  status             ENUM('processing','completed','failed','manual') NOT NULL,
  provider_reference VARCHAR(80) NULL,
  note               VARCHAR(300) NULL,
  requested_by       BIGINT UNSIGNED NULL,
  settled_by         BIGINT UNSIGNED NULL,
  created_at         DATETIME NOT NULL,
  settled_at         DATETIME NULL,
  KEY payment_refunds_payment_idx (payment_id),
  KEY payment_refunds_registration_idx (registration_id),
  KEY payment_refunds_status_idx (status),
  CONSTRAINT payment_refunds_payment      FOREIGN KEY (payment_id)      REFERENCES payments (id),
  CONSTRAINT payment_refunds_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id),
  CONSTRAINT payment_refunds_requester    FOREIGN KEY (requested_by)    REFERENCES users (id),
  CONSTRAINT payment_refunds_settler      FOREIGN KEY (settled_by)      REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Everything that passed between the platform and a payment partner (spec section
-- 49.1.4.4): a charge started or refused, each status check, every webhook (also
-- the ones whose signature failed, with no payment), status changes, refunds, and
-- what the check against the partner's own list found. Never keys or card numbers.
CREATE TABLE payment_events (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id      BIGINT UNSIGNED NULL,
  provider        VARCHAR(20)  NOT NULL,
  reference       VARCHAR(80)  NULL,
  -- started = the partner took the charge; refused = it would not start it;
  -- checked = we asked for its status; webhook = a signed notice arrived;
  -- webhook_rejected = a notice whose signature failed; status = our status changed;
  -- refund = a refund was sent or its status checked;
  -- mismatch = the partner's list disagrees with ours (amount, status, or a payment we don't have).
  kind            ENUM('started','refused','checked','webhook','webhook_rejected','status','refund','mismatch') NOT NULL,
  provider_status VARCHAR(30)  NULL,
  message         VARCHAR(300) NULL,
  amount_minor    BIGINT UNSIGNED NULL,
  details         JSON NULL,                  -- the partner's fields we keep (channel, fees, attempts…)
  user_id         BIGINT UNSIGNED NULL,       -- staff who caused it, if any
  created_at      DATETIME NOT NULL,
  KEY payment_events_payment_idx (payment_id, id),
  KEY payment_events_reference_idx (reference),
  KEY payment_events_created_idx (created_at),
  CONSTRAINT payment_events_payment FOREIGN KEY (payment_id) REFERENCES payments (id),
  CONSTRAINT payment_events_user    FOREIGN KEY (user_id)    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reminders to finish paying (spec section 49.1.4.4): by SMS to the student and the
-- guardian, and by email to the student. auto_step 1 and 2 are the automatic
-- reminders (3 and 24 hours after registering), at most once each per address;
-- manual reminders a coordinator sent have no step.
CREATE TABLE payment_reminders (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  channel         ENUM('sms','email') NOT NULL,
  to_address      VARCHAR(190) NOT NULL,
  auto_step       TINYINT UNSIGNED NULL,
  sent_by         BIGINT UNSIGNED NULL,
  sms_id          BIGINT UNSIGNED NULL,
  created_at      DATETIME NOT NULL,
  UNIQUE KEY payment_reminders_auto (registration_id, auto_step, to_address),
  KEY payment_reminders_registration_idx (registration_id, created_at),
  CONSTRAINT payment_reminders_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id),
  CONSTRAINT payment_reminders_sender       FOREIGN KEY (sent_by)         REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT payment_reminders_sms          FOREIGN KEY (sms_id)          REFERENCES sms_outbox (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A coordinator's notes on following up someone who hasn't paid (spec section 49.1.4.4).
CREATE TABLE payment_follow_ups (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  outcome         ENUM('called','no_answer','will_pay','not_interested','other') NOT NULL,
  note            VARCHAR(500) NULL,
  user_id         BIGINT UNSIGNED NULL,
  created_at      DATETIME NOT NULL,
  KEY payment_follow_ups_registration_idx (registration_id, created_at),
  CONSTRAINT payment_follow_ups_registration FOREIGN KEY (registration_id) REFERENCES vacation_registrations (id),
  CONSTRAINT payment_follow_ups_user         FOREIGN KEY (user_id)         REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 13. Audit log (spec section 50)
-- -----------------------------------------------------------------------------

-- actor_name is kept as written, so the log still reads correctly after the
-- user is renamed or removed.
CREATE TABLE audit_logs (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  at         DATETIME NOT NULL,
  actor_id   BIGINT UNSIGNED NULL,
  actor_name VARCHAR(190) NOT NULL,
  school_id  BIGINT UNSIGNED NULL,
  category   ENUM('school','user','academic','rbac','lms','assessment','live','system') NOT NULL,
  action     VARCHAR(190) NOT NULL,
  target     VARCHAR(255) NOT NULL,
  -- The fields before and after, e.g. {"status": ["pending", "active"]}. Never
  -- passwords, codes or secrets.
  changes    JSON NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  KEY audit_logs_school_at_idx (school_id, at),
  KEY audit_logs_category_at_idx (category, at),
  CONSTRAINT audit_logs_actor  FOREIGN KEY (actor_id)  REFERENCES users (id)   ON DELETE SET NULL,
  CONSTRAINT audit_logs_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 14. Links that point "forward" to tables created later
-- -----------------------------------------------------------------------------

ALTER TABLE content_items
  ADD CONSTRAINT content_items_assessment FOREIGN KEY (assessment_id)   REFERENCES assessments (id)   ON DELETE SET NULL,
  ADD CONSTRAINT content_items_live       FOREIGN KEY (live_session_id) REFERENCES live_sessions (id) ON DELETE SET NULL,
  ADD CONSTRAINT content_items_recording  FOREIGN KEY (recording_id)    REFERENCES recordings (id)    ON DELETE SET NULL,
  ADD CONSTRAINT content_items_video      FOREIGN KEY (video_id)        REFERENCES video_assets (id)  ON DELETE SET NULL;

ALTER TABLE forum_threads
  ADD CONSTRAINT forum_threads_accepted FOREIGN KEY (accepted_post_id) REFERENCES forum_posts (id) ON DELETE SET NULL;

SET FOREIGN_KEY_CHECKS = 1;

-- -----------------------------------------------------------------------------
-- 15. Reference data every install needs
-- -----------------------------------------------------------------------------

INSERT INTO platform_settings (id, platform_name, support_email) VALUES (1, 'Katon360 Classroom', 'info@katon360.com');
-- Platform usernames start at KTNC1000001 (spec section 10.1). Older cp names keep working.
INSERT INTO sequences (name, last_value) VALUES ('platform_username', 1000000);

-- Ghana, the first country, and its two kinds of school code (spec section 10.1).
-- Mozambique has one ministry code, whose format isn't confirmed yet, and no code
-- that starts usernames: its students sign in with the platform username.
INSERT INTO countries (id, code, name, currency, default_locale, default_timezone, region_label, district_label, subregion, dial_code, calendar_year, semester_categories, vacation_classes) VALUES
  (1, 'GH', 'Ghana',      'GHS', 'en', 'Africa/Accra',  'Region',   'District', 'West Africa',     '+233', FALSE, 'SHS,TVET,College,University', TRUE),
  (2, 'MZ', 'Mozambique', 'MZN', 'pt', 'Africa/Maputo', 'Province', 'District', 'Southern Africa', '+258', TRUE,  'College,University', FALSE),
  (3, 'NG', 'Nigeria',    'NGN', 'en', 'Africa/Lagos',  'State',    'LGA',      'West Africa',     '+234', FALSE, 'College,University', FALSE),
  (4, 'CI', 'Côte d''Ivoire', 'XOF', 'fr', 'Africa/Abidjan', 'Region', 'Department', 'West Africa', '+225', FALSE, 'College,University', FALSE);
INSERT INTO school_identifier_schemes (country_id, code, name, pattern, sign_in, prefixes_usernames, required_for) VALUES
  (1, 'waec',     'WAEC code',        '^[0-9]{7}$', TRUE, TRUE,  'SHS,JHS'),
  (1, 'ges_emis', 'GES EMIS code',    '^[0-9]{6,10}$', TRUE, FALSE, 'SHS,JHS,Primary,TVET,College,University'),
  (2, 'ministry', 'Código da Escola', NULL,         TRUE, FALSE, 'SHS,JHS,Primary,TVET,College,University'),
  (3, 'waec',     'WAEC code',        '^[0-9]{7}$', TRUE, TRUE,  'SHS'),
  (3, 'ministry', 'NEMIS school code', NULL,        TRUE, FALSE, 'SHS,JHS,Primary,TVET,College,University'),
  (4, 'ministry', 'Code établissement', NULL,       TRUE, FALSE, 'SHS,JHS,Primary,TVET,College,University');

INSERT INTO roles (`key`, name, description, is_system, scope) VALUES
  ('super_admin',  'Super Administrator',  'Runs the platform: schools, catalogue, national analytics.', TRUE, 'platform'),
  ('country_admin','Country Administrator','Sets up and looks after the schools in one country (users.country_id).', TRUE, 'platform'),
  ('school_admin', 'School Administrator', 'Runs one school. Signs in with the school''s official code (ministry or WAEC code).', TRUE, 'school'),
  ('vacation_coordinator', 'Vacation Classes Coordinator', 'Runs one country''s Vacation Classes: batches, prices, registrations, payments, refunds and teachers. Signs in with their email.', TRUE, 'school'),
  ('teacher',      'Teacher',              'Teaches courses and runs live classes.', TRUE, 'school'),
  ('student',      'Student',              'Learns, joins live classes, submits work.', TRUE, 'school'),
  ('guardian',     'Parent / Guardian',    'Follows their children''s progress, grades, work and attendance where the school has parent access. Scoped by guardian_links, not permissions.', TRUE, 'school');

-- Permission catalogue, generated from lib/permissions.ts (PERMISSION_GROUPS).
INSERT INTO permissions (`key`, group_key, label) VALUES
  ('schools.view', 'schools', 'View schools'),
  ('schools.create', 'schools', 'Create schools'),
  ('schools.update', 'schools', 'Edit schools'),
  ('schools.delete', 'schools', 'Delete schools'),
  ('schools.suspend', 'schools', 'Suspend schools'),
  ('users.view', 'users', 'View users'),
  ('users.create', 'users', 'Create users'),
  ('users.update', 'users', 'Edit users'),
  ('users.delete', 'users', 'Delete users'),
  ('users.import', 'users', 'Import users'),
  ('students.view', 'students', 'View students'),
  ('students.create', 'students', 'Create students'),
  ('students.update', 'students', 'Edit students'),
  ('students.delete', 'students', 'Delete students'),
  ('students.import', 'students', 'Import students'),
  ('students.export', 'students', 'Export students'),
  ('students.promote', 'students', 'Promote and graduate students'),
  ('students.transfer', 'students', 'Transfer students to and from other schools'),
  ('guardians.view', 'guardians', 'View parents and guardians'),
  ('guardians.manage', 'guardians', 'Add and remove parent accounts'),
  ('teachers.view', 'teachers', 'View teachers'),
  ('teachers.create', 'teachers', 'Create teachers'),
  ('teachers.update', 'teachers', 'Edit teachers'),
  ('teachers.delete', 'teachers', 'Delete teachers'),
  ('academic_sessions.view', 'academic_sessions', 'View sessions'),
  ('academic_sessions.create', 'academic_sessions', 'Create sessions'),
  ('academic_sessions.update', 'academic_sessions', 'Edit sessions'),
  ('academic_sessions.activate', 'academic_sessions', 'Activate sessions'),
  ('programmes.view', 'programmes', 'View programmes'),
  ('programmes.create', 'programmes', 'Create programmes'),
  ('programmes.update', 'programmes', 'Edit programmes'),
  ('programmes.delete', 'programmes', 'Delete programmes'),
  ('classes.view', 'classes', 'View classes'),
  ('classes.create', 'classes', 'Create classes'),
  ('classes.update', 'classes', 'Edit classes'),
  ('classes.delete', 'classes', 'Delete classes'),
  ('subjects.view', 'subjects', 'View subjects'),
  ('subjects.create', 'subjects', 'Create subjects'),
  ('subjects.update', 'subjects', 'Edit subjects'),
  ('subjects.delete', 'subjects', 'Delete subjects'),
  ('subjects.assign', 'subjects', 'Assign teachers & students'),
  ('courses.view', 'courses', 'View courses'),
  ('courses.create', 'courses', 'Create courses'),
  ('courses.update', 'courses', 'Edit courses'),
  ('courses.delete', 'courses', 'Delete courses'),
  ('modules.create', 'modules', 'Create modules'),
  ('modules.update', 'modules', 'Edit modules'),
  ('modules.delete', 'modules', 'Delete modules'),
  ('content.create', 'content', 'Create content'),
  ('content.update', 'content', 'Edit content'),
  ('content.delete', 'content', 'Delete content'),
  ('content.publish', 'content', 'Publish content'),
  ('library.manage', 'library', 'Manage the shared learning materials library'),
  ('class_materials.manage', 'class_materials', 'Add and delete class materials'),
  ('scorm.upload', 'scorm', 'Add SCORM packages to courses'),
  ('scorm.export', 'scorm', 'Export courses as SCORM packages'),
  ('live_classes.view', 'live_classes', 'View live classes'),
  ('live_classes.create', 'live_classes', 'Create live classes'),
  ('live_classes.schedule', 'live_classes', 'Schedule live classes'),
  ('live_classes.start', 'live_classes', 'Start live classes'),
  ('live_classes.end', 'live_classes', 'End live classes'),
  ('live_classes.recordings', 'live_classes', 'Access recordings'),
  ('live_classes.download_recordings', 'live_classes', 'Download class recordings'),
  ('assessments.view', 'assessments', 'View assessments'),
  ('assessments.create', 'assessments', 'Create assessments'),
  ('assessments.update', 'assessments', 'Edit assessments'),
  ('assessments.delete', 'assessments', 'Delete assessments'),
  ('assessments.grade', 'assessments', 'Grade students'),
  ('assessments.export', 'assessments', 'Export grades'),
  ('grading.manage', 'grading', 'Set grading bands'),
  ('report_cards.manage', 'report_cards', 'Prepare and publish report cards'),
  ('certificates.issue', 'certificates', 'Give and withdraw certificates'),
  ('announcements.manage', 'announcements', 'Post school-wide announcements'),
  ('announcements.broadcast', 'announcements', 'Send announcements to many schools at once'),
  ('messages.send', 'messages', 'Send SMS, WhatsApp and email messages'),
  ('calendar.manage', 'calendar', 'Add and change school events'),
  ('vacation.view', 'vacation', 'View Vacation Classes'),
  ('vacation.batches', 'vacation', 'Set up and close batches'),
  ('vacation.pricing', 'vacation', 'Set prices and bundles'),
  ('vacation.registrations', 'vacation', 'Manage registrations, cash payments and join codes'),
  ('vacation.refunds', 'vacation', 'Grant and refuse refunds'),
  ('vacation.teachers', 'vacation', 'Link and match teachers'),
  ('vacation.incentives', 'vacation', 'Manage incentives'),
  ('vacation.alerts', 'vacation', 'Set guardian alerts'),
  ('vacation.pay', 'vacation', 'Set teacher pay and record payments'),
  ('analytics.school', 'analytics', 'School analytics'),
  ('analytics.district', 'analytics', 'District analytics'),
  ('analytics.region', 'analytics', 'Regional analytics'),
  ('analytics.national', 'analytics', 'National analytics'),
  ('analytics.global', 'analytics', 'Global analytics (all countries)');

-- Each built-in role's default permissions (lib/permissions.ts DEFAULT_ROLE_PERMISSIONS).
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('schools.view', 'schools.create', 'schools.update', 'schools.delete', 'schools.suspend', 'users.view', 'users.create', 'users.update', 'users.delete', 'users.import', 'students.view', 'students.create', 'students.update', 'students.delete', 'students.import', 'students.export', 'students.promote', 'students.transfer', 'guardians.view', 'guardians.manage', 'teachers.view', 'teachers.create', 'teachers.update', 'teachers.delete', 'academic_sessions.view', 'academic_sessions.create', 'academic_sessions.update', 'academic_sessions.activate', 'programmes.view', 'programmes.create', 'programmes.update', 'programmes.delete', 'classes.view', 'classes.create', 'classes.update', 'classes.delete', 'subjects.view', 'subjects.create', 'subjects.update', 'subjects.delete', 'subjects.assign', 'courses.view', 'courses.create', 'courses.update', 'courses.delete', 'modules.create', 'modules.update', 'modules.delete', 'content.create', 'content.update', 'content.delete', 'content.publish', 'library.manage', 'class_materials.manage', 'scorm.upload', 'scorm.export', 'live_classes.view', 'live_classes.create', 'live_classes.schedule', 'live_classes.start', 'live_classes.end', 'live_classes.recordings', 'live_classes.download_recordings', 'assessments.view', 'assessments.create', 'assessments.update', 'assessments.delete', 'assessments.grade', 'assessments.export', 'grading.manage', 'report_cards.manage', 'certificates.issue', 'announcements.manage', 'announcements.broadcast', 'messages.send', 'calendar.manage', 'vacation.view', 'vacation.batches', 'vacation.pricing', 'vacation.registrations', 'vacation.refunds', 'vacation.teachers', 'vacation.incentives', 'vacation.alerts', 'vacation.pay', 'analytics.school', 'analytics.district', 'analytics.region', 'analytics.national', 'analytics.global')
  WHERE r.`key` = 'super_admin';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('students.view', 'students.create', 'students.update', 'students.delete', 'students.import', 'students.export', 'students.promote', 'students.transfer', 'guardians.view', 'guardians.manage', 'teachers.view', 'teachers.create', 'teachers.update', 'teachers.delete', 'academic_sessions.view', 'academic_sessions.create', 'academic_sessions.update', 'academic_sessions.activate', 'programmes.view', 'programmes.create', 'programmes.update', 'programmes.delete', 'classes.view', 'classes.create', 'classes.update', 'classes.delete', 'subjects.view', 'subjects.create', 'subjects.update', 'subjects.delete', 'subjects.assign', 'courses.view', 'courses.create', 'courses.update', 'courses.delete', 'modules.create', 'modules.update', 'modules.delete', 'content.create', 'content.update', 'content.delete', 'content.publish', 'live_classes.view', 'live_classes.create', 'live_classes.schedule', 'live_classes.start', 'live_classes.end', 'live_classes.recordings', 'live_classes.download_recordings', 'assessments.view', 'assessments.create', 'assessments.update', 'assessments.delete', 'assessments.grade', 'assessments.export', 'grading.manage', 'users.view', 'users.create', 'users.update', 'users.import', 'analytics.school', 'class_materials.manage', 'report_cards.manage', 'certificates.issue', 'announcements.manage', 'calendar.manage')
  WHERE r.`key` = 'school_admin';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('students.view', 'students.create', 'students.update', 'students.delete', 'students.import', 'students.export', 'students.promote', 'students.transfer', 'guardians.view', 'guardians.manage', 'teachers.view', 'teachers.create', 'teachers.update', 'teachers.delete', 'academic_sessions.view', 'academic_sessions.create', 'academic_sessions.update', 'academic_sessions.activate', 'programmes.view', 'programmes.create', 'programmes.update', 'programmes.delete', 'classes.view', 'classes.create', 'classes.update', 'classes.delete', 'subjects.view', 'subjects.create', 'subjects.update', 'subjects.delete', 'subjects.assign', 'courses.view', 'courses.create', 'courses.update', 'courses.delete', 'modules.create', 'modules.update', 'modules.delete', 'content.create', 'content.update', 'content.delete', 'content.publish', 'live_classes.view', 'live_classes.create', 'live_classes.schedule', 'live_classes.start', 'live_classes.end', 'live_classes.recordings', 'live_classes.download_recordings', 'assessments.view', 'assessments.create', 'assessments.update', 'assessments.delete', 'assessments.grade', 'assessments.export', 'grading.manage', 'users.view', 'users.create', 'users.update', 'users.import', 'analytics.school', 'class_materials.manage', 'report_cards.manage', 'certificates.issue', 'announcements.manage', 'calendar.manage', 'messages.send', 'vacation.view', 'vacation.batches', 'vacation.pricing', 'vacation.registrations', 'vacation.refunds', 'vacation.teachers', 'vacation.incentives', 'vacation.alerts', 'vacation.pay')
  WHERE r.`key` = 'vacation_coordinator';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('schools.view', 'schools.create', 'schools.update', 'schools.suspend', 'users.view', 'users.create', 'users.update', 'analytics.national', 'analytics.region', 'analytics.district', 'analytics.school', 'class_materials.manage', 'grading.manage', 'announcements.broadcast')
  WHERE r.`key` = 'country_admin';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('students.view', 'classes.view', 'subjects.view', 'courses.view', 'courses.update', 'modules.create', 'modules.update', 'modules.delete', 'content.create', 'content.update', 'content.delete', 'content.publish', 'live_classes.view', 'live_classes.create', 'live_classes.schedule', 'live_classes.start', 'live_classes.end', 'live_classes.recordings', 'assessments.view', 'assessments.create', 'assessments.update', 'assessments.delete', 'assessments.grade', 'assessments.export', 'certificates.issue')
  WHERE r.`key` = 'teacher';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p ON p.`key` IN ('courses.view', 'subjects.view', 'classes.view', 'live_classes.view', 'live_classes.recordings', 'assessments.view')
  WHERE r.`key` = 'student';

-- Grading schemes (spec section 38.2): how a percentage is shown as a grade.
-- Each country has one, set by the Super Administrator or its country
-- administrators; a school may use its own instead. Exactly one of country_id
-- and school_id is set. A 'bands' scheme turns a percentage into the label of
-- the highest band it reaches (Ghana's WAEC A1 to F9); a 'scale' scheme shows
-- it as a mark out of scale_max, passing from scale_pass (Mozambique's 0 to 20).
-- A country with no scheme uses Ghana's WAEC bands.
CREATE TABLE grading_schemes (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  country_id  BIGINT UNSIGNED NULL UNIQUE,
  school_id   BIGINT UNSIGNED NULL UNIQUE,
  kind        ENUM('bands','scale') NOT NULL DEFAULT 'bands',
  scale_max   SMALLINT UNSIGNED NULL,
  scale_pass  DECIMAL(5,2) NULL,
  updated_by  BIGINT UNSIGNED NULL,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  CONSTRAINT grading_schemes_country FOREIGN KEY (country_id) REFERENCES countries (id) ON DELETE CASCADE,
  CONSTRAINT grading_schemes_school  FOREIGN KEY (school_id)  REFERENCES schools (id)   ON DELETE CASCADE,
  CONSTRAINT grading_schemes_user    FOREIGN KEY (updated_by) REFERENCES users (id)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A 'bands' scheme's bands: from min_percent up to the next band.
CREATE TABLE grading_bands (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  scheme_id   BIGINT UNSIGNED NOT NULL,
  min_percent DECIMAL(5,2) NOT NULL,
  label       VARCHAR(20) NOT NULL,
  remark      VARCHAR(60) NOT NULL DEFAULT '',
  passing     BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY grading_bands_scheme_min (scheme_id, min_percent),
  CONSTRAINT grading_bands_scheme FOREIGN KEY (scheme_id) REFERENCES grading_schemes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO grading_schemes (id, country_id, kind, scale_max, scale_pass) VALUES
  (1, 1, 'bands', NULL, NULL),
  (2, 2, 'scale', 20, 10);
INSERT INTO grading_bands (scheme_id, min_percent, label, remark, passing) VALUES
  (1, 80, 'A1', 'Excellent', TRUE),
  (1, 70, 'B2', 'Very Good', TRUE),
  (1, 65, 'B3', 'Good', TRUE),
  (1, 60, 'C4', 'Credit', TRUE),
  (1, 55, 'C5', 'Credit', TRUE),
  (1, 50, 'C6', 'Credit', TRUE),
  (1, 45, 'D7', 'Pass', TRUE),
  (1, 40, 'E8', 'Pass', TRUE),
  (1, 0,  'F9', 'Fail', FALSE);

-- How many of a school's people used the platform each day (the dashboards'
-- activity charts, spec sections 12 and 14). A person counts once a day, on
-- their first signed-in request of the day (UTC), which is when
-- users.last_active_at moves to today; the *_month columns count those for
-- whom it was also the first of the month, so a month's active people are the
-- sum of its days. Platform staff, who belong to no school, aren't counted.
CREATE TABLE school_activity_days (
  school_id      BIGINT UNSIGNED NOT NULL,
  day            DATE NOT NULL,
  students       INT UNSIGNED NOT NULL DEFAULT 0,
  teachers       INT UNSIGNED NOT NULL DEFAULT 0,
  others         INT UNSIGNED NOT NULL DEFAULT 0,  -- administrators, parents and other staff
  students_month INT UNSIGNED NOT NULL DEFAULT 0,
  teachers_month INT UNSIGNED NOT NULL DEFAULT 0,
  others_month   INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (school_id, day),
  KEY school_activity_days_day_idx (day),
  CONSTRAINT school_activity_days_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Katon AI Tutor (spec section 30.3): one chat per student and course, private
-- to the student. The tutor's knowledge is built from the course on each
-- message, never stored: answers to open work are left out of it.
CREATE TABLE tutor_chats (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  session_id  BIGINT UNSIGNED NOT NULL,
  student_id  BIGINT UNSIGNED NOT NULL,
  course_id   BIGINT UNSIGNED NOT NULL,
  -- Asked before the first chat in the subject (spec section 30.3.1).
  confidence  ENUM('hard','okay','confident') NULL,
  struggles   VARCHAR(300) NULL,          -- the student's own words: what they find hard
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  UNIQUE KEY tutor_chats_student_course (student_id, course_id),
  KEY tutor_chats_school_session (school_id, session_id),
  CONSTRAINT tutor_chats_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT tutor_chats_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT tutor_chats_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT tutor_chats_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- How a student likes to learn, told to Katon AI Tutor once and used for every
-- subject (spec section 30.3.1). Not session-scoped: it carries over to later years.
CREATE TABLE tutor_profiles (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  student_id  BIGINT UNSIGNED NOT NULL UNIQUE,
  style       ENUM('steps','examples','short') NOT NULL,
  goal        ENUM('lessons','work','exams','ahead') NOT NULL,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  KEY tutor_profiles_school (school_id),
  CONSTRAINT tutor_profiles_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT tutor_profiles_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tutor_messages (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  chat_id     BIGINT UNSIGNED NOT NULL,
  role        ENUM('student','tutor') NOT NULL,
  body        TEXT NOT NULL,
  -- The tutor's reply type.
  kind        ENUM('explain','hint','answer','quiz','help','off_topic') NULL,
  -- Lessons and work the reply links to: [{kind, id, title}].
  refs        JSON NULL,
  -- 'stand-in', or the model that wrote the reply.
  engine      VARCHAR(60) NULL,
  -- Tokens used, for a model's replies (AI usage and cost reports).
  input_tokens  INT UNSIGNED NULL,
  output_tokens INT UNSIGNED NULL,
  created_at  DATETIME NULL,
  KEY tutor_messages_chat (chat_id, created_at),
  CONSTRAINT tutor_messages_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT tutor_messages_chat FOREIGN KEY (chat_id) REFERENCES tutor_chats (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Report cards, certificates and the school's signature and stamp
-- (spec sections 5.3, 38.3, 38.4 and 38.5)
-- -----------------------------------------------------------------------------

-- The school's logo is a stored picture (purpose 'branding'), public like a letterhead.
ALTER TABLE schools
  ADD CONSTRAINT schools_logo FOREIGN KEY (logo_file_id) REFERENCES files (id) ON DELETE SET NULL;

-- One row per school, made the first time anything here is saved; no row means the defaults.
-- The signature and stamp (files of purpose 'branding') are only for the school's staff and
-- its printed documents, never the public check page.
CREATE TABLE school_document_settings (
  school_id            BIGINT UNSIGNED PRIMARY KEY,
  -- The staff member chosen as head (spec section 5.3). head_name is their name when chosen.
  head_user_id         BIGINT UNSIGNED NULL,
  head_name            VARCHAR(120) NULL,
  head_title           VARCHAR(60)  NULL,             -- "Headmistress", "Principal"
  signature_file_id    BIGINT UNSIGNED NULL,
  stamp_file_id        BIGINT UNSIGNED NULL,
  -- Report cards (section 38.3): the class score's share of 100, in steps of 5; the exam gets the rest.
  class_share          TINYINT UNSIGNED NOT NULL DEFAULT 30,
  show_positions       BOOLEAN NOT NULL DEFAULT FALSE,
  -- Course certificates (section 38.4): NULL = finishing every lesson is enough.
  certificate_pass_mark TINYINT UNSIGNED NULL,
  updated_by           BIGINT UNSIGNED NULL,
  created_at           DATETIME NULL,
  updated_at           DATETIME NULL,
  CONSTRAINT sds_school    FOREIGN KEY (school_id)         REFERENCES schools (id) ON DELETE CASCADE,
  CONSTRAINT sds_head      FOREIGN KEY (head_user_id)      REFERENCES users (id)   ON DELETE SET NULL,
  CONSTRAINT sds_signature FOREIGN KEY (signature_file_id) REFERENCES files (id)   ON DELETE SET NULL,
  CONSTRAINT sds_stamp     FOREIGN KEY (stamp_file_id)     REFERENCES files (id)   ON DELETE SET NULL,
  CONSTRAINT sds_updater   FOREIGN KEY (updated_by)        REFERENCES users (id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A person's profile photo (purpose 'avatar').
ALTER TABLE users
  ADD CONSTRAINT users_avatar FOREIGN KEY (avatar_file_id) REFERENCES files (id) ON DELETE SET NULL;

-- Class and subject cover pictures (sections 18 and 19).
ALTER TABLE classes
  ADD CONSTRAINT classes_thumbnail FOREIGN KEY (thumbnail_file_id) REFERENCES files (id) ON DELETE SET NULL;
ALTER TABLE subjects
  ADD CONSTRAINT subjects_thumbnail FOREIGN KEY (thumbnail_file_id) REFERENCES files (id) ON DELETE SET NULL;

-- A student's terminal report for one session (section 38.3). While 'draft' the
-- scores are worked out live from the gradebook; publishing saves the numbers
-- and names as printed and gives the card a check code. A withdrawn card keeps
-- its old code (shown as withdrawn); publishing again gives it a new one.
CREATE TABLE report_cards (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id           BIGINT UNSIGNED NOT NULL,
  session_id          BIGINT UNSIGNED NOT NULL,
  student_id          BIGINT UNSIGNED NOT NULL,
  class_id            BIGINT UNSIGNED NULL,
  status              ENUM('draft','published') NOT NULL DEFAULT 'draft',
  -- The class teacher's entries.
  conduct             VARCHAR(60)  NULL,
  attitude            VARCHAR(60)  NULL,
  interest            VARCHAR(60)  NULL,
  class_teacher_remark VARCHAR(500) NULL,
  days_present        SMALLINT UNSIGNED NULL,
  days_open           SMALLINT UNSIGNED NULL,
  next_term_begins    DATE NULL,
  head_remark         VARCHAR(500) NULL,
  -- Saved when published.
  student_name        VARCHAR(190) NULL,
  class_name          VARCHAR(60)  NULL,
  average             DECIMAL(5,2) NULL,
  position            SMALLINT UNSIGNED NULL,
  class_size          SMALLINT UNSIGNED NULL,
  class_share         TINYINT UNSIGNED NULL,
  check_code          VARCHAR(16) NULL UNIQUE,
  published_at        DATETIME NULL,
  published_by        BIGINT UNSIGNED NULL,
  created_at          DATETIME NULL,
  updated_at          DATETIME NULL,
  UNIQUE KEY report_cards_once (session_id, student_id),
  KEY report_cards_class_idx (class_id),
  KEY report_cards_school_idx (school_id),
  CONSTRAINT report_cards_school    FOREIGN KEY (school_id)    REFERENCES schools (id)           ON DELETE CASCADE,
  CONSTRAINT report_cards_session   FOREIGN KEY (session_id)   REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT report_cards_student   FOREIGN KEY (student_id)   REFERENCES students (id)          ON DELETE CASCADE,
  CONSTRAINT report_cards_class     FOREIGN KEY (class_id)     REFERENCES classes (id)           ON DELETE SET NULL,
  CONSTRAINT report_cards_publisher FOREIGN KEY (published_by) REFERENCES users (id)             ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One subject on a report card: the subject teacher's comment, and once the
-- card is published the scores, grade and names as printed.
CREATE TABLE report_card_subjects (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  report_card_id   BIGINT UNSIGNED NOT NULL,
  course_id        BIGINT UNSIGNED NULL,
  teacher_comment  VARCHAR(300) NULL,
  subject_name     VARCHAR(120) NULL,
  teacher_name     VARCHAR(190) NULL,
  class_score      DECIMAL(5,2) NULL,
  exam_score       DECIMAL(5,2) NULL,
  total            DECIMAL(5,2) NULL,
  grade            VARCHAR(20)  NULL,
  remark           VARCHAR(60)  NULL,
  position         SMALLINT UNSIGNED NULL,
  sort_order       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at       DATETIME NULL,
  updated_at       DATETIME NULL,
  UNIQUE KEY rcs_card_course (report_card_id, course_id),
  KEY rcs_course_idx (course_id),
  CONSTRAINT rcs_card   FOREIGN KEY (report_card_id) REFERENCES report_cards (id) ON DELETE CASCADE,
  CONSTRAINT rcs_course FOREIGN KEY (course_id)      REFERENCES courses (id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Withdrawn report cards keep their old check codes here, so the check page
-- can still say "Withdrawn" (section 38.5).
CREATE TABLE report_card_withdrawals (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  report_card_id  BIGINT UNSIGNED NOT NULL,
  check_code      VARCHAR(16) NOT NULL UNIQUE,
  reason          VARCHAR(255) NOT NULL,
  withdrawn_by    BIGINT UNSIGNED NULL,
  withdrawn_at    DATETIME NOT NULL,
  KEY rcw_card_idx (report_card_id),
  CONSTRAINT rcw_card FOREIGN KEY (report_card_id) REFERENCES report_cards (id) ON DELETE CASCADE,
  CONSTRAINT rcw_user FOREIGN KEY (withdrawn_by)   REFERENCES users (id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Certificates (section 38.4). Course and final-year certificates are given by
-- the platform (issued_by NULL); awards by staff. At most one course certificate
-- per course and one final-year certificate per student that isn't withdrawn
-- (checked when giving one). The names are saved as printed.
CREATE TABLE certificates (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id       BIGINT UNSIGNED NOT NULL,
  session_id      BIGINT UNSIGNED NULL,
  student_id      BIGINT UNSIGNED NOT NULL,
  kind            ENUM('course','final_year','award','vacation') NOT NULL,
  course_id       BIGINT UNSIGNED NULL,
  title           VARCHAR(120) NOT NULL,
  wording         VARCHAR(300) NOT NULL,
  student_name    VARCHAR(190) NOT NULL,
  awarded_on      DATE NOT NULL,
  check_code      VARCHAR(16) NOT NULL UNIQUE,
  issued_by       BIGINT UNSIGNED NULL,
  withdrawn_at    DATETIME NULL,
  withdrawn_by    BIGINT UNSIGNED NULL,
  withdraw_reason VARCHAR(255) NULL,
  created_at      DATETIME NULL,
  updated_at      DATETIME NULL,
  KEY certificates_student_idx (student_id, kind),
  KEY certificates_school_idx (school_id, awarded_on),
  KEY certificates_course_idx (course_id),
  CONSTRAINT certificates_school    FOREIGN KEY (school_id)    REFERENCES schools (id)           ON DELETE CASCADE,
  CONSTRAINT certificates_session   FOREIGN KEY (session_id)   REFERENCES academic_sessions (id) ON DELETE SET NULL,
  CONSTRAINT certificates_student   FOREIGN KEY (student_id)   REFERENCES students (id)          ON DELETE CASCADE,
  CONSTRAINT certificates_course    FOREIGN KEY (course_id)    REFERENCES courses (id)           ON DELETE SET NULL,
  CONSTRAINT certificates_issuer    FOREIGN KEY (issued_by)    REFERENCES users (id)             ON DELETE SET NULL,
  CONSTRAINT certificates_withdrawn FOREIGN KEY (withdrawn_by) REFERENCES users (id)             ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Analytics rollups (BACKEND_PLAN.md section 14; spec sections 43–49)
-- -----------------------------------------------------------------------------

-- One school's figures for one day, written by RollupAnalytics. District,
-- region, country and global analytics are sums of these rows. Today's row is
-- rewritten through the day. students_week / teachers_week are people active
-- in the seven days ending that day, as known when the row was written.
CREATE TABLE analytics_daily_school (
  school_id            BIGINT UNSIGNED NOT NULL,
  day                  DATE NOT NULL,
  students             INT UNSIGNED NOT NULL DEFAULT 0,
  teachers             INT UNSIGNED NOT NULL DEFAULT 0,
  students_active      INT UNSIGNED NOT NULL DEFAULT 0, -- used the platform that day
  teachers_active      INT UNSIGNED NOT NULL DEFAULT 0,
  students_week        INT UNSIGNED NOT NULL DEFAULT 0,
  teachers_week        INT UNSIGNED NOT NULL DEFAULT 0,
  students_month       INT UNSIGNED NOT NULL DEFAULT 0, -- active in that calendar month so far
  teachers_month       INT UNSIGNED NOT NULL DEFAULT 0,
  students_highly      INT UNSIGNED NOT NULL DEFAULT 0, -- active in the last 7 days
  students_engaged     INT UNSIGNED NOT NULL DEFAULT 0, -- active in 8–30 days
  students_at_risk     INT UNSIGNED NOT NULL DEFAULT 0, -- active in 31–90 days
  students_inactive    INT UNSIGNED NOT NULL DEFAULT 0,
  lesson_completions   INT UNSIGNED NOT NULL DEFAULT 0,
  submissions          INT UNSIGNED NOT NULL DEFAULT 0,
  average_score        DECIMAL(5,2) NULL,               -- graded work that day, as a percentage
  live_held            INT UNSIGNED NOT NULL DEFAULT 0,
  live_scheduled       INT UNSIGNED NOT NULL DEFAULT 0,
  minutes_taught       INT UNSIGNED NOT NULL DEFAULT 0,
  attendance_present   INT UNSIGNED NOT NULL DEFAULT 0,
  attendance_total     INT UNSIGNED NOT NULL DEFAULT 0,
  assignments          INT UNSIGNED NOT NULL DEFAULT 0,
  quizzes              INT UNSIGNED NOT NULL DEFAULT 0,
  live_classes         INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (school_id, day),
  KEY analytics_daily_school_day_idx (day),
  CONSTRAINT analytics_daily_school_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One course's figures for one day, for school drill-down and teacher analytics.
CREATE TABLE analytics_daily_course (
  school_id            BIGINT UNSIGNED NOT NULL,
  session_id           BIGINT UNSIGNED NOT NULL,
  course_id            BIGINT UNSIGNED NOT NULL,
  day                  DATE NOT NULL,
  lesson_completions   INT UNSIGNED NOT NULL DEFAULT 0,
  submissions          INT UNSIGNED NOT NULL DEFAULT 0,
  average_score        DECIMAL(5,2) NULL,
  live_held            INT UNSIGNED NOT NULL DEFAULT 0,
  minutes_taught       INT UNSIGNED NOT NULL DEFAULT 0,
  attendance_present   INT UNSIGNED NOT NULL DEFAULT 0,
  attendance_total     INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (course_id, day),
  KEY analytics_daily_course_school_idx (school_id, day),
  KEY analytics_daily_course_session_idx (session_id, day),
  CONSTRAINT analytics_daily_course_school  FOREIGN KEY (school_id)  REFERENCES schools (id)           ON DELETE CASCADE,
  CONSTRAINT analytics_daily_course_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id) ON DELETE CASCADE,
  CONSTRAINT analytics_daily_course_course  FOREIGN KEY (course_id)  REFERENCES courses (id)           ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Incremental sync for the mobile app (BACKEND_PLAN.md section 16). Each
-- school has a counter. Every change a student can download writes one row:
-- an upsert of a record they may see, or a tombstone after a delete. The
-- records themselves stay in their own tables; a hard delete still leaves
-- the tombstone here so a phone can drop its copy.
CREATE TABLE sync_counters (
  school_id  BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  version    BIGINT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT sync_counters_school FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sync_changes (
  school_id   BIGINT UNSIGNED NOT NULL,
  version     BIGINT UNSIGNED NOT NULL,
  type        VARCHAR(40) NOT NULL,          -- course, section, item, progress, library_progress, assessment, submission, notification, live
  record_id   BIGINT UNSIGNED NOT NULL,      -- the record's key; for progress, the lesson or material
  student_id  BIGINT UNSIGNED NULL,          -- set when the change belongs to one student
  user_id     BIGINT UNSIGNED NULL,          -- set when the change belongs to one person (a notification)
  op          ENUM('upsert','delete') NOT NULL,
  changed_at  DATETIME NOT NULL,
  PRIMARY KEY (school_id, version),
  KEY sync_changes_type_idx (school_id, type, version),
  CONSTRAINT sync_changes_school  FOREIGN KEY (school_id)  REFERENCES schools (id)  ON DELETE CASCADE,
  CONSTRAINT sync_changes_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT sync_changes_user    FOREIGN KEY (user_id)    REFERENCES users (id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Flashcards (spec section 30.4)
-- -----------------------------------------------------------------------------

-- A set of cards for one course. A class deck (student_id NULL) is the
-- teacher's: students registered for the course see it once it's published. A
-- student's own deck (student_id set) is private to them, and always published.
CREATE TABLE flashcard_decks (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id   BIGINT UNSIGNED NOT NULL,
  session_id  BIGINT UNSIGNED NOT NULL,
  course_id   BIGINT UNSIGNED NOT NULL,
  module_id   BIGINT UNSIGNED NULL,       -- the course section it belongs to, if any
  student_id  BIGINT UNSIGNED NULL,
  title       VARCHAR(190) NOT NULL,
  description VARCHAR(500) NULL,
  status      ENUM('draft','published') NOT NULL DEFAULT 'draft',
  new_per_day      SMALLINT UNSIGNED NOT NULL DEFAULT 20,   -- new cards a day from this deck
  longest_gap_days SMALLINT UNSIGNED NOT NULL DEFAULT 365,  -- the longest a card stays away
  forgotten_after  SMALLINT UNSIGNED NOT NULL DEFAULT 8,    -- times forgotten before a card is marked
  created_by  BIGINT UNSIGNED NULL,
  created_at  DATETIME NULL,
  updated_at  DATETIME NULL,
  KEY flashcard_decks_course_idx (course_id, student_id, status),
  KEY flashcard_decks_school_idx (school_id, session_id),
  CONSTRAINT flashcard_decks_school  FOREIGN KEY (school_id)  REFERENCES schools (id),
  CONSTRAINT flashcard_decks_session FOREIGN KEY (session_id) REFERENCES academic_sessions (id),
  CONSTRAINT flashcard_decks_course  FOREIGN KEY (course_id)  REFERENCES courses (id)        ON DELETE CASCADE,
  CONSTRAINT flashcard_decks_module  FOREIGN KEY (module_id)  REFERENCES course_modules (id) ON DELETE SET NULL,
  CONSTRAINT flashcard_decks_student FOREIGN KEY (student_id) REFERENCES students (id)       ON DELETE CASCADE,
  CONSTRAINT flashcard_decks_creator FOREIGN KEY (created_by) REFERENCES users (id)          ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE flashcards (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  deck_id    BIGINT UNSIGNED NOT NULL,
  position   INT UNSIGNED NOT NULL DEFAULT 0,
  front      TEXT NOT NULL,               -- the question; may hold LaTeX between $ signs
  back       TEXT NOT NULL,               -- the answer
  hint       VARCHAR(300) NULL,
  front_file_id BIGINT UNSIGNED NULL,     -- a picture on either side; a side with one may have no text
  back_file_id  BIGINT UNSIGNED NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  KEY flashcards_deck_idx (deck_id, position),
  CONSTRAINT flashcards_deck FOREIGN KEY (deck_id) REFERENCES flashcard_decks (id) ON DELETE CASCADE,
  CONSTRAINT flashcards_front_file FOREIGN KEY (front_file_id) REFERENCES files (id) ON DELETE SET NULL,
  CONSTRAINT flashcards_back_file  FOREIGN KEY (back_file_id)  REFERENCES files (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Where one student stands with one card: when it comes back, and how often
-- they forgot it. No row means they haven't seen it yet.
CREATE TABLE flashcard_progress (
  student_id       BIGINT UNSIGNED NOT NULL,
  card_id          BIGINT UNSIGNED NOT NULL,
  state            ENUM('learning','review') NOT NULL,
  ease             DECIMAL(4,2) NOT NULL DEFAULT 2.50,   -- how fast the gap between reviews grows
  interval_days    INT UNSIGNED NOT NULL DEFAULT 0,      -- 21 days or more counts as known well
  reviews          INT UNSIGNED NOT NULL DEFAULT 0,
  lapses           INT UNSIGNED NOT NULL DEFAULT 0,      -- times forgotten after it had been learned
  first_day        DATE NULL,                            -- the day it was first studied, for the deck's new cards a day
  due_at           DATETIME NOT NULL,
  last_reviewed_at DATETIME NOT NULL,
  PRIMARY KEY (student_id, card_id),
  KEY flashcard_progress_due_idx (student_id, due_at),
  KEY flashcard_progress_card_idx (card_id),
  CONSTRAINT flashcard_progress_student FOREIGN KEY (student_id) REFERENCES students (id)   ON DELETE CASCADE,
  CONSTRAINT flashcard_progress_card    FOREIGN KEY (card_id)    REFERENCES flashcards (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cards a student left out of their own study, until a time or (until NULL)
-- until they bring them back. Their progress stays in flashcard_progress.
CREATE TABLE flashcard_set_aside (
  student_id BIGINT UNSIGNED NOT NULL,
  card_id    BIGINT UNSIGNED NOT NULL,
  until      DATETIME NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (student_id, card_id),
  KEY flashcard_set_aside_card_idx (card_id),
  CONSTRAINT flashcard_set_aside_student FOREIGN KEY (student_id) REFERENCES students (id)   ON DELETE CASCADE,
  CONSTRAINT flashcard_set_aside_card    FOREIGN KEY (card_id)    REFERENCES flashcards (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One student's card study in one course on one day (in the school's time
-- zone): the daily limit on new cards, what they did today, and the days they
-- studied in a row.
CREATE TABLE flashcard_study_days (
  student_id BIGINT UNSIGNED NOT NULL,
  course_id  BIGINT UNSIGNED NOT NULL,
  day        DATE NOT NULL,
  reviews    INT UNSIGNED NOT NULL DEFAULT 0,
  new_cards  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, course_id, day),
  KEY flashcard_study_days_course_idx (course_id, day),
  CONSTRAINT flashcard_study_days_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE,
  CONSTRAINT flashcard_study_days_course  FOREIGN KEY (course_id)  REFERENCES courses (id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
