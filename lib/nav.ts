import { requiredPermissions } from "@/lib/route-permissions";
import { outsideCountry } from "@/lib/country-scope";
import { API_MODE } from "@/lib/api/mode";
import {
  BarChart3,
  Sparkles,
  Bell,
  BookOpen,
  CalendarDays,
  Megaphone,
  Send,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Library,
  ListChecks,
  type LucideIcon,
  PlayCircle,
  School,
  ScrollText,
  Award,
  Medal,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Video,
  Layers,
  BookMarked,
  Presentation,
  Rocket,
  MessagesSquare,
  Sun,
  Target,
  Compass,
  FolderOpen,
  Globe,
  Receipt,
  Wallet,
  WalletCards,
} from "lucide-react";
import type { Portal } from "@/lib/session";

export interface NavItem {
  label: string;
  href: string;
  icon?: LucideIcon;
  /** Any one of these grants access. Omit for always-visible items. */
  perm?: string[];
  /** Shows a pulsing "live" count while one of the user's live classes is in progress. */
  live?: boolean;
  /** Shown only inside the Vacation Classes workspace (spec section 49.1.6). */
  vacationOnly?: boolean;
  /** Shown only where the Super Administrator turned parent access on for the school (spec section 22.3). */
  parentAccessOnly?: boolean;
  /** Shown only where the Super Administrator turned Katon AI Tutor on for the school (spec section 30.3). */
  aiTutorOnly?: boolean;
  /** Shown only to country administrators (spec section 9.2). `:country` in the link becomes their country. */
  countryOnly?: boolean;
  /** Hidden in the Vacation Classes workspace, which has batches instead of school years. */
  schoolOnly?: boolean;
  /** Active on its own page only, not on the pages below it (a dashboard whose address starts the others'). */
  exact?: boolean;
  children?: NavItem[];
}

