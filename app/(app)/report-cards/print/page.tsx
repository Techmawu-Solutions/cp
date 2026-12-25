"use client";

import { Suspense } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ReportCardDocument, ReportCardPrintPage } from "@/components/report-cards/report-card-document";
import { ReportCardsOffline } from "@/components/report-cards/report-card-workspace";
import { usesApi } from "@/lib/api/mode";
import { useReportCards, useReportCardSheet } from "@/lib/api/report-cards";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";

/** A class's published report cards, one to a page (spec section 38.3). */
export default function PrintReportCardsPage() {
  if (!usesApi("school")) return <ReportCardsOffline />;
  return (
    <Suspense>
      <PrintClass />
    </Suspense>
  );
}

function PrintClass() {
  const params = useSearchParams();
  const classId = params.get("class") ?? "";
  // Only the students ticked on the class's page, when some were.
  const only = new Set((params.get("students") ?? "").split(",").filter(Boolean));
  const { schoolId, sessionId } = useScope();
  const sheet = useReportCardSheet(schoolId, sessionId, classId);
  const ids = (sheet.query.data?.students ?? []).flatMap((s) => (s.card.status === "published" && s.card.id && (only.size === 0 || only.has(s.student.id)) ? [s.card.id] : []));
  const cards = useReportCards(schoolId, ids);
  const state = loadState(!!sessionId && !!classId, sheet.query, ...(ids.length ? [cards] : []));

  if (state.pending || state.error || !sheet.query.data) return <PageLoading state={state} />;
  const name = sheet.query.data.class.name;
  return (
    <>
      <PageHeader title="Print Report Cards" description={<span data-no-translate>{`${name} · ${sheet.query.data.session.name}`}</span>} />
      {ids.length === 0 ? (
        <EmptyState title="No published report cards" description="Publish the class's report cards first; only published cards print here." />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              Print all
            </Button>
            <span className="text-sm text-muted-foreground">{ids.length === 1 ? "1 report card, one to a page." : `${ids.length} report cards, one to a page.`}</span>
          </div>
          <div className="space-y-6">
            {(cards.data ?? []).map((c) => (
              <div key={c.id} className="overflow-x-auto rounded-lg border">
                <ReportCardDocument card={c} />
              </div>
            ))}
          </div>
          {typeof document !== "undefined" &&
            createPortal(
              <div className="print-root">
                <ReportCardPrintPage />
                {(cards.data ?? []).map((c) => (
                  <ReportCardDocument key={c.id} card={c} className="break-after-page last:break-after-auto" />
                ))}
              </div>,
              document.body,
            )}
        </>
      )}
    </>
  );
}
