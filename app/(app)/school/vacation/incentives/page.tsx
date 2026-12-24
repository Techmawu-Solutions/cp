"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { API_MODE } from "@/lib/api/mode";
import { useServerIncentives } from "@/lib/api/vacation-incentives";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import type { VacationIncentive, VacationIncentiveAward } from "@/lib/types";
import { errorText } from "@/lib/errors";
import { oweVacationIncentives } from "@/lib/vacation";

export default function VacationIncentivesPage() {
  return (
    <VacationGuard>
      <SessionBanner />
      {API_MODE ? <ServerIncentives /> : <DemoIncentives />}
    </VacationGuard>
  );
}

function ServerIncentives() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const { query, create, setActive, remove, issue } = useServerIncentives(schoolId, sessionId);
  const [name, setName] = useState("Free internet data");
  const [quantity, setQuantity] = useState("2");
  const [unit, setUnit] = useState("GB");
  const [refs, setRefs] = useState<Record<string, string>>({});
  if (schoolId && !sessionId) return <NoBatch />;
  if (!query.data) return <PageLoading state={loadState(true, query)} />;
  return (
    <IncentiveBoard
      editable={editable}
      name={name}
      quantity={quantity}
      unit={unit}
      setName={setName}
      setQuantity={setQuantity}
      setUnit={setUnit}
      onCreate={async () => {
        await create({ name: name.trim(), kind: "data", quantity: Number(quantity) || null, unit: unit.trim() || "GB" });
        toast.success("Incentive added");
      }}
      incentives={query.data.map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        quantity: row.quantity,
        unit: row.unit,
        active: row.active,
        pending: row.pending,
        issued: row.issued,
        awards: row.awards,
      }))}
      refs={refs}
      setRefs={setRefs}
      onIssue={async (id) => {
        await issue(id, { reference: refs[id] || null });
        toast.success("Marked as issued");
      }}
      onSetActive={setActive}
      onDelete={remove}
    />
  );
}

function DemoIncentives() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const incentives = useStore((s) => s.vacationIncentives).filter((i) => i.sessionId === sessionId);
  const awards = useStore((s) => s.vacationIncentiveAwards);
  const users = useStore((s) => s.users);
  const registrations = useStore((s) => s.vacationRegistrations);
  const [name, setName] = useState("Free internet data");
  const [quantity, setQuantity] = useState("2");
  const [unit, setUnit] = useState("GB");
  const [refs, setRefs] = useState<Record<string, string>>({});
  return (
    <IncentiveBoard
      editable={editable}
      name={name}
      quantity={quantity}
      unit={unit}
      setName={setName}
      setQuantity={setQuantity}
      setUnit={setUnit}
      onCreate={async () => {
        if (!schoolId || !sessionId) return;
        const row: VacationIncentive = { id: uid("vinc"), schoolId, sessionId, name: name.trim(), kind: "data", quantity: Number(quantity) || undefined, unit: unit.trim() || "GB", active: true, createdAt: new Date().toISOString() };
        useStore.getState().insert("vacationIncentives", row);
        for (const reg of registrations.filter((r) => r.sessionId === sessionId && r.status === "paid")) {
          const award: VacationIncentiveAward = { id: uid("vinca"), schoolId, incentiveId: row.id, registrationId: reg.id, studentId: reg.studentId, status: "pending", createdAt: new Date().toISOString() };
          useStore.getState().insert("vacationIncentiveAwards", award);
        }
        toast.success("Incentive added");
      }}
      incentives={incentives.map((row) => {
        const list = awards.filter((a) => a.incentiveId === row.id);
        return {
          id: row.id,
          name: row.name,
          kind: row.kind,
          quantity: row.quantity ?? null,
          unit: row.unit ?? null,
          active: row.active,
          pending: list.filter((a) => a.status === "pending").length,
          issued: list.filter((a) => a.status === "issued").length,
          awards: list.map((a) => ({
            id: a.id,
            name: users.find((u) => u.id === registrations.find((r) => r.id === a.registrationId)?.userId)?.name ?? a.studentId,
            status: a.status,
            reference: a.reference ?? null,
          })),
        };
      })}
      refs={refs}
      setRefs={setRefs}
      onIssue={async (id) => {
        useStore.getState().update("vacationIncentiveAwards", id, { status: "issued", reference: refs[id] || undefined, issuedAt: new Date().toISOString() });
        toast.success("Marked as issued");
      }}
      onSetActive={async (id, active) => {
        useStore.getState().update("vacationIncentives", id, { active });
        if (!active || !schoolId || !sessionId) return;
        for (const reg of registrations.filter((r) => r.sessionId === sessionId && r.status === "paid")) oweVacationIncentives(sessionId, reg.id, reg.studentId, schoolId);
      }}
      onDelete={async (id) => {
        useStore.getState().removeWhere("vacationIncentiveAwards", (a) => a.incentiveId === id);
        useStore.getState().remove("vacationIncentives", id);
      }}
    />
  );
}

