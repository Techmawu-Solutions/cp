"use client";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { ClassImport, TemplateButton, classTemplate } from "@/components/admin/bulk-imports";
import { useScope } from "@/lib/session";
import { useSessionSetup } from "@/lib/sources/class-import";

/** Bulk class import for the session being worked in (spec section 23.3). */
export default function ImportClassesPage() {
  return (
    <RequirePermission perm="classes.create">
      <ImportClasses />
    </RequirePermission>
  );
}

function ImportClasses() {
  const { schoolId, school, session, sessionId } = useScope();
  const editable = useSessionEditable();
  const setup = useSessionSetup(schoolId, sessionId);
  if (!school || !schoolId || !sessionId) return null;
  if (setup.state.pending || setup.state.error) return <PageLoading state={setup.state} />;
  // Vacation Classes have year groups for every programme, with a form of their own (spec section 49.1.4).
  const ready = editable && school.kind !== "vacation" && setup.programmes.length > 0;
  return (
    <>
      <PageHeader
        title="Import Classes"
        description={`Upload an Excel file of the classes for ${session.label}. The template has lists of your year groups, programmes and teachers to choose from.`}
        breadcrumbs={[{ label: "Classes", href: "/school/classes" }, { label: "Import" }]}
        actions={ready && <TemplateButton onClick={() => classTemplate(setup)} />}
      />
      <SessionBanner />
      {ready ? (
        <ClassImport schoolId={schoolId} sessionId={sessionId} viewHref="/school/classes" />
      ) : (
        editable &&
        school.kind !== "vacation" && (
          <EmptyState title="Add your programmes first" description="Each class belongs to a programme your school offers." action={<LinkButton href="/school/programmes">Go to Programmes</LinkButton>} />
        )
      )}
    </>
  );
}
