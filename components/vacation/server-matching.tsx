"use client";

import { useMemo, useState } from "react";
import { Link2, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { UserAvatar } from "@/components/common/user-avatar";
import { LinkButton } from "@/components/common/link-button";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { PublicTeachersSwitch } from "@/components/vacation/public-teachers-switch";
import { useSessionEditable } from "@/components/academic/session-banner";
import { PairLabel, SplitActions } from "@/components/vacation/split-subject";
import { ApiError } from "@/lib/api/client";
import { useLinkableTeachers, useServerMatching } from "@/lib/api/vacation-matching";
import { useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";

/** Teacher matching on the server (spec section 49.1.5). */
export function ServerMatching() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const { query, assign, split, unsplit, autoMatch, link, showTeachers } = useServerMatching(schoolId, sessionId);
  const [linkOpen, setLinkOpen] = useState(false);
  const page = query.data;
  const ranking = useMemo(() => new Map((page?.ranking ?? []).map((row) => [row.subject_id, row.teachers])), [page]);

  if (schoolId && !sessionId) return <NoBatch />;
  if (!page) return <PageLoading state={loadState(true, query)} />;

  return (
    <>
      <PageHeader
        title="Teacher Matching"
        description="Every subject class with paid students needs a teacher. Suggestions rank teachers by specialisation, then by current load."
        breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Teacher Matching" }]}
      />
      <PublicTeachersSwitch checked={page.show_teachers} onChange={showTeachers} />
      {editable && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setLinkOpen(true)}>
            <Link2 /> Add a teacher from a school
          </Button>
          <LinkButton href="/school/teachers" variant="outline">
            <UserPlus /> New vacation teacher
          </LinkButton>
          <Button
            disabled={page.unmatched === 0}
            onClick={async () => {
              try {
                const n = await autoMatch();
                if (n) toast.success(`${n} subject classes matched`);
                else toast.message("No suitable teachers found — add a teacher with that specialisation.");
              } catch (e) {
                toast.error(e instanceof ApiError ? e.message : "Could not match teachers.");
              }
            }}
          >
            <Sparkles /> Auto-match {page.unmatched > 0 && `(${page.unmatched})`}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px]">
        <Card className="gap-0 p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Subject class</th>
                  <th className="px-4 py-2 text-right font-medium">Students</th>
                  <th className="px-4 py-2 text-left font-medium">Teacher</th>
                  <th className="px-4 py-2 text-left font-medium">Status</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {page.pairs.map((r) => {
                  const ranked = ranking.get(r.subject_id) ?? [];
                  const options = ranked.map((x) => ({ value: x.id, label: `${x.name}${x.match ? " ★" : ""} · ${x.load} classes`, group: x.match ? "Suggested (specialisation match)" : "Other teachers" }));
                  const pair = { subject: r.subject_name, className: r.class_name, teachingGroup: !!r.teaching_group, split: !!r.split, programmes: r.programmes ?? [] };
                  return (
                    <tr key={`${r.class_id}:${r.subject_id}`} className="border-t">
                      <td className="px-4 py-2.5">
                        <PairLabel pair={pair} />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.students}</td>
                      <td className="px-4 py-2.5">
                        {editable ? (
                          <AppSelect
                            className="w-64"
                            value={r.teacher_id ?? ""}
                            placeholder="Choose teacher"
                            onChange={async (tid) => {
                              const already = page.pairs.filter((p) => p.subject_id === r.subject_id && p.teacher_id === tid).map((p) => p.class_id);
                              try {
                                await assign(r.subject_id, tid, [...already, r.class_id]);
                                const teacher = ranked.find((x) => x.id === tid);
                                toast.success(`${teacher?.name ?? ""} → ${r.subject_name}, ${r.class_name}`);
                              } catch (e) {
                                toast.error(e instanceof ApiError ? e.message : "Could not assign the teacher.");
                              }
                            }}
                            options={options}
                          />
                        ) : (
                          <span data-no-translate>{r.teacher_name ?? "—"}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">{r.teacher_id ? <StatusBadge status="active">Matched</StatusBadge> : <StatusBadge tone="amber">Needs teacher</StatusBadge>}</td>
                      {editable && (
                        <td className="px-4 py-2.5 text-right">
                          <SplitActions pair={pair} teachers={options} onSplit={(ids, tid) => split(r.class_id, r.subject_id, ids, tid)} onUndo={() => unsplit(r.class_id, r.subject_id)} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Vacation teachers</CardTitle>
            <CardDescription>
              {page.teachers.length} teachers · workload this session
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {page.teachers.map((t) => (
              <div key={t.id} className="flex items-center gap-3 text-sm">
                <UserAvatar name={t.name} color={t.avatar_color} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" data-no-translate>
                    {t.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground" data-no-translate>
                    {t.specialization}
                  </p>
                  {t.home_school_name && (
                    <Badge variant="secondary" className="mt-0.5 text-[10px]">
                      From {t.home_school_name}
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">{t.load} classes</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <LinkTeacherDialog open={linkOpen} onOpenChange={setLinkOpen} schoolId={schoolId} onLink={link} />
    </>
  );
}

function LinkTeacherDialog({
  open,
  onOpenChange,
  schoolId,
  onLink,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  schoolId: string | null;
  onLink: (userId: string) => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const query = useLinkableTeachers(schoolId, q, open);
  const needle = q.trim().toLowerCase();
  const candidates = (query.data ?? []).filter((t) => !needle || `${t.name} ${t.specialization ?? ""} ${t.school_name}`.toLowerCase().includes(needle));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a teacher from a school</DialogTitle>
          <DialogDescription>They keep one account and switch between their school and Vacation Classes from the sidebar.</DialogDescription>
        </DialogHeader>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or subject" />
        <div className="max-h-72 overflow-y-auto rounded-lg border">
          {candidates.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No teachers found.</p>}
          {candidates.map((t) => (
            <div key={t.user_id} className="flex items-center gap-3 border-b px-3 py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" data-no-translate>
                  {t.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  <span data-no-translate>{t.specialization}</span> · <span data-no-translate>{t.school_name}</span>
                </p>
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await onLink(t.user_id);
                    toast.success(`${t.name} added to Vacation Classes`);
                  } catch (e) {
                    toast.error(e instanceof ApiError ? e.message : "Could not add the teacher.");
                  }
                }}
              >
                Add
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