function IncentiveBoard({
  editable,
  name,
  quantity,
  unit,
  setName,
  setQuantity,
  setUnit,
  onCreate,
  incentives,
  refs,
  setRefs,
  onIssue,
  onSetActive,
  onDelete,
}: {
  editable: boolean;
  name: string;
  quantity: string;
  unit: string;
  setName: (v: string) => void;
  setQuantity: (v: string) => void;
  setUnit: (v: string) => void;
  onCreate: () => Promise<void>;
  incentives: { id: string; name: string; kind: string; quantity: number | null; unit: string | null; active: boolean; pending: number; issued: number; awards: { id: string; name: string; status: string; reference: string | null }[] }[];
  refs: Record<string, string>;
  setRefs: (v: Record<string, string>) => void;
  onIssue: (id: string) => Promise<void>;
  onSetActive: (id: string, active: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [deleting, setDeleting] = useState<{ id: string; name: string; pending: number } | null>(null);
  const attempt = async (work: Promise<void>, done: string) => {
    try {
      await work;
      toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "That couldn't be saved"));
    }
  };
  return (
    <>
      <PageHeader title="Incentives" description="Track gifts such as free internet data for paid Vacation Classes students: who is owed one, and who has received it." />
      {editable && (
        <Card className="mb-4 max-w-3xl">
          <CardHeader>
            <CardTitle>Add an incentive</CardTitle>
            <CardDescription>Paid students in this batch are listed as waiting until you mark the incentive issued.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Name" htmlFor="inc-name">
              <Input id="inc-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Amount" htmlFor="inc-qty">
              <Input id="inc-qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </Field>
            <Field label="Unit" htmlFor="inc-unit">
              <Input id="inc-unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </Field>
            <div className="sm:col-span-3">
              <Button disabled={name.trim().length < 2} onClick={() => onCreate().catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))}>
                Add incentive
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      <div className="space-y-4">
        {incentives.map((row) => (
          <Card key={row.id}>
            <CardHeader>
              <CardTitle>
                {row.name}
                {row.quantity != null ? ` · ${row.quantity} ${row.unit ?? ""}` : ""}
                {!row.active && <StatusBadge status="archived" className="ml-2">Stopped</StatusBadge>}
              </CardTitle>
              <CardDescription>
                {row.pending} waiting · {row.issued} issued
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {editable && (
                <div className="flex flex-wrap items-center gap-2 pb-2">
                  <Button size="sm" variant="outline" onClick={() => void attempt(onSetActive(row.id, !row.active), row.active ? "Incentive stopped" : "Incentive started again")}>
                    {row.active ? "Stop" : "Start again"}
                  </Button>
                  {row.issued === 0 && (
                    <Button size="sm" variant="outline" onClick={() => setDeleting(row)}>
                      <Trash2 /> Delete
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {!row.active ? "Students who pay now don't get it. Start it again to include everyone who has paid." : row.issued > 0 ? "A student has received it, so it can't be deleted. Stop it so students who pay later don't get it." : "Stop it so students who pay later don't get it, or delete it."}
                  </p>
                </div>
              )}
              {row.awards.length === 0 && <p className="text-sm text-muted-foreground">No paid students yet.</p>}
              {row.awards.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <span className="font-medium" data-no-translate>
                    {a.name}
                  </span>
                  <StatusBadge status={a.status === "issued" ? "active" : a.status === "cancelled" ? "archived" : "pending"}>{a.status === "issued" ? "Issued" : a.status === "cancelled" ? "Cancelled" : "Waiting"}</StatusBadge>
                  {a.reference && (
                    <span className="text-muted-foreground" data-no-translate>
                      {a.reference}
                    </span>
                  )}
                  {editable && a.status === "pending" && (
                    <div className="ml-auto flex gap-2">
                      <Input className="h-8 w-40" placeholder="Bundle reference" value={refs[a.id] ?? ""} onChange={(e) => setRefs({ ...refs, [a.id]: e.target.value })} />
                      <Button size="sm" onClick={() => onIssue(a.id).catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))}>
                        Mark issued
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this incentive?"
        description={deleting?.pending ? `Students waiting for it: ${deleting.pending}. They will no longer see it.` : "Nobody is waiting for it."}
        confirmLabel="Delete"
        destructive
        onConfirm={() => deleting && void attempt(onDelete(deleting.id), "Incentive deleted")}
      />
    </>
  );
}
