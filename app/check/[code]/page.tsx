"use client";

import { useParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { CheckForm, CheckResultCard } from "@/components/certificates/document-check";

/** What a scanned or typed check code stands for (spec section 38.5). */
export default function CheckCodePage() {
  const { code } = useParams<{ code: string }>();
  const typed = decodeURIComponent(code);
  return (
    <>
      <PageHeader title="Check a document" />
      <div className="space-y-6">
        <CheckResultCard code={typed} />
        <CheckForm />
      </div>
    </>
  );
}
