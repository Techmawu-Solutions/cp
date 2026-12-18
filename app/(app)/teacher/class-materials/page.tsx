"use client";

import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { SchoolClassMaterials } from "@/components/class-materials/class-materials";

/** Class materials for the classes the teacher teaches (spec section 25.4). */
export default function TeacherClassMaterialsPage() {
  return (
    <>
      <PageHeader title="Class Materials" description="Videos, documents and links your school and country office gave the classes you teach." />
      <SessionBanner />
      <SchoolClassMaterials />
    </>
  );
}