export const NAV: Record<Portal, NavItem[]> = {
  // The order the product owner chose (FIXED_ORDER below); the pages inside each section still read A–Z.
  "super-admin": [
    { label: "Dashboard", href: "/super-admin/dashboard", icon: LayoutDashboard },
    {
      label: "Schools",
      href: "/super-admin/schools",
      icon: School,
      perm: ["schools.view"],
      children: [
        { label: "All Schools", href: "/super-admin/schools" },
        { label: "Add School", href: "/super-admin/schools/new", perm: ["schools.create"] },
        { label: "Import Schools", href: "/super-admin/schools/import", perm: ["schools.create"] },
        { label: "School Administrators", href: "/super-admin/administrators", perm: ["users.view"] },
      ],
    },
    {
      label: "Academic",
      href: "/super-admin/academic",
      icon: GraduationCap,
      // Country administrators see only Grading Schemes here: the rest is platform-wide (lib/country-scope).
      perm: ["programmes.view", "classes.view", "subjects.view", "grading.manage"],
      children: [
        { label: "Academic Sessions", href: "/super-admin/academic?tab=sessions" },
        { label: "Programmes", href: "/super-admin/academic?tab=programmes" },
        { label: "Classes", href: "/super-admin/academic?tab=classes" },
        { label: "Subjects", href: "/super-admin/academic?tab=subjects" },
        { label: "Programme & Subject Catalogue", href: "/super-admin/catalogue?tab=programmes" },
        { label: "Catalogue Requests", href: "/super-admin/catalogue?tab=requests" },
        // Each country's grade bands or mark scale (spec section 38.2).
        { label: "Grading Schemes", href: "/super-admin/grading", perm: ["grading.manage"] },
      ],
    },
    {
      label: "Import Data",
      href: "/super-admin/import",
      icon: FileUp,
      perm: ["students.import", "teachers.create", "classes.create", "subjects.create", "programmes.create"],
      children: [
        { label: "Students", href: "/super-admin/import?tab=students", perm: ["students.import"] },
        { label: "Teachers", href: "/super-admin/import?tab=teachers", perm: ["teachers.create"] },
        { label: "Classes", href: "/super-admin/import?tab=classes", perm: ["classes.create"] },
        { label: "Subjects", href: "/super-admin/import?tab=subjects", perm: ["subjects.create"] },
        { label: "Programmes", href: "/super-admin/import?tab=programmes", perm: ["programmes.create"] },
      ],
    },
    {
      label: "Content",
      href: "/super-admin/content",
      icon: Library,
      // Country administrators see only Class Materials here: the rest is platform-wide (lib/country-scope).
      perm: ["courses.view", "class_materials.manage"],
      children: [
        { label: "Courses", href: "/super-admin/content?tab=courses", perm: ["courses.view"] },
        { label: "Resources", href: "/super-admin/content?tab=resources", perm: ["courses.view"] },
        { label: "Content Library", href: "/super-admin/content?tab=library", perm: ["courses.view"] },
        { label: "Learning Materials", href: "/super-admin/materials", perm: ["library.manage"] },
        // A country's videos, documents and links for chosen classes in many schools (spec section 25.4).
        { label: "Class Materials", href: "/super-admin/class-materials", perm: ["class_materials.manage"] },
        { label: "Learning Outcomes", href: "/super-admin/learning-outcomes", perm: ["courses.view"] },
      ],
    },
    {
      label: "Analytics",
      href: "/super-admin/analytics",
      icon: BarChart3,
      perm: ["analytics.global", "analytics.national", "analytics.region", "analytics.district"],
      children: [
        { label: "Global", href: "/super-admin/analytics", perm: ["analytics.global"] },
        { label: "National", href: "/super-admin/analytics/countries/:country", perm: ["analytics.national"], countryOnly: true },
        { label: "Countries", href: "/super-admin/analytics/countries", perm: ["analytics.global"] },
        { label: "Regions", href: "/super-admin/analytics/regions", perm: ["analytics.region", "analytics.national", "analytics.global"] },
        { label: "Districts", href: "/super-admin/analytics/districts", perm: ["analytics.district", "analytics.region", "analytics.national", "analytics.global"] },
        { label: "Schools", href: "/super-admin/analytics/schools", perm: ["analytics.school", "analytics.national", "analytics.global"] },
      ],
    },
    {
      label: "Assessments",
      href: "/super-admin/assessments",
      icon: ClipboardCheck,
      perm: ["assessments.view"],
      children: [
        { label: "Assessments", href: "/super-admin/assessments" },
        { label: "Results", href: "/super-admin/assessments?tab=results" },
        { label: "Reports", href: "/super-admin/assessments?tab=reports" },
      ],
    },
    {
      label: "Live Classroom",
      href: "/super-admin/live",
      icon: Video,
      live: true,
      perm: ["live_classes.view"],
      children: [
        { label: "Live Sessions", href: "/super-admin/live", live: true },
        { label: "Recordings", href: "/super-admin/live?tab=recordings" },
        { label: "Attendance", href: "/super-admin/live?tab=attendance" },
        { label: "Reports", href: "/super-admin/live?tab=reports" },
      ],
    },
    // To many schools at once (spec section 41.4.1); on the server only, like every school's.
    ...(API_MODE ? [{ label: "Announcements", href: "/super-admin/announcements", icon: Megaphone, perm: ["announcements.broadcast"] }] : []),
    {
      label: "Access Control",
      href: "/super-admin/roles",
      icon: ShieldCheck,
      perm: ["users.update"],
      children: [
        { label: "Roles", href: "/super-admin/roles" },
        { label: "Permissions", href: "/super-admin/permissions" },
        { label: "Role Assignments", href: "/super-admin/role-assignments" },
      ],
    },
    {
      label: "System",
      href: "/super-admin/settings",
      icon: Settings,
      children: [
        { label: "Notifications", href: "/notifications" },
        { label: "Audit Logs", href: "/super-admin/audit-logs" },
        { label: "Email Outbox", href: "/super-admin/emails" },
        { label: "SMS Log", href: "/super-admin/sms" },
        // Push notifications are sent only on the server; the demo shows them from the page.
        ...(API_MODE ? [{ label: "Push Log", href: "/super-admin/push" }] : []),
        { label: "Settings", href: "/super-admin/settings" },
      ],
    },
    {
      label: "Users",
      href: "/super-admin/users",
      icon: Users,
      perm: ["users.view"],
      children: [
        { label: "Students", href: "/super-admin/users?role=student" },
        { label: "Teachers", href: "/super-admin/users?role=teacher" },
        { label: "Administrators", href: "/super-admin/users?role=school_admin" },
        { label: "Country Administrators", href: "/super-admin/country-administrators" },
        { label: "All Users", href: "/super-admin/users" },
      ],
    },
    API_MODE
      ? {
          label: "Vacation Classes",
          href: "/super-admin/vacation",
          icon: Sun,
          perm: ["schools.view"],
          children: [
            { label: "Countries", href: "/super-admin/vacation", exact: true },
            // The payments audit and the check against Paystack come from the live server (spec section 49.1.4.4).
            { label: "Payments", href: "/super-admin/vacation/payments" },
          ],
        }
      : { label: "Vacation Classes", href: "/super-admin/vacation", icon: Sun, perm: ["schools.view"] },
  ],
  // Vacation Classes are a module of their own, not a school (spec section 49.1.6): the coordinator's
  // menu is about batches, registrations and teaching, and has no school-year or school-profile pages.
  vacation: [
    { label: "Dashboard", href: "/school/vacation", icon: LayoutDashboard, perm: ["vacation.view"], exact: true },
    { label: "Registrations & Payments", href: "/school/vacation/registrations", icon: Receipt, perm: ["vacation.view"] },
    // What the payment partner said about each attempt, and reminders to people who haven't paid (live server only).
    ...(API_MODE ? [{ label: "Payments & Reminders", href: "/school/vacation/payments", icon: Wallet, perm: ["vacation.view"] }] : []),
    {
      label: "Batches & Pricing",
      href: "/school/vacation/batches",
      icon: CalendarRange,
      perm: ["vacation.view"],
      children: [
        { label: "Batches", href: "/school/vacation/batches" },
        { label: "Bundles & Pricing", href: "/school/vacation/pricing" },
        { label: "Incentives", href: "/school/vacation/incentives" },
        { label: "Group Links", href: "/school/vacation/groups" },
        { label: "Registration Message", href: "/school/vacation/registration-message" },
        { label: "Referrals", href: "/school/vacation/referrals" },
      ],
    },
    {
      label: "Classes & Subjects",
      href: "/school/classes",
      icon: GraduationCap,
      perm: ["programmes.view", "classes.view", "subjects.view", "subjects.assign", "report_cards.manage", "certificates.issue"],
      children: [
        { label: "Year Groups", href: "/school/classes", perm: ["classes.view"] },
        { label: "Subjects", href: "/school/subjects", perm: ["subjects.view"] },
        { label: "Programmes", href: "/school/programmes", perm: ["programmes.view"] },
        { label: "Enrolments", href: "/school/enrolments", perm: ["subjects.assign"] },
        ...(API_MODE
          ? [
              { label: "Report Cards", href: "/school/report-cards", perm: ["report_cards.manage"] },
              { label: "Certificates", href: "/school/certificates", perm: ["certificates.issue"] },
            ]
          : []),
      ],
    },
    {
      label: "Students",
      href: "/school/students",
      icon: Users,
      perm: ["students.view"],
      children: [
        { label: "All Students", href: "/school/students" },
        { label: "Add Student", href: "/school/students?add=1", perm: ["students.create"] },
        { label: "Import Students", href: "/school/students/import", perm: ["students.import"] },
      ],
    },
    {
      label: "Teachers",
      href: "/school/teachers",
      icon: UserCog,
      perm: ["teachers.view", "vacation.teachers", "vacation.pay"],
      children: [
        { label: "All Teachers", href: "/school/teachers", perm: ["teachers.view"] },
        { label: "Teacher Matching", href: "/school/vacation/matching", perm: ["vacation.teachers"] },
        { label: "Teacher Pay", href: "/school/vacation/teacher-pay", perm: ["vacation.pay"] },
        { label: "Import Teachers", href: "/school/teachers/import", perm: ["teachers.create"] },
      ],
    },
    { label: "Guardian Alerts", href: "/school/vacation/alerts", icon: Bell, perm: ["vacation.view"] },
    { label: "Public Page", href: "/vacation", icon: Globe },
    { label: "Courses", href: "/school/courses", icon: BookOpen, perm: ["courses.view"] },
    { label: "Class Materials", href: "/school/class-materials", icon: FolderOpen, perm: ["class_materials.manage", "classes.view"] },
    { label: "Learning Outcomes", href: "/school/learning-outcomes", icon: Target, perm: ["courses.view"] },
    { label: "Live Classes", href: "/school/live-classes", icon: Video, perm: ["live_classes.view"], live: true },
    { label: "Assessments", href: "/school/assessments", icon: ClipboardCheck, perm: ["assessments.view"] },
    { label: "Question Bank", href: "/school/question-bank", icon: Library, perm: ["assessments.view"] },
    { label: "Grades", href: "/school/grades", icon: FileSpreadsheet, perm: ["assessments.grade", "assessments.export"] },
    { label: "Attendance", href: "/school/attendance", icon: ListChecks, perm: ["students.view"] },
    { label: "Forums", href: "/forums", icon: MessagesSquare, perm: ["courses.view"] },
    ...(API_MODE ? [{ label: "Announcements", href: "/announcements", icon: Megaphone }] : []),
    { label: "Message Center", href: "/school/message-center", icon: Send, perm: ["messages.send"] },
    { label: "Analytics", href: "/school/analytics", icon: BarChart3, perm: ["analytics.school"] },
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Audit Logs", href: "/school/audit-logs", icon: ScrollText, perm: ["users.update"] },
    { label: "Settings", href: "/school/settings", icon: Settings, perm: ["academic_sessions.update"] },
  ],
  school: [
    { label: "Dashboard", href: "/school/dashboard", icon: LayoutDashboard },
    {
      label: "Vacation Classes",
      href: "/school/vacation",
      icon: Sun,
      vacationOnly: true,
      perm: ["students.view"],
      children: [
        { label: "Overview", href: "/school/vacation" },
        { label: "Batches", href: "/school/vacation/batches" },
        { label: "Bundles & Pricing", href: "/school/vacation/pricing" },
        { label: "Registrations & Payments", href: "/school/vacation/registrations" },
        ...(API_MODE ? [{ label: "Payments & Reminders", href: "/school/vacation/payments" }] : []),
        { label: "Incentives", href: "/school/vacation/incentives" },
        { label: "Group Links", href: "/school/vacation/groups" },
        { label: "Registration Message", href: "/school/vacation/registration-message" },
        { label: "Referrals", href: "/school/vacation/referrals" },
        { label: "Teacher Matching", href: "/school/vacation/matching" },
        { label: "Teacher Pay", href: "/school/vacation/teacher-pay", perm: ["vacation.pay"] },
        { label: "Guardian Alerts", href: "/school/vacation/alerts" },
        { label: "Landing Page", href: "/vacation" },
      ],
    },
    { label: "Setup Guide", href: "/school/setup", icon: Rocket, perm: ["academic_sessions.create"] },
    {
      label: "Academic",
      href: "/school/academic-sessions",
      icon: GraduationCap,
      perm: ["academic_sessions.view", "programmes.view", "classes.view", "subjects.view", "report_cards.manage", "certificates.issue"],
      children: [
        { label: "Academic Sessions", href: "/school/academic-sessions", perm: ["academic_sessions.view"] },
        { label: "Programmes", href: "/school/programmes", perm: ["programmes.view"] },
        { label: "Classes", href: "/school/classes", perm: ["classes.view"] },
        { label: "Promotion & Graduation", href: "/school/promotion", perm: ["students.promote"], schoolOnly: true },
        { label: "Subjects", href: "/school/subjects", perm: ["subjects.view"] },
        // Terminal reports and certificates (spec sections 38.3 and 38.4), worked out and signed on the server only.
        ...(API_MODE
          ? [
              { label: "Report Cards", href: "/school/report-cards", perm: ["report_cards.manage"] },
              { label: "Certificates", href: "/school/certificates", perm: ["certificates.issue"] },
            ]
          : []),
      ],
    },
    {
      label: "Students",
      href: "/school/students",
      icon: Users,
      perm: ["students.view"],
      children: [
        { label: "All Students", href: "/school/students" },
        { label: "Add Student", href: "/school/students?add=1", perm: ["students.create"] },
        { label: "Import Students", href: "/school/students/import", perm: ["students.import"] },
        { label: "Parents & Guardians", href: "/school/parents", perm: ["guardians.view"], parentAccessOnly: true },
        { label: "Enrolments", href: "/school/enrolments", perm: ["subjects.assign"] },
        ...(API_MODE ? [{ label: "Register students for Vacation Classes", href: "/school/vacation-register", perm: ["students.view"], schoolOnly: true }] : []),
      ],
    },
    {
      label: "Teachers",
      href: "/school/teachers",
      icon: UserCog,
      perm: ["teachers.view"],
      children: [
        { label: "All Teachers", href: "/school/teachers" },
        { label: "Import Teachers", href: "/school/teachers/import", perm: ["teachers.create"] },
      ],
    },
    { label: "Courses", href: "/school/courses", icon: BookOpen, perm: ["courses.view"] },
    { label: "Class Materials", href: "/school/class-materials", icon: FolderOpen, perm: ["class_materials.manage", "classes.view"] },
    { label: "Learning Outcomes", href: "/school/learning-outcomes", icon: Target, perm: ["courses.view"] },
    { label: "Live Classes", href: "/school/live-classes", icon: Video, perm: ["live_classes.view"], live: true },
    { label: "Assessments", href: "/school/assessments", icon: ClipboardCheck, perm: ["assessments.view"] },
    { label: "Question Bank", href: "/school/question-bank", icon: Library, perm: ["assessments.view"] },
    { label: "Grades", href: "/school/grades", icon: FileSpreadsheet, perm: ["assessments.grade", "assessments.export"] },
    { label: "Attendance", href: "/school/attendance", icon: ListChecks, perm: ["students.view"] },
    { label: "Forums", href: "/forums", icon: MessagesSquare, perm: ["courses.view"] },
    ...(API_MODE ? [{ label: "Announcements", href: "/announcements", icon: Megaphone }] : []),
    { label: "Message Center", href: "/school/message-center", icon: Send, perm: ["messages.send"] },
    { label: "Analytics", href: "/school/analytics", icon: BarChart3, perm: ["analytics.school"] },
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Audit Logs", href: "/school/audit-logs", icon: ScrollText, perm: ["users.update"] },
    { label: "School Settings", href: "/school/settings", icon: Settings, perm: ["academic_sessions.update"] },
  ],
  teacher: [
    { label: "Dashboard", href: "/teacher/dashboard", icon: LayoutDashboard },
    { label: "My Classes", href: "/teacher/classes", icon: Presentation },
    { label: "My Subjects", href: "/teacher/subjects", icon: BookMarked },
    { label: "Class Materials", href: "/teacher/class-materials", icon: FolderOpen },
    ...(API_MODE ? [{ label: "Flashcards", href: "/teacher/flashcards", icon: WalletCards }] : []),
    { label: "Live Classes", href: "/teacher/live", icon: Video, live: true },
    {
      label: "Assessments",
      href: "/teacher/assessments",
      icon: ClipboardList,
      children: [
        { label: "All Assessments", href: "/teacher/assessments" },
        { label: "Assignments", href: "/teacher/assessments?type=assignment" },
        { label: "Quizzes", href: "/teacher/assessments?type=quiz" },
        { label: "Question Bank", href: "/teacher/question-bank" },
      ],
    },
    { label: "Grades", href: "/teacher/grades", icon: FileSpreadsheet },
    ...(API_MODE
      ? [
          { label: "Report Cards", href: "/teacher/report-cards", icon: ScrollText },
          { label: "Certificates", href: "/teacher/certificates", icon: Award, perm: ["certificates.issue"] },
        ]
      : []),
    { label: "Students", href: "/teacher/students", icon: Users },
    { label: "Forums", href: "/forums", icon: MessagesSquare },
    ...(API_MODE ? [{ label: "Announcements", href: "/announcements", icon: Megaphone }] : []),
    { label: "Analytics", href: "/teacher/analytics", icon: BarChart3 },
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Academic Sessions", href: "/teacher/academic-sessions", icon: CalendarRange, perm: ["academic_sessions.view"] },
  ],
  student: [
    { label: "Dashboard", href: "/student/dashboard", icon: LayoutDashboard },
    { label: "My Classes", href: "/student/classes", icon: Presentation },
    { label: "My Subjects", href: "/student/subjects", icon: BookMarked },
    { label: "Learning", href: "/student/learning", icon: Layers },
    { label: "Class Materials", href: "/student/class-materials", icon: FolderOpen },
    ...(API_MODE ? [{ label: "Flashcards", href: "/student/flashcards", icon: WalletCards }] : []),
    { label: "Live Classes", href: "/student/live", icon: PlayCircle, live: true },
    {
      label: "Assessments",
      href: "/student/assignments",
      icon: ClipboardList,
      children: [
        { label: "Assignments & Tests", href: "/student/assignments" },
        { label: "Quizzes", href: "/student/quizzes" },
      ],
    },
    { label: "Grades", href: "/student/grades", icon: FileSpreadsheet },
    { label: "Badges", href: "/student/badges", icon: Medal },
    ...(API_MODE ? [{ label: "Certificates", href: "/student/certificates", icon: Award }] : []),
    { label: "Katon AI Tutor", href: "/student/tutor", icon: Sparkles, aiTutorOnly: true },
    { label: "Explore Beyond Class", href: "/student/explore", icon: Compass },
    { label: "Forums", href: "/forums", icon: MessagesSquare },
    ...(API_MODE ? [{ label: "Announcements", href: "/announcements", icon: Megaphone }] : []),
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Academic Sessions", href: "/student/academic-sessions", icon: CalendarRange, perm: ["academic_sessions.view"] },
    { label: "Notifications", href: "/notifications", icon: Bell },
  ],
  parent: [
    { label: "Dashboard", href: "/parent/dashboard", icon: LayoutDashboard },
    { label: "My Children", href: "/parent/children", icon: Users },
    ...(API_MODE ? [{ label: "Announcements", href: "/announcements", icon: Megaphone }] : []),
    { label: "Notifications", href: "/notifications", icon: Bell },
  ],
};

