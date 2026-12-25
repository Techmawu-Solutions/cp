"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Award, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { NamedStudent } from "@/components/common/student-name";
import { DataTable } from "@/components/tables/data-table";
import { CERTIFICATE_KINDS, useCertificateStudents, useCertificates, type CertificateKind, type CertificateStudent } from "@/lib/api/certificates";
import { usesApi } from "@/lib/api/mode";
import { fmtDate } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { useTenant } from "@/lib/session";
import { cn } from "@/lib/utils";
import { errorText } from "@/lib/errors";

const failed = (e: unknown) => toast.error(errorText(e, "That couldn't be saved"));

/**
 * The certificates a member of staff may see (spec section 38.4): all of the
 * school's for administrators (`schoolWide`), their own students' for
 * teachers, with giving an award and, for administrators, a final-year
 * certificate by hand.
 */
export function CertificateList({ schoolWide }: { schoolWide: boolean }) {
  const { schoolId, school } = useTenant();
  const vacation = school?.kind === "vacation";
  const router = useRouter();
  const certs = useCertificates(schoolId);
  const state = loadState(true, certs.query);
  const [giving, setGiving] = useState<"award" | "final_year" | null>(null);

  if (!usesApi("school")) return <CertificatesOffline />;
  if (state.pending || state.error || !certs.query.data) return <PageLoading state={state} />;
  const rows = certs.query.data;

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={() => setGiving("award")}>
          <Award className="size-4" />
          Give an award
        </Button>
        {schoolWide && !vacation && (
          <Button variant="outline" onClick={() => setGiving("final_year")}>
            <GraduationCap className="size-4" />
            Final-year certificate
          </Button>
        )}
      </div>
      <DataTable
        rows={rows}
        search={(r) => `${r.student_name} ${r.student.student_number} ${r.title}`}
        searchPlaceholder="Search student or title"
        initialSort={{ key: "given", dir: "desc" }}
        onRowClick={(r) => router.push(`/certificates/${r.id}`)}
        filters={[
          { key: "kind", label: "Kinds", options: (Object.keys(CERTIFICATE_KINDS) as CertificateKind[]).map((k) => ({ value: k, label: CERTIFICATE_KINDS[k] })), predicate: (r, v) => r.kind === v },
          { key: "status", label: "Statuses", options: [{ value: "valid", label: "Valid" }, { value: "withdrawn", label: "Withdrawn" }], predicate: (r, v) => (v === "withdrawn") === !!r.withdrawn_at },
        ]}
        emptyTitle="No certificates yet"
        emptyDescription={vacation ? "Certificates appear here when a batch closes, or when you give them from Batches; awards as staff give them." : "Course certificates appear here as students finish their courses; awards as staff give them."}
        columns={[
          { key: "student", header: "Student", sort: (r) => r.student_name, cell: (r) => <NamedStudent name={r.student_name} username={r.student.student_number} /> },
          {
            key: "title",
            header: "Certificate",
            cell: (r) => (
              <div className="min-w-0">
                <p className="font-medium" data-no-translate>
                  {r.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {CERTIFICATE_KINDS[r.kind]}
                  {r.course ? (
                    <span data-no-translate>{` · ${r.course.title}`}</span>
                  ) : null}
                </p>
              </div>
            ),
          },
          { key: "given", header: "Given", sort: (r) => r.awarded_on, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDate(r.awarded_on)}</span> },
          { key: "by", header: "Given by", cell: (r) => (r.issued_by ? <span data-no-translate>{r.issued_by}</span> : <span className="text-muted-foreground">The platform</span>) },
          { key: "status", header: "Status", cell: (r) => (r.withdrawn_at ? <Badge variant="destructive">Withdrawn</Badge> : <Badge variant="secondary">Valid</Badge>) },
        ]}
      />
      {giving && <GiveDialog kind={giving} onClose={() => setGiving(null)} onGive={giving === "award" ? certs.award : (b) => certs.finalYear(b.student_id)} onDone={(id) => router.push(`/certificates/${id}`)} />}
    </>
  );
}

function GiveDialog({
  kind,
  onClose,
  onGive,
  onDone,
}: {
  kind: "award" | "final_year";
  onClose: () => void;
  onGive: (body: { student_id: string; title: string; wording: string }) => Promise<string>;
  onDone: (id: string) => void;
}) {
  const { schoolId } = useTenant();
  const [q, setQ] = useState("");
  const [student, setStudent] = useState<CertificateStudent | null>(null);
  const [title, setTitle] = useState("");
  const [wording, setWording] = useState("");
  const [busy, setBusy] = useState(false);
  const found = useCertificateStudents(schoolId, q.trim(), true);
  const choices = (found.data ?? []).filter((s) => kind === "award" || s.graduated);
  const ready = !!student && (kind === "final_year" || (title.trim() !== "" && wording.trim() !== ""));

  const give = () => {
    if (!student) return;
    setBusy(true);
    onGive({ student_id: student.id, title: title.trim(), wording: wording.trim() })
      .then((id) => {
        toast.success("Certificate given");
        onDone(id);
      })
      .catch(failed)
      .finally(() => setBusy(false));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{kind === "award" ? "Give an award" : "Final-year certificate"}</DialogTitle>
          <DialogDescription>
            {kind === "award" ? "Your own title and words, for a student in your courses (administrators: any student). The student is told." : "For a student who has graduated and has none yet. It is dated with their graduation."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1">
            <Label htmlFor="cert-student">Student</Label>
            <Input id="cert-student" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or student number" />
            <div className="max-h-48 overflow-y-auto rounded-md border">
              {choices.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">{kind === "award" ? "No students found." : "No graduates found."}</p>
              ) : (
                choices.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStudent(s)}
                    className={cn("flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted", student?.id === s.id && "bg-primary/10")}
                  >
                    <NamedStudent name={s.name} username={s.student_number} />
                    <span className="text-xs text-muted-foreground" data-no-translate>
                      {s.class ?? ""}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
          {kind === "award" && (
            <>
              <div className="space-y-1">
                <Label htmlFor="cert-title">Title</Label>
                <Input id="cert-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Best Student in Mathematics" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-wording">Words on the certificate</Label>
                <Textarea id="cert-wording" value={wording} onChange={(e) => setWording(e.target.value)} maxLength={300} rows={3} placeholder="for outstanding results in the 2026/2027 school year" />
                <p className="text-xs text-muted-foreground">They follow the student&apos;s name: &quot;This is to certify that Ama Boateng …&quot;</p>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={give} disabled={!ready || busy}>
            Give certificate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** In the in-browser demo: certificates are given and checked on the server only. */
export function CertificatesOffline() {
  return <EmptyState title="Certificates are on the live platform" description="Certificates carry the school's signature and a code anyone can check, so they are given on the platform's server, not in this demo." />;
}
