"use client";

import { useState } from "react";
import { MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { DataTable } from "@/components/tables/data-table";
import { PageLoading } from "@/components/api/load-state";
import { ApiError } from "@/lib/api/client";
import { useServerGuardianAlerts, type GuardianAlertsPage } from "@/lib/api/vacation-overview";
import { useScope, useTenant } from "@/lib/session";
import { fmtDateTime } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";

const KIND_LABEL: Record<string, string> = { live_absent: "Not joined", live_left_early: "Left early" };

/** Guardian SMS alerts on the server (spec section 49.1.8). */
export function ServerAlerts() {
  const { schoolId } = useScope();
  const { school } = useTenant();
  const { query, save } = useServerGuardianAlerts(schoolId);
  const page = query.data;
  const [edited, setEdited] = useState<Pick<GuardianAlertsPage, "enabled" | "late_after_minutes" | "away_minutes"> | null>(null);
  if (!page) return <PageLoading state={loadState(true, query)} />;
  const draft = edited ?? { enabled: page.enabled, late_after_minutes: page.late_after_minutes, away_minutes: page.away_minutes };
  const dirty = draft.enabled !== page.enabled || draft.late_after_minutes !== page.late_after_minutes || draft.away_minutes !== page.away_minutes;
  const valid = draft.late_after_minutes >= 1 && draft.late_after_minutes <= 60 && draft.away_minutes >= 1 && draft.away_minutes <= 30;

  return (
    <>
      <PageHeader title="Guardian Alerts" description="Parents and guardians get a text when a student misses a live class or leaves it early." breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Guardian Alerts" }]} />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>When to text</CardTitle>
            <CardDescription>One text of each kind per student per class, sent to the guardian phone on the registration. Nothing is sent during a break or for a student the teacher removed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Send guardian alerts</span>
              <Switch checked={draft.enabled} onCheckedChange={(v) => setEdited({ ...draft, enabled: v })} />
            </label>
            <Field label="Not joined after (minutes)" htmlFor="late" hint="Counted from when the teacher starts the class.">
              <Input id="late" numeric="integer" min={1} max={60} className="w-28" value={String(draft.late_after_minutes)} disabled={!draft.enabled} onChange={(e) => setEdited({ ...draft, late_after_minutes: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Left and away for (minutes)" htmlFor="away" hint="A short drop-out isn't texted, and nor is leaving in the last few minutes of the class.">
              <Input id="away" numeric="integer" min={1} max={30} className="w-28" value={String(draft.away_minutes)} disabled={!draft.enabled} onChange={(e) => setEdited({ ...draft, away_minutes: Number(e.target.value) || 0 })} />
            </Field>
            <div className="space-y-2 rounded-lg bg-muted/60 p-3 text-xs">
              <p className="font-medium">What guardians receive</p>
              <p>
                “<span data-no-translate>{school?.name}</span>: Ama has not joined today&apos;s Core Mathematics live class, which started at 5:00 PM. Please remind them to join.”
              </p>
              <p>
                “<span data-no-translate>{school?.name}</span>: Ama left today&apos;s Core Mathematics live class at 5:24 PM, before it ends at 6:00 PM, and has not rejoined.”
              </p>
            </div>
          </CardContent>
          <CardFooter className="justify-end gap-2">
            <Button variant="outline" disabled={!dirty} onClick={() => setEdited(null)}>
              Discard
            </Button>
            <Button
              disabled={!dirty || !valid}
              onClick={async () => {
                try {
                  await save(draft);
                  setEdited(null);
                  toast.success("Guardian alert settings saved");
                } catch (e) {
                  toast.error(e instanceof ApiError ? e.message : "Could not save guardian alert settings.");
                }
              }}
            >
              Save
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareText className="size-4" /> Texts sent
            </CardTitle>
            <CardDescription>
              {page.texts.length} text{page.texts.length === 1 ? "" : "s"}. In production they go through the SMS provider and show whether they were delivered.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              rows={page.texts}
              search={(m) => `${m.student_name ?? ""} ${m.to} ${m.live_title ?? ""}`}
              filters={[{ key: "kind", label: "Kinds", options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })), predicate: (m, v) => m.kind === v }]}
              emptyTitle="No texts yet"
              emptyDescription="They appear here as live classes run."
              columns={[
                { key: "at", header: "Sent", sort: (m) => m.sent_at, cell: (m) => <span className="whitespace-nowrap">{fmtDateTime(m.sent_at)}</span> },
                { key: "student", header: "Student", cell: (m) => <span data-no-translate>{m.student_name ?? "—"}</span> },
                { key: "class", header: "Live class", cell: (m) => <span data-no-translate>{m.live_title ?? "—"}</span> },
                { key: "kind", header: "Why", cell: (m) => <Badge variant={m.kind === "live_absent" ? "secondary" : "outline"}>{KIND_LABEL[m.kind] ?? m.kind}</Badge> },
                { key: "to", header: "To", cell: (m) => <span className="whitespace-nowrap tabular-nums">{m.to}</span> },
                { key: "body", header: "Message", cell: (m) => <span className="line-clamp-2 max-w-md min-w-48 text-xs whitespace-normal text-muted-foreground">{m.body}</span> },
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
