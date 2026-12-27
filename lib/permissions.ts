/**
 * Permission catalogue (spec section 10). Roles hold permission keys; the UI gates
 * navigation and actions on permissions, never on role names (spec section 9), so a
 * custom role such as "Academic Coordinator" works without code changes.
 */

export interface PermissionGroup {
  key: string;
  label: string;
  permissions: { key: string; label: string }[];
}

const group = (key: string, label: string, actions: [string, string][]): PermissionGroup => ({
  key,
  label,
  permissions: actions.map(([action, text]) => ({ key: `${key}.${action}`, label: text })),
});

export const PERMISSION_GROUPS: PermissionGroup[] = [
  group("schools", "Schools", [
    ["view", "View schools"],
    ["create", "Create schools"],
    ["update", "Edit schools"],
    ["delete", "Delete schools"],
    ["suspend", "Suspend schools"],
  ]),
  group("users", "Users", [
    ["view", "View users"],
    ["create", "Create users"],
    ["update", "Edit users"],
    ["delete", "Delete users"],
    ["import", "Import users"],
  ]),
  group("students", "Students", [
    ["view", "View students"],
    ["create", "Create students"],
    ["update", "Edit students"],
    ["delete", "Delete students"],
    ["import", "Import students"],
    ["export", "Export students"],
    ["promote", "Promote and graduate students"],
    ["transfer", "Transfer students to and from other schools"],
  ]),
  // Only has an effect where the Super Administrator turned parent access on for the school (spec section 22.3).
  group("guardians", "Parents & guardians", [
    ["view", "View parents and guardians"],
    ["manage", "Add and remove parent accounts"],
  ]),
  group("teachers", "Teachers", [
    ["view", "View teachers"],
    ["create", "Create teachers"],
    ["update", "Edit teachers"],
    ["delete", "Delete teachers"],
  ]),
  group("academic_sessions", "Academic sessions", [
    ["view", "View sessions"],
    ["create", "Create sessions"],
    ["update", "Edit sessions"],
    ["activate", "Activate sessions"],
  ]),
  group("programmes", "Programmes", [
    ["view", "View programmes"],
    ["create", "Create programmes"],
    ["update", "Edit programmes"],
    ["delete", "Delete programmes"],
  ]),
  group("classes", "Classes", [
    ["view", "View classes"],
    ["create", "Create classes"],
    ["update", "Edit classes"],
    ["delete", "Delete classes"],
  ]),
  group("subjects", "Subjects", [
    ["view", "View subjects"],
    ["create", "Create subjects"],
    ["update", "Edit subjects"],
    ["delete", "Delete subjects"],
    ["assign", "Assign teachers & students"],
  ]),
  group("courses", "Courses", [
    ["view", "View courses"],
    ["create", "Create courses"],
    ["update", "Edit courses"],
    ["delete", "Delete courses"],
  ]),
  group("modules", "Modules", [
    ["create", "Create modules"],
    ["update", "Edit modules"],
    ["delete", "Delete modules"],
  ]),
  group("content", "Content", [
    ["create", "Create content"],
    ["update", "Edit content"],
    ["delete", "Delete content"],
    ["publish", "Publish content"],
  ]),
  // The shared learning materials library (spec section 25.3) is managed by the platform, not schools.
  group("library", "Learning materials library", [["manage", "Manage the shared learning materials library"]]),
  // Videos, documents and links for chosen classes, from a school or a country (spec section 25.4).
  group("class_materials", "Class materials", [["manage", "Add and delete class materials"]]),
  // Kept out of the "content" group so school roles don't pick it up by default:
  // exporting takes a whole course (with quiz answer keys) off the platform.
  // Adding packages is also kept here: SCORM is managed by the Super Administrator, not teachers.
  group("scorm", "SCORM", [
    ["upload", "Add SCORM packages to courses"],
    ["export", "Export courses as SCORM packages"],
  ]),
  group("live_classes", "Live classroom", [
    ["view", "View live classes"],
    ["create", "Create live classes"],
    ["schedule", "Schedule live classes"],
    ["start", "Start live classes"],
    ["end", "End live classes"],
    ["recordings", "Access recordings"],
    ["download_recordings", "Download class recordings"],
  ]),
  group("assessments", "Assessments", [
    ["view", "View assessments"],
    ["create", "Create assessments"],
    ["update", "Edit assessments"],
    ["delete", "Delete assessments"],
    ["grade", "Grade students"],
    ["export", "Export grades"],
  ]),
  // Grade bands per country, or a school's own (spec section 38.2).
  group("grading", "Grading", [["manage", "Set grading bands"]]),
  // Report cards (spec section 38.3): class teachers and subject teachers fill in their parts without it.
  group("report_cards", "Report cards", [["manage", "Prepare and publish report cards"]]),
  // Awards (spec section 38.4): School Administrators to any student, teachers to their own courses' students.
  group("certificates", "Certificates", [["issue", "Give and withdraw certificates"]]),
  // Course teachers post to their own courses without it (spec section 41).
  group("announcements", "Announcements", [
    ["manage", "Post school-wide announcements"],
    ["broadcast", "Send announcements to many schools at once"],
  ]),
  // Texts are paid for by the platform, so a School Administrator gets it only when the Super Administrator adds it (spec section 41.5).
  group("messages", "Message Center", [["send", "Send SMS, WhatsApp and email messages"]]),
  group("calendar", "Calendar", [["manage", "Add and change school events"]]),
  // Only take effect inside a Vacation Classes workspace (spec section 49.1.6); money and refunds are separate from the rest.
  group("vacation", "Vacation Classes", [
    ["view", "View Vacation Classes"],
    ["batches", "Set up and close batches"],
    ["pricing", "Set prices and bundles"],
    ["registrations", "Manage registrations, cash payments and join codes"],
    ["refunds", "Grant and refuse refunds"],
    ["teachers", "Link and match teachers"],
    ["incentives", "Manage incentives"],
    ["alerts", "Set guardian alerts"],
    ["pay", "Set teacher pay and record payments"],
  ]),
  group("analytics", "Analytics", [
    ["school", "School analytics"],
    ["district", "District analytics"],
    ["region", "Regional analytics"],
    ["national", "National analytics"],
    // Every country the platform serves, side by side (spec section 43.1).
    ["global", "Global analytics (all countries)"],
  ]),
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));

