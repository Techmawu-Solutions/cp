"use client";

import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { SchoolClassMaterials } from "@/components/class-materials/class-materials";

/** Class materials (spec section 25.4): the school's own, and its country office's, for chosen classes. */
export default function SchoolClassMaterialsPage() {
  return (
    <RequirePermission perm={["class_materials.manage", "classes.view"]}>
      <PageHeader title="Class Materials" description="Videos, documents and links for the classes you choose. Materials from your country office appear here too." />
      <SessionBanner />
      <SchoolClassMaterials />
    </RequirePermission>
  );
}