export const PORTAL_LABEL: Record<Portal, string> = {
  "super-admin": "Platform Administration",
  school: "School Administration",
  vacation: "Vacation Classes",
  teacher: "Teacher",
  student: "Student",
  parent: "Parent",
};

export const ROLE_ICON = { KeyRound };

export function filterNav(items: NavItem[], can: (p: string[]) => boolean, ctx: { isVacation?: boolean; parentAccess?: boolean; aiTutor?: boolean; countryId?: string | null; labelOf?: (label: string) => string; fixedOrder?: boolean } = {}): NavItem[] {
  const { fixedOrder, ...inner } = ctx;
  const country = ctx.countryId ?? null;
  const shown = items
    .map((i) => (country && i.href.includes(":country") ? { ...i, href: i.href.replace(":country", country) } : i))
    // An item without its own permission uses its page's (lib/route-permissions), so menus match page access.
    .filter((i) => {
      const need = i.perm ?? requiredPermissions(i.href);
      return (!need || can(need)) && (!i.vacationOnly || !!ctx.isVacation) && (!i.schoolOnly || !ctx.isVacation) && (!i.parentAccessOnly || !!ctx.parentAccess) && (!i.aiTutorOnly || !!ctx.aiTutor) && (!i.countryOnly || !!country);
    })
    .map((i) => (i.children ? { ...i, children: filterNav(i.children, can, inner) } : i))
    // A country administrator's menu leaves out platform-wide pages, the same ones the app shell refuses (lib/country-scope).
    .filter((i) => !country || (i.children ? i.children.length > 0 : !outsideCountry(i.href, country, [])));
  return fixedOrder ? shown : shown.sort((a, b) => byLabel(a, b, ctx.labelOf ?? ((l) => l)));
}

