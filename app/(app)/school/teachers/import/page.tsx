"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { IMPORT_PHONE_HELP, TeacherImport, TemplateButton, teacherTemplate } from "@/components/admin/bulk-imports";
import { useScope } from "@/lib/session";

/** Bulk teacher import for a school (spec section 23.2). Each teacher is invited by email. */
export default function ImportTeachersPage() {
  return (
    <RequirePermission perm="teachers.create">
      <ImportTeachers />
    </RequirePermission>
  );
}

function ImportTeachers() {
  const { schoolId, school } = useScope();
  if (!school || !schoolId) return null;
  return (
    <>
      <PageHeader
        title="Import Teachers"
        description={
          <>
            <span>Upload an Excel file of teachers. Each is invited by email; blank staff IDs are generated. Assign subjects and classes afterwards.</span> <span>{IMPORT_PHONE_HELP}</span>
          </>
        }
        breadcrumbs={[{ label: "Teachers", href: "/school/teachers" }, { label: "Import" }]}
        actions={<TemplateButton onClick={() => teacherTemplate()} />}
      />
      <TeacherImport schoolId={schoolId} viewHref="/school/teachers" />
    </>
  );
}
