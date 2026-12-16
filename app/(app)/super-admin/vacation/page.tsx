"use client";

import { useState } from "react";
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
import { RequirePermission } from "@/components/layout/app-shell";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui-store";
import { COUNTRIES, countryIdOf } from "@/lib/data/geography";
import { moneyOf, setVacationCountry, vacationCountryIds, vacationSchools } from "@/lib/vacation";
import { fmtDate } from "@/lib/helpers";
import type { Country, School } from "@/lib/types";

/**
 * Platform view of Vacation Classes (spec section 49.1). It runs per country
 * (section 49.1.0): the Super Admin turns it on where the platform sells it,
 * and each such country has its own vacation workspace.
 */
export default function SuperAdminVacationPage() {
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
      toast.success(`Vacation Classes is on in ${country.name}`, { description: created ? "Its workspace is ready. Open it to add a coordinator, then set up the first batch." : "It's back on the public page and taking registrations." });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const school = workspaceOf(shown);
  return (
    <RequirePermission perm="schools.view">
      <PageHeader
        title="Vacation Classes"
        description="Paid vacation programme open to students from any school, or none. It runs per country, each with its own workspace, batches and prices."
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
        <EmptyState icon={Sun} title="No vacation workspace yet" description="Turn Vacation Classes on in a country to create its workspace." className="mt-6" />
      ) : (
        <Workspace school={school} running={on.includes(shown)} enter={enter} onLanding={() => pickLanding(shown)} />
      )}

      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(o) => !o && setTurningOff(null)}
        title={`Turn off Vacation Classes in ${turningOff?.name ?? ""}?`}
        description="It leaves the public page and stops taking registrations. Students who already paid keep their classes until the batch ends. The workspace and its records stay, and you can turn it back on at any time."
        confirmLabel="Turn off"
        destructive
        onConfirm={() => {
          if (!turningOff) return;
          setVacationCountry(turningOff.id, false);
          toast.success(`Vacation Classes is off in ${turningOff.name}`);
          setTurningOff(null);
        }}
      />
    </RequirePermission>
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
          <LogIn /> Open workspace
        </Button>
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
          <CardDescription>Set up new batches from the workspace&apos;s Batches page.</CardDescription>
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