/**
 * Each portal's menu in sections (spec section 50.1): a heading per section, in this order,
 * listing the top-level items named here. Items not named (Dashboard, a child's page) sit
 * above the first heading. Messages aren't in any menu: the message button in the top bar
 * opens them from every page.
 */
export const SECTIONS: Record<Portal, [title: string, labels: string[]][]> = {
  "super-admin": [
    ["Schools", ["Schools", "Vacation Classes"]],
    ["Learning", ["Academic", "Import Data", "Content", "Assessments", "Live Classroom"]],
    ["Communication", ["Announcements"]],
    ["Reports", ["Analytics"]],
    ["Settings", ["Access Control", "System", "Users"]],
  ],
  school: [
    ["Classes & Content", ["Academic", "Courses", "Class Materials", "Learning Outcomes"]],
    ["People", ["Students", "Teachers"]],
    ["Teaching & Assessment", ["Live Classes", "Assessments", "Question Bank", "Grades", "Attendance"]],
    ["Communication", ["Message Center", "Forums", "Announcements", "Calendar"]],
    ["Reports & Records", ["Analytics", "Audit Logs"]],
    ["Settings", ["School Settings", "Setup Guide"]],
  ],
  vacation: [
    ["Vacation Classes", ["Registrations & Payments", "Payments & Reminders", "Batches & Pricing", "Guardian Alerts", "Public Page"]],
    ["Classes & Content", ["Classes & Subjects", "Courses", "Class Materials", "Learning Outcomes"]],
    ["People", ["Students", "Teachers"]],
    ["Teaching & Assessment", ["Live Classes", "Assessments", "Question Bank", "Grades", "Attendance"]],
    ["Communication", ["Message Center", "Forums", "Announcements", "Calendar"]],
    ["Reports & Records", ["Analytics", "Audit Logs"]],
    ["Settings", ["Settings"]],
  ],
  teacher: [
    ["My Teaching", ["My Classes", "My Subjects", "Students", "Class Materials", "Flashcards", "Live Classes", "Academic Sessions"]],
    ["Assessment & Reports", ["Assessments", "Grades", "Report Cards", "Certificates", "Analytics"]],
    ["Communication", ["Forums", "Announcements", "Calendar"]],
  ],
  student: [
    ["Learning", ["My Classes", "My Subjects", "Learning", "Class Materials", "Flashcards", "Live Classes", "Katon AI Tutor", "Explore Beyond Class", "Academic Sessions"]],
    ["Assessment", ["Assessments", "Grades", "Badges", "Certificates"]],
    ["Communication", ["Forums", "Announcements", "Calendar", "Notifications"]],
  ],
  parent: [["Communication", ["Announcements", "Notifications"]]],
};

