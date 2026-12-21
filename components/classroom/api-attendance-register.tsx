"use client";

import { NamedStudent } from "@/components/common/student-name";
import { useState } from "react";
import { CheckCheck, Save } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { ApiError } from "@/lib/api/client";
import { saveAttendance, useAttendanceRegister, useRefreshSchool, type AttendanceStatus } from "@/lib/api/remaining";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { cn } from "@/lib/utils";

const STATUSES: { value: AttendanceStatus; label: string; short: string; cls: string }[] = [
  { value: "present", label: "Present", short: "P", cls: "bg-emerald-600 text-white" },
  { value: "late", label: "Late", short: "L", cls: "bg-amber-500 text-white" },
  { value: "absent", label: "Absent", short: "A", cls: "bg-red-600 text-white" },
  { value: "excused", label: "Excused", short: "E", cls: "bg-violet-600 text-white" },
];

const fullName = (s: { first_name: string; middle_name: string | null; last_name: string }) => [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ");

/** Physical class register on the server (spec section 40). */
export function ApiAttendanceRegister({ classes, editable }: { classes: { id: string; name: string }[]; editable: boolean }) {
  const { schoolId, sessionId } = useScope();
  const refresh = useRefreshSchool();
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const cls = classes.find((c) => c.id === classId) ?? classes[0];
  const query = useAttendanceRegister(schoolId, sessionId, cls?.id ?? null, date);
  const state = loadState(!!sessionId, query);
  const roster = query.data?.students ?? [];
  const existing = Object.fromEntries(roster.filter((s) => s.status).map((s) => [s.id, s.status as AttendanceStatus]));
  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({});
  const [key, setKey] = useState("");
  const stamp = `${cls?.id}:${date}:${query.dataUpdatedAt}`;
  if (stamp !== key && query.data) {
    setKey(stamp);
    setDraft(existing);
  }
  if (!cls) return <EmptyState title="No classes" />;
  if (state.pending) return <PageLoading state={state} />;
  if (state.error) return <PageLoading state={state} />;
  const marked = roster.filter((s) => draft[s.id]).length;
  const dirty = roster.some((s) => draft[s.id] && draft[s.id] !== existing[s.id]);

  const save = async () => {
    try {
      await saveAttendance(
        schoolId!,
        sessionId!,
        cls.id,
        date,
        roster.filter((s) => draft[s.id]).map((s) => ({ student_id: s.id, status: draft[s.id]! })),
      );
      await refresh();
      toast.success(`Attendance saved for ${cls.name}`);
    } catch (e) {
      const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
      toast.error(why || "The register couldn't be saved.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {classes.length > 1 && <AppSelect className="sm:w-48" value={cls.id} onChange={setClassId} options={classes.map((c) => ({ value: c.id, label: c.name }))} />}
        <Input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="sm:w-44" />
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {editable && (
            <Button variant="outline" onClick={() => setDraft(Object.fromEntries(roster.map((s) => [s.id, draft[s.id] ?? "present"])))}>
              <CheckCheck /> Mark rest present
            </Button>
          )}
          {editable && (
            <Button onClick={() => void save()} disabled={!dirty}>
              <Save /> Save register
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {marked}/{roster.length} marked · {STATUSES.map((s) => `${roster.filter((r) => draft[r.id] === s.value).length} ${s.label.toLowerCase()}`).join(" · ")}
      </p>
      <Card className="gap-0 p-0">
        <CardContent className="divide-y p-0">
          {roster.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No students in this class.</p>}
          {roster.map((s, i) => (
            <div key={s.id} className="flex items-center gap-3 px-3 py-2 sm:px-4">
              <span className="w-6 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <NamedStudent name={fullName(s)} username={s.school_username ?? s.username} className="flex-1 text-sm" />
              <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${fullName(s)}`}>
                {STATUSES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    role="radio"
                    aria-checked={draft[s.id] === st.value}
                    disabled={!editable}
                    title={st.label}
                    onClick={() => setDraft((x) => ({ ...x, [s.id]: st.value }))}
                    className={cn("size-8 rounded-md border text-xs font-semibold transition-colors sm:w-auto sm:px-2.5", draft[s.id] === st.value ? st.cls : "bg-background text-muted-foreground hover:bg-muted")}
                  >
                    <span className="sm:hidden">{st.short}</span>
                    <span className="hidden sm:inline">{st.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
