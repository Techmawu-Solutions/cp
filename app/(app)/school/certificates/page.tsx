"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { useTenant } from "@/lib/session";
import { CertificateList } from "@/components/certificates/certificate-list";

/** Academic → Certificates (spec section 38.4): every certificate the school has given. */
export default function SchoolCertificatesPage() {
  const vacation = useTenant().school?.kind === "vacation";
  return (
    <RequirePermission perm="certificates.issue">
      <PageHeader title="Certificates" description={vacation ? "Certificates given when a batch closes, course certificates, and awards from staff. Open one to print or withdraw it." : "Course and final-year certificates the platform gave, and awards from staff. Open one to print or withdraw it."} breadcrumbs={[{ label: "Academic" }, { label: "Certificates" }]} />
      <CertificateList schoolWide />
    </RequirePermission>
  );
}