/** The menu's items under their section headings, in SECTIONS order; empty sections are left out. Order inside a section is the menu's own. */
export function navSections(portal: Portal, items: NavItem[]): { title: string | null; items: NavItem[] }[] {
  const sections = SECTIONS[portal];
  const sectionOf = new Map(sections.flatMap(([title, labels]) => labels.map((l) => [l, title] as const)));
  return [{ title: null, items: items.filter((i) => !sectionOf.has(i.label)) }, ...sections.map(([title]) => ({ title, items: items.filter((i) => sectionOf.get(i.label) === title) }))].filter((g) => g.items.length > 0);
}

/** Portals whose top-level items keep the order written in NAV instead of A–Z. */
export const FIXED_ORDER: ReadonlySet<Portal> = new Set<Portal>(["super-admin"]);

/**
 * Other menus read A–Z at every level (inside each section, see SECTIONS), in the language on screen (`labelOf` gives the displayed label);
 * Dashboard stays first as each portal's home (spec section 50.1).
 */
const byLabel = (a: NavItem, b: NavItem, labelOf: (label: string) => string) =>
  a.label === "Dashboard" ? -1 : b.label === "Dashboard" ? 1 : labelOf(a.label).localeCompare(labelOf(b.label), undefined, { sensitivity: "base" });

/** Whether a menu item is the page being viewed (see `exact`). */
export function itemActive(item: NavItem, pathname: string, search: string) {
  return item.exact ? pathname === item.href : isActive(pathname, search, item.href);
}

/** Whether a link covers the page being viewed: the page itself, or one below it. */
export function isActive(pathname: string, search: string, href: string) {
  const [path, query] = href.split("?");
  if (query) return pathname === path && search.includes(query);
  return pathname === path || pathname.startsWith(path + "/");
}

/**
 * The one link to highlight in a section: the closest match to the page being viewed. "Add School"
 * sits below "All Schools", so both cover `/super-admin/schools/new` and only the first is the page.
 */
export function activeLink(items: NavItem[], pathname: string, search: string): NavItem | undefined {
  const closeness = (href: string) => (href.includes("?") ? 1000 : 0) + href.length;
  return items.filter((i) => isActive(pathname, search, i.href)).sort((a, b) => closeness(b.href) - closeness(a.href))[0];
}
