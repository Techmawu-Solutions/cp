"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Banknote, ExternalLink, LogIn, Sun, UserCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageLoading } from "@/components/api/load-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { ApiError } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useServerVacationClasses, type VacationCountryRow } from "@/lib/api/vacation-classes";
import { loadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui-store";
import { COUNTRIES, countryIdOf } from "@/lib/data/geography";
import { fmtMoney, moneyOf, setVacationCountry, vacationCountryIds, vacationSchools } from "@/lib/vacation";
import { fmtDate } from "@/lib/helpers";
import type { Country, School } from "@/lib/types";
import { errorText } from "@/lib/errors";

/**
 * Platform view of Vacation Classes (spec section 49.1). It runs per country
 * (section 49.1.0): the Super Admin turns it on where the platform sells it,
 * and each such country has its own Vacation Classes, run by its coordinators
 * (on a workspace of its own behind the scenes, never a school).
 */
export default function SuperAdminVacationPage() {
  return (
    <RequirePermission perm="schools.view">
      {usesApi("schools") ? <ServerVacation /> : <DemoVacation />}
    </RequirePermission>
  );
}

function DemoVacation() {
  const db = useStore();
  const router = useRouter();
  const pickLanding = useUi((s) => s.setVacationCountry);
  const on = vacationCountryIds(db.settings);
  const workspaces = vacationSchools(db);
  const workspaceOf = (countryId: string) => workspaces.find((w) => countryIdOf(w) === countryId);
  const [shown, setShown] = useState<string>(on[0] ?? workspaces[0]?.countryId ?? "gh");
  const [turningOff, setTurningOff] = useState<Country | null>(null);
  // Countries where it runs or once ran first, then the rest by name.
  const countries = [...COUNTRIES].sort((a, b) => Number(!!workspaceOf(b.id)) - Number(!!workspaceOf(a.id)) || a.name.localeCompare(b.name));

  const enter = (school: School, path: string) => {
    useStore.getState().setActingSchool(school.id);
    router.push(path);
  };
  const toggle = (country: Country, value: boolean) => {
    if (!value) return setTurningOff(country);
    try {
      const created = !workspaceOf(country.id);
      setVacationCountry(country.id, true);
      setShown(country.id);
      toast.success(`Vacation Classes is on in ${country.name}`, { description: created ? "It's set up. Add its coordinator under Coordinators; they set up the first batch." : "It's back on the public page and taking registrations." });
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const school = workspaceOf(shown);
  return (
    <>
      <PageHeader
        title="Vacation Classes"
        description="Paid vacation programme open to students from any school, or none. It runs per country, each with its own coordinators, batches and prices."
      />
      <Card>
        <CardHeader>
          <CardTitle>Where it runs</CardTitle>
          <CardDescription>Turn it on in a country to offer it there. Turning it off takes the country off the public page and stops new registrations; batches already paid for run to the end, and nothing is deleted.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y p-0">
          {countries.map((c) => {
            const w = workspaceOf(c.id);
            const running = on.includes(c.id);
            const paid = w ? db.vacationRegistrations.filter((r) => r.status === "paid" && db.academicSessions.find((x) => x.id === r.sessionId)?.schoolId === w.id) : [];
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {!w ? "Not set up" : `${paid.length} paid students · ${moneyOf(w)(paid.reduce((a, r) => a + r.amount, 0))}`}
                    {w && !running && " · Off"}
                  </p>
                </div>
                {w && (
                  <Button variant="outline" size="sm" onClick={() => setShown(c.id)} disabled={shown === c.id}>
                    {shown === c.id ? "Shown below" : "Show"}
                  </Button>
                )}
                <Switch checked={running} onCheckedChange={(v) => toggle(c, v)} aria-label={`Vacation Classes in ${c.name}`} />
              </div>
            );
          })}
        </CardContent>
      </Card>

      {!school ? (
        <EmptyState icon={Sun} title="Not running in any country yet" description="Turn Vacation Classes on in a country to set it up there." className="mt-6" />
      ) : (
        <Workspace school={school} running={on.includes(shown)} enter={enter} onLanding={() => pickLanding(shown)} />
      )}

      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(o) => !o && setTurningOff(null)}
        title={`Turn off Vacation Classes in ${turningOff?.name ?? ""}?`}
        description="It leaves the public page and stops taking registrations. Students who already paid keep their classes until the batch ends. Its batches, registrations and payments stay, and you can turn it back on at any time."
        confirmLabel="Turn off"
        destructive
        onConfirm={() => {
          if (!turningOff) return;
          setVacationCountry(turningOff.id, false);
          toast.success(`Vacation Classes is off in ${turningOff.name}`);
          setTurningOff(null);
        }}
      />
    </>
  );
}

function Workspace({ school, running, enter, onLanding }: { school: School; running: boolean; enter: (school: School, path: string) => void; onLanding: () => void }) {
  const db = useStore();
  const money = moneyOf(school);
  const sessions = db.academicSessions.filter((s) => s.schoolId === school.id).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const ids = new Set(sessions.map((s) => s.id));
  const regs = db.vacationRegistrations.filter((r) => ids.has(r.sessionId));
  const paid = regs.filter((r) => r.status === "paid");
  const country = COUNTRIES.find((c) => c.id === countryIdOf(school));
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{`Vacation Classes in ${country?.name ?? ""}`}</h2>
        <StatusBadge tone={running ? "green" : "gray"}>{running ? "Running" : "Off"}</StatusBadge>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={() => enter(school, "/school/vacation")}>
          <LogIn /> Manage Vacation Classes
        </Button>
        <LinkButton href="/super-admin/users?role=vacation_coordinator" variant="outline">
          <Users /> Coordinators
        </LinkButton>
        {running && (
          <LinkButton href="/vacation" variant="outline" target="_blank" onClick={onLanding}>
            <ExternalLink /> This country&apos;s public page
          </LinkButton>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Registrations" value={regs.length} icon={Users} />
        <StatCard label="Paid students" value={paid.length} icon={UserCheck} tone="green" />
        <StatCard label="Revenue" value={money(paid.reduce((a, r) => a + r.amount, 0))} icon={Banknote} tone="teal" />
        <StatCard label="Teachers" value={db.teachers.filter((t) => t.schoolId === school.id).length} icon={Sun} tone="amber" />
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Batches</CardTitle>
          <CardDescription>The coordinator sets up new batches on the Batches page.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {sessions.length === 0 && <p className="text-sm text-muted-foreground">No batches yet.</p>}
          {sessions.map((s) => {
            const r = regs.filter((x) => x.sessionId === s.id);
            return (
              <div key={s.id} className="rounded-lg border p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{s.name}</p>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {fmtDate(s.startDate)} – {fmtDate(s.endDate)}
                </p>
                <p className="mt-2 text-sm">
                  {r.length} registrations · {money(r.filter((x) => x.status === "paid").reduce((a, x) => a + x.amount, 0))}
                </p>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => enter(school, "/school/vacation/registrations")}>
          Registrations & payments
        </Button>
        <Button variant="outline" onClick={() => enter(school, "/school/vacation/pricing")}>
          Bundles & pricing
        </Button>
        <Button variant="outline" onClick={() => enter(school, "/school/vacation/matching")}>
          Teacher matching
        </Button>
      </div>
    </section>
  );
}

function ServerVacation() {
  const { query, set } = useServerVacationClasses();
  const state = loadState(true, query);
  const ensuring = useRef(false);
  const rows = query.data;

  // Ghana is on in the reference data before anyone opens this page: create a missing workspace.
  useEffect(() => {
    if (!rows || ensuring.current) return;
    const missing = rows.filter((r) => r.enabled && !r.workspace);
    if (!missing.length) return;
    ensuring.current = true;
    void Promise.all(missing.map((r) => set.mutateAsync({ countryId: r.country.id, enabled: true })))
      .catch((e: unknown) => toast.error(e instanceof ApiError ? e.message : "Something went wrong. Try again."))
      .finally(() => {
        ensuring.current = false;
      });
  }, [rows, set]);

  if (state.pending || state.error || !rows) return <PageLoading state={state} />;
  return <ServerVacationReady rows={rows} saving={set.isPending} onSet={(countryId, enabled) => set.mutateAsync({ countryId, enabled })} />;
}

function ServerVacationReady({
  rows,
  saving,
  onSet,
}: {
  rows: VacationCountryRow[];
  saving: boolean;
  onSet: (countryId: string, enabled: boolean) => Promise<unknown>;
}) {
  const router = useRouter();
  const withWorkspace = rows.filter((r) => r.workspace);
  const [shown, setShown] = useState<string>(withWorkspace.find((r) => r.enabled)?.country.id ?? withWorkspace[0]?.country.id ?? rows[0]?.country.id ?? "");
  const [turningOff, setTurningOff] = useState<VacationCountryRow | null>(null);
  const countries = [...rows].sort((a, b) => Number(!!b.workspace) - Number(!!a.workspace) || a.country.name.localeCompare(b.country.name));
  const current = rows.find((r) => r.country.id === shown) ?? withWorkspace[0];

  const fail = (e: unknown) => toast.error(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
  const toggle = (row: VacationCountryRow, value: boolean) => {
    if (!value) return setTurningOff(row);
    const created = !row.workspace;
    void onSet(row.country.id, true)
      .then(() => {
        setShown(row.country.id);
        toast.success(`Vacation Classes is on in ${row.country.name}`, { description: created ? "It's set up. Add its coordinator under Coordinators; they set up the first batch." : "It's back on the public page and taking registrations." });
      })
      .catch(fail);
  };

  const enter = (schoolId: string) => {
    useStore.getState().setActingSchool(schoolId);
    router.push("/school/vacation");
  };

  return (
    <>
      <PageHeader
        title="Vacation Classes"
        description="Paid vacation programme open to students from any school, or none. It runs per country, each with its own coordinators, batches and prices."
      />
      <Card>
        <CardHeader>
          <CardTitle>Where it runs</CardTitle>
          <CardDescription>Turn it on in a country to offer it there. Turning it off takes the country off the public page and stops new registrations; batches already paid for run to the end, and nothing is deleted.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y p-0">
          {countries.map((row) => {
            const w = row.workspace;
            return (
              <div key={row.country.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{row.country.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {!w ? "Not set up" : `${w.paid_students} paid students · ${fmtMoney(w.revenue_minor / 100, row.country.currency)}`}
                    {w && !row.enabled && " · Off"}
                  </p>
                </div>
                {w && (
                  <Button variant="outline" size="sm" onClick={() => setShown(row.country.id)} disabled={shown === row.country.id}>
                    {shown === row.country.id ? "Shown below" : "Show"}
                  </Button>
                )}
                <Switch checked={row.enabled} disabled={saving} onCheckedChange={(v) => toggle(row, v)} aria-label={`Vacation Classes in ${row.country.name}`} />
              </div>
            );
          })}
        </CardContent>
      </Card>

      {!current?.workspace ? (
        <EmptyState icon={Sun} title="Not running in any country yet" description="Turn Vacation Classes on in a country to set it up there." className="mt-6" />
      ) : (
        <ServerWorkspace row={current} enter={enter} />
      )}

      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(o) => !o && setTurningOff(null)}
        title={`Turn off Vacation Classes in ${turningOff?.country.name ?? ""}?`}
        description="It leaves the public page and stops taking registrations. Students who already paid keep their classes until the batch ends. Its batches, registrations and payments stay, and you can turn it back on at any time."
        confirmLabel="Turn off"
        destructive
        onConfirm={() => {
          if (!turningOff) return;
          void onSet(turningOff.country.id, false)
            .then(() => toast.success(`Vacation Classes is off in ${turningOff.country.name}`))
            .catch(fail);
          setTurningOff(null);
        }}
      />
    </>
  );
}

function ServerWorkspace({ row, enter }: { row: VacationCountryRow; enter: (schoolId: string) => void }) {
  const w = row.workspace;
  if (!w) return null;
  const money = (n: number) => fmtMoney(n, row.country.currency);
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{`Vacation Classes in ${row.country.name}`}</h2>
        <StatusBadge tone={row.enabled ? "green" : "gray"}>{row.enabled ? "Running" : "Off"}</StatusBadge>
      </div>
      {usesApi("school") && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Button onClick={() => enter(w.id)}>
            <LogIn /> Manage Vacation Classes
          </Button>
          <LinkButton href="/super-admin/users?role=vacation_coordinator" variant="outline">
            <Users /> Coordinators
          </LinkButton>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Registrations" value={w.registrations} icon={Users} />
        <StatCard label="Paid students" value={w.paid_students} icon={UserCheck} tone="green" />
        <StatCard label="Revenue" value={money(w.revenue_minor / 100)} icon={Banknote} tone="teal" />
        <StatCard label="Teachers" value={w.teachers} icon={Sun} tone="amber" />
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Batches</CardTitle>
          <CardDescription>The coordinator sets up new batches on the Batches page.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {w.sessions.length === 0 && <p className="text-sm text-muted-foreground">No batches yet.</p>}
          {w.sessions.map((s) => (
            <div key={s.id} className="rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{s.name}</p>
                <StatusBadge status={s.status} />
              </div>
              <p className="text-sm text-muted-foreground">
                {fmtDate(s.start_date)} – {fmtDate(s.end_date)}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}