const pick = (...prefixes: string[]) =>
  ALL_PERMISSIONS.filter((p) => prefixes.some((prefix) => p === prefix || p.startsWith(prefix + ".")));

/** A School Administrator's defaults. */
const SCHOOL_ADMIN_DEFAULTS = [
    ...pick(
      "students",
      "guardians",
      "teachers",
      "academic_sessions",
      "programmes",
      "classes",
      "subjects",
      "courses",
      "modules",
      "content",
      "live_classes",
      "assessments",
    ),
    "users.view",
    "users.create",
    "users.update",
    "users.import",
    "analytics.school",
    "class_materials.manage",
    "grading.manage",
    "report_cards.manage",
    "certificates.issue",
    "announcements.manage",
    "calendar.manage",
];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: [...ALL_PERMISSIONS],
  // Limited to one country by User.countryId (spec section 9.2): its schools, their
  // administrators and its analytics. No deleting schools, no other countries.
  country_admin: [
    "schools.view",
    "schools.create",
    "schools.update",
    "schools.suspend",
    "users.view",
    "users.create",
    "users.update",
    "analytics.national",
    "analytics.region",
    "analytics.district",
    "analytics.school",
    "class_materials.manage",
    "grading.manage",
    "announcements.broadcast",
  ],
  school_admin: SCHOOL_ADMIN_DEFAULTS,
  // A Vacation Classes workspace is run by its coordinators: a School Administrator's defaults there, with the vacation tools (spec section 49.1.6).
  vacation_coordinator: [...SCHOOL_ADMIN_DEFAULTS, ...pick("messages", "vacation")],
  teacher: [
    "students.view",
    "classes.view",
    "subjects.view",
    "courses.view",
    "courses.update",
    ...pick("modules", "content"),
    // Teachers watch recordings on the platform; downloading needs an administrator's permission (spec section 34.2).
    ...pick("live_classes").filter((p) => p !== "live_classes.download_recordings"),
    ...pick("assessments"),
    "certificates.issue",
  ],
  student: [
    "courses.view",
    "subjects.view",
    "classes.view",
    "live_classes.view",
    "live_classes.recordings",
    "assessments.view",
  ],
  // Parents see only their own wards; the parent portal is scoped by guardian links, not permissions.
  guardian: [],
};

export function permissionLabel(key: string): string {
  for (const g of PERMISSION_GROUPS) {
    const hit = g.permissions.find((p) => p.key === key);
    if (hit) return hit.label;
  }
  return key;
}

/**
 * Whether a role may be given in a workspace of this kind: a Vacation Classes
 * workspace is run by Vacation Classes Coordinators, never a School
 * Administrator, and coordinators work nowhere else (spec section 49.1.6).
 * Null when it fits, else why not.
 */
export function roleWorkspaceProblem(roleKey: string | undefined, kind: "school" | "vacation" | undefined): string | null {
  if (roleKey === "vacation_coordinator" && kind !== undefined && kind !== "vacation") return "Vacation Classes Coordinators work only in a Vacation Classes workspace.";
  if (roleKey === "school_admin" && kind === "vacation") return "Vacation Classes are run by a Vacation Classes Coordinator. Choose that role.";
  return null;
}
