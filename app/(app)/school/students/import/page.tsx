"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { StudentImport, TemplateButton, studentImportHelp, studentTemplate } from "@/components/admin/bulk-imports";
import { PageLoading } from "@/components/api/load-state";
import { useScope } from "@/lib/session";
import { useClassesSource } from "@/lib/sources/classes";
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
  const { schoolId, school, session, sessionId } = useScope();
  const { state, rows: classes } = useClassesSource();
  if (!school || !schoolId) return null;
  if (state.pending || state.error) return <PageLoading state={state} />;
  const rules = studentRules(school);
  return (
    <>
      <PageHeader
        title="Import Students"
        description={
          <>
            <span>{`Upload a CSV or Excel file. Students are placed into ${session.label} classes by class name.`}</span> <span>{studentImportHelp(rules)}</span>
          </>
        }
        breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: "Import" }]}
        actions={<TemplateButton onClick={() => studentTemplate(rules, classes)} />}
      />
      <StudentImport schoolId={schoolId} sessionId={sessionId} classes={classes} viewHref="/school/students" />
    </>
  );
}
