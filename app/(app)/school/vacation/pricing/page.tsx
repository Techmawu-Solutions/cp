"use client";

import { firstClasses } from "@/lib/vacation-overflow";
import { useState } from "react";
import { Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { DeleteBundleDialog, MarkupCard, RulesCard, ServerPricing, StudentsPay } from "@/components/vacation/server-pricing";
import { chargedMajor } from "@/lib/vacation-rules";
import { usesApi } from "@/lib/api/mode";
import { useSchoolData } from "@/lib/queries";
import { useStore } from "@/lib/store";
import { offeredPrices, quote, useVacationMoney } from "@/lib/vacation";
import { BundlePlansCard, BundleSubjectsCard, PriceByCard } from "@/components/vacation/bundle-plans";
import { uid } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import type { VacationBatch, VacationBundle } from "@/lib/types";

/** Subject fees and bundles for the selected vacation session (spec section 49.1.3). */
export default function VacationPricingPage() {
  return (
    <VacationGuard>
      {usesApi("school") ? <ServerPricing /> : <Pricing />}
    </VacationGuard>
  );
}

function Pricing() {
  const money = useVacationMoney();
  const d = useSchoolData();
  const classes = firstClasses(d.classes);
  const all = useStore((s) => s.vacationPrices).filter((p) => p.sessionId === d.sessionId);
  const bundles = useStore((s) => s.vacationBundles).filter((b) => b.sessionId === d.sessionId && !b.deletedAt);
  const db = useStore();
  const session = db.academicSessions.find((x) => x.id === d.sessionId);
  const byNumber = session?.batch?.priceBy === "bundle";
  const plans = session?.batch?.bundlePlans ?? [];
  const prices = offeredPrices(all, byNumber);
  // Prices by the number of subjects are being entered, and used once they are saved.
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState<VacationBundle | "new" | null>(null);
  const [deleting, setDeleting] = useState<VacationBundle | null>(null);
  const [search, setSearch] = useState("");
  const shownSubjects = d.subjects.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()));

  const setFee = (subjectId: string, fee: number) => {
    const st = useStore.getState();
    const p = all.find((x) => x.subjectId === subjectId);
    if (p) st.update("vacationPrices", p.id, { fee, free: fee === 0 });
    else st.insert("vacationPrices", { id: uid("vp"), sessionId: d.sessionId!, subjectId, fee, classIds: classes.map((c) => c.id) });
    reprice(subjectId);
  };
  const markup = session?.batch?.markupPercent ?? 0;
  const setCompulsory = (subjectId: string, name: string, on: boolean) => {
    const p = prices.find((x) => x.subjectId === subjectId);
    if (!p) return;
    useStore.getState().update("vacationPrices", p.id, { compulsory: on });
    toast.success(on ? `${name} is now compulsory` : `${name} is now optional`);
  };
  /** A bundle costs the sum of its subjects' fees, so a new fee reprices the bundles that have the subject. */
  const reprice = (subjectId: string) => {
    const st = useStore.getState();
    for (const b of st.vacationBundles.filter((x) => x.sessionId === d.sessionId && x.subjectIds.includes(subjectId))) {
      st.update("vacationBundles", b.id, { price: quote(useStore.getState(), { bundleId: b.id, subjectIds: [] }).total });
    }
  };
  const toggleClass = (subjectId: string, classId: string, on: boolean) => {
    const p = prices.find((x) => x.subjectId === subjectId);
    if (!p) return;
    useStore.getState().update("vacationPrices", p.id, { classIds: on ? [...p.classIds, classId] : p.classIds.filter((c) => c !== classId) });
  };

  const saveBatch = (patch: Partial<VacationBatch>, action: string) => {
    if (!session) return;
    const st = useStore.getState();
    const now = st.academicSessions.find((x) => x.id === session.id)?.batch;
    st.update("academicSessions", session.id, { batch: { number: 1, ...now, ...patch } });
    st.audit({ schoolId: d.schoolId, action, target: session.name, category: "academic" });
  };
  const priceBy = (by: "subject" | "bundle") => {
    saveBatch({ priceBy: by }, "Vacation pricing changed");
    // A fee of 0 meant free; from here it is said on the subject itself.
    if (by === "bundle") for (const p of all.filter((x) => x.free === undefined)) useStore.getState().update("vacationPrices", p.id, { free: p.fee === 0 });
    toast.success(by === "bundle" ? "Students now pay by the number of subjects" : "Students now pay by subject");
  };

  return (
    <>
      <PageHeader title="Bundles & Pricing" description={"What students pay. Subjects come from the catalogue — add more on the Subjects page."} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Bundles & Pricing" }]} />

      <PriceByCard priceBy={byNumber ? "bundle" : "subject"} ready={plans.length > 0} editable pending={false} onChange={(by) => (by === "bundle" && plans.length === 0 ? setStarting(true) : priceBy(by))} />
      {(byNumber || starting) && (
        <BundlePlansCard
          plans={plans}
          classes={classes}
          currency={money.currency}
          percent={markup}
          money={money}
          editable
          pending={false}
          firstTime={!byNumber}
          onSave={async (plan) => {
            saveBatch({ bundlePlans: [...plans.filter((p) => p.classId !== plan.classId), plan] }, "Vacation bundle prices set");
            toast.success("Bundle prices saved");
            if (byNumber) return;
            priceBy("bundle");
            setStarting(false);
          }}
          onRemove={async (classId) => {
            saveBatch({ bundlePlans: plans.filter((p) => p.classId !== classId) }, "Vacation bundle prices set");
            toast.success("This year group now uses the prices for all year groups");
          }}
        />
      )}

      <RulesCard
        key={session?.batch?.minSubjects ?? 1}
        min={session?.batch?.minSubjects ?? 1}
        offered={prices.length}
        compulsory={prices.filter((p) => p.compulsory).length}
        editable
        pending={false}
        onSave={async (n) => {
          if (!session) return;
          const st = useStore.getState();
          st.update("academicSessions", session.id, { batch: { number: 1, ...session.batch, minSubjects: n } });
          st.audit({ schoolId: d.schoolId, action: "Vacation minimum subjects set", target: `${session.name}: ${n}`, category: "academic" });
          toast.success(`Students now take at least ${n} ${n === 1 ? "subject" : "subjects"}`);
        }}
      />

      <MarkupCard
        key={`markup-${markup}`}
        percent={markup}
        money={money}
        editable
        pending={false}
        onSave={async (n) => {
          if (!session) return;
          const st = useStore.getState();
          st.update("academicSessions", session.id, { batch: { number: 1, ...session.batch, markupPercent: n } });
          st.audit({ schoolId: d.schoolId, action: "Vacation markup set", target: `${session.name}: ${n}%`, category: "academic" });
          toast.success(n === 0 ? "Markup removed" : `Markup set to ${n}%`);
        }}
      />

      {byNumber ? (
        <BundleSubjectsCard
          subjects={d.subjects.map((s) => {
            const p = prices.find((x) => x.subjectId === s.id);
            return { id: s.id, name: s.name, price: p && { free: !!p.free, surcharge: p.surcharge ?? 0, compulsory: !!p.compulsory, classIds: p.classIds } };
          })}
          classes={classes}
          currency={money.currency}
          percent={markup}
          money={money}
          editable
          onSave={(s, patch) => {
            const st = useStore.getState();
            const p = all.find((x) => x.subjectId === s.id);
            const costs = patch.free ? { ...patch, fee: 0, surcharge: 0 } : patch;
            if (p) st.update("vacationPrices", p.id, costs);
            else st.insert("vacationPrices", { id: uid("vp"), sessionId: d.sessionId!, subjectId: s.id, fee: 0, free: false, classIds: classes.map((c) => c.id), ...costs });
            toast.success(`${s.name} saved`);
          }}
        />
      ) : (
        <>
          <Card className="mb-4">
            <CardHeader>
              <CardTitle>Subject fees</CardTitle>
              <CardDescription>Fee per subject and the year groups it&apos;s offered to. A compulsory subject is in every registration for those year groups, bundles included. Changes apply to new registrations.</CardDescription>
              <div className="relative mt-2 max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subjects" aria-label="Search subjects" className="pl-8" />
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Subject</th>
                    <th className="px-4 py-2 text-left font-medium">{`Fee (${money.currency})`}</th>
                    <th className="px-2 py-2 text-center font-medium">Compulsory</th>
                    {classes.map((c) => (
                      <th key={c.id} className="px-2 py-2 text-center font-medium">
                        {c.level}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownSubjects.length === 0 && (
                    <tr>
                      <td colSpan={classes.length + 3} className="px-4 py-6 text-center text-muted-foreground">
                        {d.subjects.length ? "No subject matches your search." : "No subjects yet. Add them on the Subjects page."}
                      </td>
                    </tr>
                  )}
                  {shownSubjects.map((s) => {
                    const p = prices.find((x) => x.subjectId === s.id);
                    return (
                      <tr key={s.id} className="border-t">
                        <td className="px-4 py-2 font-medium">{s.name}</td>
                        <td className="px-4 py-2">
                          <Input type="number" min={0} className="h-8 w-28" defaultValue={p?.fee ?? ""} placeholder="Not offered" onBlur={(e) => e.target.value && Number(e.target.value) !== p?.fee && (setFee(s.id, Number(e.target.value)), toast.success(`${s.name}: ${money(Number(e.target.value))}`))} />
                          <StudentsPay fee={p?.fee} percent={markup} money={money} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Switch disabled={!p} checked={!!p?.compulsory} onCheckedChange={(on) => setCompulsory(s.id, s.name, on)} aria-label={`${s.name} is compulsory`} />
                        </td>
                        {classes.map((c) => (
                          <td key={c.id} className="px-2 py-2 text-center">
                            <Checkbox disabled={!p} checked={!!p?.classIds.includes(c.id)} onCheckedChange={(on) => toggleClass(s.id, c.id, !!on)} aria-label={`${s.name} for ${c.name}`} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Bundles</h2>
            <Button onClick={() => setEditing("new")}>
              <Plus /> New bundle
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {bundles.map((b) => {
              const q = quote(db, { bundleId: b.id, subjectIds: [] });
              return (
                <Card key={b.id} className={b.active ? "" : "opacity-60"}>
                  <CardContent className="space-y-2">
                    <div className="flex items-start gap-2">
                      <p className="flex-1 font-semibold">{b.name}</p>
                      {b.featured && <Star className="size-4 fill-primary/60 text-primary/60" />}
                      {!b.active && <Badge variant="outline">Hidden</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">{b.classIds.length ? b.classIds.map((id) => d.byId.class.get(id)?.name).join(", ") : "All year groups"}</p>
                    <p className="text-sm">{b.subjectIds.map((id) => d.byId.subject.get(id)?.name).join(" · ")}</p>
                    <div className="flex items-end justify-between border-t pt-2">
                      <span>
                        <span className="text-xl font-bold">{money(q.total)}</span>
                      </span>
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditing(b)}>
                          <Pencil /> Edit
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDeleting(b)}>
                          <Trash2 /> Delete
                        </Button>
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
      <DeleteBundleDialog
        name={deleting?.name}
        onClose={() => setDeleting(null)}
        onDelete={() => {
          if (!deleting) return;
          const st = useStore.getState();
          st.update("vacationBundles", deleting.id, { deletedAt: new Date().toISOString() });
          st.audit({ schoolId: d.schoolId, action: "Vacation bundle deleted", target: deleting.name, category: "academic" });
          toast.success("Bundle deleted");
        }}
      />
      <BundleDialog value={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function BundleDialog({ value, onClose }: { value: VacationBundle | "new" | null; onClose: () => void }) {
  const money = useVacationMoney();
  const d = useSchoolData();
  const db = useStore();
  const [draft, setDraft] = useState<Omit<VacationBundle, "id" | "sessionId">>({ name: "", description: "", classIds: [], subjectIds: [], price: 0, active: true, featured: false });
  const [loaded, setLoaded] = useState<string | null>(null);
  const key = value === "new" ? "new" : value?.id ?? null;
  if (key !== loaded) {
    setLoaded(key);
    setDraft(value && value !== "new" ? { name: value.name, description: value.description, classIds: value.classIds, subjectIds: value.subjectIds, price: value.price, active: value.active, featured: value.featured } : { name: "", description: "", classIds: [], subjectIds: [], price: 0, active: true, featured: false });
  }
  // The price is the sum of the subjects' fees (spec section 49.1.3), so only subjects with a fee can go in.
  const markup = db.academicSessions.find((x) => x.id === d.sessionId)?.batch?.markupPercent ?? 0;
  const feeOf = (id: string) => {
    const fee = offeredPrices(db.vacationPrices, false).find((p) => p.sessionId === d.sessionId && p.subjectId === id)?.fee;
    return fee === undefined ? undefined : chargedMajor(fee, markup);
  };
  const full = draft.subjectIds.reduce((t, id) => t + (feeOf(id) ?? 0), 0);
  const toggle = (k: "classIds" | "subjectIds", id: string, on: boolean) => setDraft({ ...draft, [k]: on ? [...draft[k], id] : draft[k].filter((x) => x !== id) });
  const valid = draft.name.trim().length >= 3 && draft.subjectIds.length >= 2 && draft.subjectIds.every((id) => feeOf(id) !== undefined);

  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{value === "new" ? "New bundle" : "Edit bundle"}</DialogTitle>
          <DialogDescription>A set of subjects chosen together. It costs what its subjects cost together.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1">
          <Field label="Name" required>
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. WASSCE Science Bundle" />
          </Field>
          <Field label="Description">
            <Textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          <Field label="Year groups" hint="None ticked = available to every year group">
            <div className="grid grid-cols-2 gap-1.5">
              {firstClasses(d.classes).map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.classIds.includes(c.id)} onCheckedChange={(on) => toggle("classIds", c.id, !!on)} /> {c.name}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Subjects (at least 2)" required hint="Tick the subjects in the bundle. A subject needs a fee first.">
            <div className="grid grid-cols-2 gap-1.5">
              {d.subjects.map((s) => {
                const fee = feeOf(s.id);
                const ticked = draft.subjectIds.includes(s.id);
                return (
                  <label key={s.id} className={cn("flex items-center gap-2 text-sm", fee === undefined && !ticked && "text-muted-foreground")}>
                    <Checkbox checked={ticked} disabled={fee === undefined && !ticked} onCheckedChange={(on) => toggle("subjectIds", s.id, !!on)} /> {s.name}
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">{fee === undefined ? "No fee yet" : money(fee)}</span>
                  </label>
                );
              })}
            </div>
          </Field>
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Bundle price: </span>
            <span className="font-semibold">{money(full)}</span>
            <span className="block text-xs text-muted-foreground">The sum of the subjects&apos; fees. It changes when one of their fees changes.</span>
          </div>
          <label className="flex items-center justify-between text-sm">
            Show on the landing page
            <Switch checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} />
          </label>
          <label className="flex items-center justify-between text-sm">
            Mark as popular
            <Switch checked={draft.featured} onCheckedChange={(v) => setDraft({ ...draft, featured: v })} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              const st = useStore.getState();
              const payload = { ...draft, name: draft.name.trim(), price: full };
              if (value === "new") st.insert("vacationBundles", { id: uid("vb"), sessionId: d.sessionId!, ...payload });
              else if (value) st.update("vacationBundles", value.id, payload);
              st.audit({ schoolId: d.schoolId, action: value === "new" ? "Vacation bundle created" : "Vacation bundle updated", target: `${payload.name} · ${money(payload.price)}`, category: "academic" });
              toast.success("Bundle saved");
              onClose();
            }}
          >
            Save bundle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
