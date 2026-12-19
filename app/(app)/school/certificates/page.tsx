"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { CertificateList } from "@/components/certificates/certificate-list";

/** Academic → Certificates (spec section 38.4): every certificate the school has given. */
export default function SchoolCertificatesPage() {
  return (
    <RequirePermission perm="certificates.issue">
      <PageHeader title="Certificates" description="Course and final-year certificates the platform gave, and awards from staff. Open one to print or withdraw it." breadcrumbs={[{ label: "Academic" }, { label: "Certificates" }]} />
      <CertificateList schoolWide />
    </RequirePermission>
  );
}
