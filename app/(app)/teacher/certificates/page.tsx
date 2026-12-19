"use client";

import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { CertificateList } from "@/components/certificates/certificate-list";

/** A teacher's certificates (spec section 38.4): their students' certificates, and awards they give. */
export default function TeacherCertificatesPage() {
  return (
    <RequirePermission perm="certificates.issue">
      <PageHeader title="Certificates" description="Certificates of the students in your courses. Give an award for something a student did well." />
      <CertificateList schoolWide={false} />
    </RequirePermission>
  );
}
