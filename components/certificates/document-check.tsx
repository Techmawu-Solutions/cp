"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleSlash, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageLoading } from "@/components/api/load-state";
import { SchoolLogo } from "@/components/common/user-avatar";
import { fmtScore } from "@/components/report-cards/report-card-document";
import { useDocumentCheck } from "@/lib/api/certificates";
import { API_MODE } from "@/lib/api/mode";
import { fmtDateLong } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";

/** What a check code looks like (spec section 38.5). */
const exampleId = "R-7H3Q-9XWD";

/** Typing a check code: it opens the same page a QR code does. */
export function CheckForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const plain = code.trim().toUpperCase().replace(/\s+/g, "");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (plain) router.push(`/check/${encodeURIComponent(plain)}`);
      }}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <Label htmlFor="check-code">Check code</Label>
        <Input id="check-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder={exampleId} maxLength={20} autoComplete="off" className="tabular-nums uppercase" />
      </div>
      <Button type="submit" disabled={!plain}>
        Check
      </Button>
    </form>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

/**
 * What a check code stands for (spec section 38.5): the school, the kind of
 * document, the student, the class or course, the session and the date, and
 * whether it is valid, withdrawn or not found. A report card's average is
 * shown so an altered printout can be spotted.
 */
export function CheckResultCard({ code }: { code: string }) {
  const q = useDocumentCheck(API_MODE ? code : null);
  const state = loadState(API_MODE, q);
  if (!API_MODE) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Checks run on the live platform</CardTitle>
          <CardDescription>This is the demo, which holds no real report cards or certificates. Scan the code again on the school&apos;s own platform.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const r = q.data;

  if (r.status === "not_found") {
    return (
      <Card>
        <CardHeader>
          <SearchX className="size-8 text-muted-foreground" />
          <CardTitle>Not found</CardTitle>
          <CardDescription>{`No report card or certificate has the code ${r.code}. Check the code and try again.`}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const valid = r.status === "valid";
  return (
    <Card className={valid ? "border-emerald-600/50" : "border-destructive/50"}>
      <CardHeader>
        <div className="flex items-center gap-3">
          {valid ? <CheckCircle2 className="size-8 text-emerald-600" /> : <CircleSlash className="size-8 text-destructive" />}
          <div>
            <CardTitle className={valid ? "text-emerald-700" : "text-destructive"}>{valid ? "Valid" : "Withdrawn"}</CardTitle>
            <CardDescription>
              {valid ? "This document was issued by the school below and still stands." : r.withdrawn_at ? `The school withdrew this document on ${fmtDateLong(r.withdrawn_at)}. It no longer stands.` : "The school withdrew this document. It no longer stands."}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {r.school && (
          <div className="mb-3 flex items-center gap-3 border-b pb-3">
            <SchoolLogo name={r.school.name} color={r.school.logo_color} src={r.school.logo_url ?? undefined} size="md" />
            <p className="font-serif text-lg font-semibold" data-no-translate>
              {r.school.name}
            </p>
          </div>
        )}
        <dl className="divide-y">
          <Row label="Document" value={r.document === "report_card" ? "Report card" : <span data-no-translate>{r.title}</span>} />
          <Row label="Student" value={<span data-no-translate>{r.student_name}</span>} />
          {r.detail && <Row label={r.document === "report_card" ? "Class" : "Course"} value={<span data-no-translate>{r.detail}</span>} />}
          {r.session && <Row label="Session" value={<span data-no-translate>{r.session}</span>} />}
          {r.date && <Row label="Given on" value={fmtDateLong(r.date)} />}
          {r.average != null && <Row label="Average" value={`${fmtScore(r.average)}%`} />}
          <Row
            label="Check code"
            value={
              <span className="tabular-nums" data-no-translate>
                {r.code}
              </span>
            }
          />
        </dl>
      </CardContent>
    </Card>
  );
}
