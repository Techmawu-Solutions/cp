"use client";

import { Award } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { PageHeader } from "@/components/common/page-header";
import { CertificatesOffline } from "@/components/certificates/certificate-list";
import { CERTIFICATE_KINDS, useMyCertificates } from "@/lib/api/certificates";
import { usesApi } from "@/lib/api/mode";
import { fmtDate } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { useTenant } from "@/lib/session";

/** A student's certificates (spec section 38.4), newest first. */
export default function StudentCertificatesPage() {
  const { schoolId } = useTenant();
  const q = useMyCertificates(schoolId);
  const state = loadState(true, q);
  if (!usesApi("school")) return <CertificatesOffline />;
  return (
    <>
      <PageHeader title="Certificates" description="Certificates your school has given you. Open one to print it or save it as a PDF." />
      {state.pending || state.error || !q.data ? (
        <PageLoading state={state} />
      ) : q.data.length === 0 ? (
        <EmptyState title="No certificates yet" description="You get a certificate when you finish a course, when you graduate, and when your school gives you an award." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((c) => (
            <Card key={c.id}>
              <CardContent className="flex h-full flex-col gap-2">
                <Award className="size-6 text-primary" />
                <p className="font-semibold" data-no-translate>
                  {c.title}
                </p>
                <p className="text-sm text-muted-foreground" data-no-translate>
                  {c.wording}
                </p>
                <p className="text-xs text-muted-foreground">{`${CERTIFICATE_KINDS[c.kind]} · ${fmtDate(c.awarded_on)}`}</p>
                <LinkButton href={`/certificates/${c.id}`} variant="outline" size="sm" className="mt-auto self-start">
                  Open
                </LinkButton>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
