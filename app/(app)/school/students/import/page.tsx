"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { StudentImport, TemplateButton, studentImportHelp, studentTemplate } from "@/components/admin/bulk-imports";
import { useSchoolData } from "@/lib/queries";
import { studentRules } from "@/lib/students";

/** Bulk student import (spec section 23.2). What the file needs depends on the school's level. */
export default function ImportStudentsPage() {
  return (
    <RequirePermission perm="students.import">
      <ImportStudents />
    </RequirePermission>
  );
}

function ImportStudents() {
  const d = useSchoolData();
  if (!d.school) return null;
  const rules = studentRules(d.school);
  return (
    <>
      <PageHeader
        title="Import Students"
        description={
          <>
            <span>{`Upload a CSV or Excel file. Students are placed into ${d.session.label} classes by class name.`}</span> <span>{studentImportHelp(rules)}</span>
          </>
        }
        breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: "Import" }]}
        actions={<TemplateButton onClick={() => studentTemplate(rules, d.classes)} />}
      />
      <StudentImport schoolId={d.schoolId!} sessionId={d.sessionId} classes={d.classes} viewHref="/school/students" />
    </>
  );
}
