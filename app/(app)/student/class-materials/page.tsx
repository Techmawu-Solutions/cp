"use client";

import { Suspense } from "react";
import { PageSkeleton } from "@/components/common/loading";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { StudentClassMaterials } from "@/components/class-materials/class-materials";

/** Class materials for the student's class, by subject (spec section 25.4). */
export default function StudentClassMaterialsPage() {
  return (
    <>
      <PageHeader title="Class Materials" description="Videos, documents and links for your class from your school and the country office." />
      <SessionBanner />
      <Suspense fallback={<PageSkeleton figures={false} />}>
        <StudentClassMaterials />
      </Suspense>
    </>
  );
}
