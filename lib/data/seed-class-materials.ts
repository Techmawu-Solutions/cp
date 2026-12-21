import type { DB } from "@/lib/data/seed";
import type { ClassMaterial } from "@/lib/types";

/**
 * Demo class materials (spec section 25.4): one from KATON School's administrator
 * for two of its classes, and two from the Ghana country office reaching
 * classes in KATON School and Lakeside, one of them tagged Core Mathematics.
 */
export function seedClassMaterials(db: DB, at: (days: number, hour?: number) => string): ClassMaterial[] {
  const active = new Set(db.academicSessions.filter((s) => s.status === "active").map((s) => s.id));
  const classesOf = (schoolId: string) => db.classes.filter((c) => c.schoolId === schoolId && active.has(c.sessionId) && c.status === "active").sort((a, b) => a.name.localeCompare(b.name));
  const rv = classesOf("sch_ridgeview");
  const ls = classesOf("sch_lakeside");
  if (!rv.length || !ls.length) return [];
  const rvAdmin = db.users.find((u) => u.schoolId === "sch_ridgeview" && u.roleId === "role_school_admin")?.id;
  const ids = (list: { id: string }[], n: number) => list.slice(0, n).map((c) => c.id);
  return [
    {
      id: "cmat_rv_exam_timetable",
      countryId: "gh",
      ownerSchoolId: "sch_ridgeview",
      type: "link",
      title: "Mock examination timetable",
      description: "Dates and rooms for this term's mock examinations.",
      url: "https://en.wikipedia.org/wiki/Examination_timetable",
      classIds: ids(rv, 2),
      createdAt: at(-3, 10),
      createdBy: rvAdmin,
    },
    {
      id: "cmat_gh_study_skills",
      countryId: "gh",
      ownerSchoolId: null,
      type: "video",
      title: "Study skills for the new term",
      description: "A short video from the country office on planning revision.",
      url: "https://www.youtube.com/watch?v=IlU-zDU6aQ0",
      classIds: [...ids(rv, 3), ...ids(ls, 2)],
      createdAt: at(-6, 9),
      createdBy: "usr_country_gh",
    },
    {
      id: "cmat_gh_math_formulae",
      countryId: "gh",
      ownerSchoolId: null,
      subjectCode: "MATH",
      type: "link",
      title: "Core Mathematics formula sheet",
      description: "The formulae students are expected to know, with worked examples.",
      url: "https://en.wikipedia.org/wiki/List_of_mathematical_formulae",
      classIds: [...rv.map((c) => c.id), ...ls.map((c) => c.id)],
      createdAt: at(-9, 11),
      createdBy: "usr_country_gh",
    },
  ];
}
