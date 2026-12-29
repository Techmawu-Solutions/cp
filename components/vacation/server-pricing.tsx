"use client";

import { useState } from "react";
import Link from "next/link";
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
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { NoBatch } from "@/components/vacation/no-batch";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ApiError } from "@/lib/api/client";
import { useServerVacationPricing, type VacationBundleRow, type VacationPricingPage } from "@/lib/api/vacation-pricing";
import { useScope } from "@/lib/session";
import { fmtMoney } from "@/lib/vacation";
import { MAX_MARKUP, charged, chargedMajor, type BundlePlan } from "@/lib/vacation-rules";
import { BundlePlansCard, BundleSubjectsCard, PriceByCard } from "@/components/vacation/bundle-plans";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";

const major = (minor: number) => minor / 100;
const minor = (amount: number) => Math.round(amount * 100);

/** Subject fees and bundles for the selected vacation session, on the server (spec section 49.1.3). */
export function ServerPricing() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const { query, savePrice, createBundle, updateBundle, deleteBundle, saveRules, saveMarkup, saveBundlePlan, savePriceBy } = useServerVacationPricing(schoolId, sessionId);
  const state = loadState(true, query);
  const [editing, setEditing] = useState<VacationBundleRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<VacationBundleRow | null>(null);
  const [search, setSearch] = useState("");
  // Prices by the number of subjects are being entered, and used once they are saved.
  const [starting, setStarting] = useState(false);
  const loaded = query.data;
  const byNumber = loaded?.price_by === "bundle";
  // A paid subject without a fee isn't on offer while the batch charges by subject (spec section 49.1.3).
  const page = loaded && { ...loaded, prices: loaded.prices.filter((p) => byNumber || p.free || p.fee_minor > 0) };
  const money = (n: number) => fmtMoney(n, page?.currency ?? "GHS");

  if (schoolId && !sessionId) return <NoBatch />;
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!page) return <PageLoading state={state} />;
  const markup = page.markup_percent;
  const shownSubjects = page.subjects.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()));

  const setFee = async (subjectId: string, name: string, fee: number) => {
    try {
      await savePrice.mutateAsync({ subjectId, body: { fee_minor: minor(fee) } });
      toast.success(`${name}: ${money(fee)}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The fee couldn't be saved.");
    }
  };
  const setCompulsory = async (subjectId: string, name: string, on: boolean) => {
    const p = page.prices.find((x) => x.subject_id === subjectId);
    if (!p) return;
    try {
      await savePrice.mutateAsync({ subjectId, body: { fee_minor: p.fee_minor, compulsory: on } });
      toast.success(on ? `${name} is now compulsory` : `${name} is now optional`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The fee couldn't be saved.");
    }
  };
  const toggleClass = async (subjectId: string, classId: string, on: boolean) => {
    const p = page.prices.find((x) => x.subject_id === subjectId);
    if (!p) return;
    const class_ids = on ? [...p.class_ids, classId] : p.class_ids.filter((c) => c !== classId);
    try {
      await savePrice.mutateAsync({ subjectId, body: { fee_minor: p.fee_minor, class_ids } });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The fee couldn't be saved.");
    }
  };

  const attempt = async (work: () => Promise<unknown>, done: string, failed: string) => {
    try {
      await work();
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : failed);
      return false;
    }
  };
  const plans: BundlePlan[] = page.bundle_plans.map((p) => ({ classId: p.class_id, extra: major(p.extra_minor), sizes: p.sizes.map((s) => ({ subjects: s.subjects, price: major(s.price_minor) })) }));
  const priceBy = (by: "subject" | "bundle") => attempt(() => savePriceBy.mutateAsync(by), by === "bundle" ? "Students now pay by the number of subjects" : "Students now pay by subject", "The change couldn't be saved.");

  return (
    <>
      <SessionBanner />
      <PageHeader title="Bundles & Pricing" description={"What students pay. Subjects come from the catalogue — add more on the Subjects page."} breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Bundles & Pricing" }]} />

      <PriceByCard
        priceBy={byNumber ? "bundle" : "subject"}
        ready={plans.some((p) => p.classId === null)}
        editable={editable}
        pending={savePriceBy.isPending}
        onChange={(by) => (by === "bundle" && !plans.some((p) => p.classId === null) ? setStarting(true) : void priceBy(by))}
      />
      {(byNumber || starting) && (
        <BundlePlansCard
          plans={plans}
          classes={page.classes}
          currency={page.currency}
          percent={markup}
          money={money}
          editable={editable}
          pending={saveBundlePlan.isPending || savePriceBy.isPending}
          firstTime={!byNumber}
          onSave={async (plan) => {
            const saved = await attempt(() => saveBundlePlan.mutateAsync({ class_id: plan.classId, extra_minor: minor(plan.extra), sizes: plan.sizes.map((s) => ({ subjects: s.subjects, price_minor: minor(s.price) })) }), "Bundle prices saved", "The bundle prices couldn't be saved.");
            if (saved && !byNumber && (await priceBy("bundle"))) setStarting(false);
          }}
          onRemove={async (classId) => void (await attempt(() => saveBundlePlan.mutateAsync({ class_id: classId, sizes: [] }), "This year group now uses the prices for all year groups", "The bundle prices couldn't be saved."))}
        />
      )}

      <RulesCard
        key={page.min_subjects}
        min={page.min_subjects}
        offered={page.prices.length}
        compulsory={page.prices.filter((p) => p.compulsory).length}
        editable={editable}
        pending={saveRules.isPending}
        onSave={async (n) => {
          try {
            await saveRules.mutateAsync(n);
            toast.success(`Students now take at least ${n} ${n === 1 ? "subject" : "subjects"}`);
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The minimum couldn't be saved.");
          }
        }}
      />

      <MarkupCard
        key={`markup-${markup}`}
        percent={markup}
        money={money}
        editable={editable}
        pending={saveMarkup.isPending}
        onSave={async (n) => {
          try {
            await saveMarkup.mutateAsync(n);
            toast.success(n === 0 ? "Markup removed" : `Markup set to ${n}%`);
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "The markup couldn't be saved.");
          }
        }}
      />

      {byNumber ? (
        <BundleSubjectsCard
          subjects={page.subjects.map((s) => {
            const p = page.prices.find((x) => x.subject_id === s.id);
            return { id: s.id, name: s.name, price: p && { free: p.free, surcharge: major(p.surcharge_minor), compulsory: p.compulsory, classIds: p.class_ids } };
          })}
          classes={page.classes}
          currency={page.currency}
          percent={markup}
          money={money}
          editable={editable}
          onSave={(s, patch) =>
            void attempt(
              () => savePrice.mutateAsync({ subjectId: s.id, body: { free: patch.free, surcharge_minor: patch.surcharge === undefined ? undefined : minor(patch.surcharge), compulsory: patch.compulsory, class_ids: patch.classIds } }),
              `${s.name} saved`,
              "The subject couldn't be saved.",
            )
          }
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
                    <th className="px-4 py-2 text-left font-medium">{`Fee (${page.currency})`}</th>
                    <th className="px-2 py-2 text-center font-medium">Compulsory</th>
                    {page.classes.map((c) => (
                      <th key={c.id} className="px-2 py-2 text-center font-medium">
                        {c.level}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownSubjects.length === 0 && (
                    <tr>
                      <td colSpan={page.classes.length + 3} className="px-4 py-6 text-center text-muted-foreground">
                        {page.subjects.length ? "No subject matches your search." : "No subjects yet. Add them on the Subjects page."}
                      </td>
                    </tr>
                  )}
                  {shownSubjects.map((s) => {
                    const p = page.prices.find((x) => x.subject_id === s.id);
                    return (
                      <tr key={s.id} className="border-t">
                        <td className="px-4 py-2 font-medium" data-no-translate>
                          {s.name}
                        </td>
                        <td className="px-4 py-2">
                          <Input
                            key={`${s.id}-${p?.fee_minor ?? ""}`}
                            type="number"
                            min={0}
                            className="h-8 w-28"
                            disabled={!editable}
                            defaultValue={p ? major(p.fee_minor) : ""}
                            placeholder="Not offered"
                            onBlur={(e) => e.target.value && Number(e.target.value) !== (p ? major(p.fee_minor) : undefined) && void setFee(s.id, s.name, Number(e.target.value))}
                          />
                          <StudentsPay fee={p && major(p.fee_minor)} percent={markup} money={money} />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Switch disabled={!editable || !p} checked={!!p?.compulsory} onCheckedChange={(on) => void setCompulsory(s.id, s.name, on)} aria-label={`${s.name} is compulsory`} />
                        </td>
                        {page.classes.map((c) => (
                          <td key={c.id} className="px-2 py-2 text-center">
                            <Checkbox disabled={!editable || !p} checked={!!p?.class_ids.includes(c.id)} onCheckedChange={(on) => void toggleClass(s.id, c.id, !!on)} aria-label={`${s.name} for ${c.name}`} />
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
            {editable && (
              <Button onClick={() => setEditing("new")}>
                <Plus /> New bundle
              </Button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {page.bundles.map((b) => {
              return (
                <Card key={b.id} className={b.active ? "" : "opacity-60"}>
                  <CardContent className="space-y-2">
                    <div className="flex items-start gap-2">
                      <p className="flex-1 font-semibold" data-no-translate>
                        {b.name}
                      </p>
                      {b.featured && <Star className="size-4 fill-primary/60 text-primary/60" />}
                      {!b.active && <Badge variant="outline">Hidden</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">{b.class_ids.length ? b.class_ids.map((id) => page.classes.find((c) => c.id === id)?.name).join(", ") : "All year groups"}</p>
                    <p className="text-sm" data-no-translate>
                      {b.subject_ids.map((id) => page.subjects.find((s) => s.id === id)?.name).join(" · ")}
                    </p>
                    <div className="flex items-end justify-between border-t pt-2">
                      <span>
                        <span className="text-xl font-bold">{money(major(b.subject_ids.every((id) => page.prices.some((p) => p.subject_id === id)) ? b.subject_ids.reduce((t, id) => t + charged(page.prices.find((p) => p.subject_id === id)!.fee_minor, markup), 0) : charged(b.price_minor, markup)))}</span>
                      </span>
                      {editable && (
                        <span className="flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setEditing(b)}>
                            <Pencil /> Edit
                          </Button>
                          <Button size="sm" variant="outline" className="text-destructive" disabled={deleteBundle.isPending} onClick={() => setDeleting(b)}>
                            <Trash2 /> Delete
                          </Button>
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
      <DeleteBundleDialog name={deleting?.name} onClose={() => setDeleting(null)} onDelete={() => deleting && void attempt(() => deleteBundle.mutateAsync(deleting.id), "Bundle deleted", "The bundle couldn't be deleted.")} />
      <BundleDialog
        value={editing}
        page={page}
        money={money}
        pending={createBundle.isPending || updateBundle.isPending}
        onSave={async (body, id) => {
          if (id) await updateBundle.mutateAsync({ id, body });
          else await createBundle.mutateAsync(body);
        }}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

/** Asks before a bundle is deleted for good (spec section 49.1.3). */
export function DeleteBundleDialog({ name, onClose, onDelete }: { name: string | undefined; onClose: () => void; onDelete: () => void }) {
  return (
    <ConfirmDialog
      open={name !== undefined}
      onOpenChange={(o) => !o && onClose()}
      title="Delete this bundle?"
      description={
        <>
          <span className="block font-medium text-foreground" data-no-translate>
            {name}
          </span>
          <span className="block">Students can&apos;t choose it any more. Those who already registered with it keep it. This can&apos;t be undone.</span>
        </>
      }
      confirmLabel="Delete"
      destructive
      onConfirm={onDelete}
    />
  );
}

/** The fewest subjects a registration needs before it can be paid for (spec section 49.1.3). */
export function RulesCard({ min, offered, compulsory, editable, pending, onSave }: { min: number; offered: number; compulsory: number; editable: boolean; pending: boolean; onSave: (n: number) => Promise<void> }) {
  const [value, setValue] = useState(String(min));
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= 20 && (offered === 0 || n <= offered);
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Registration rules</CardTitle>
        <CardDescription>
          {compulsory > 0 ? `${compulsory} compulsory ${compulsory === 1 ? "subject is" : "subjects are"} added to every registration they're offered to. ` : "No subject is compulsory yet. "}
          Students can&apos;t go on to payment with fewer subjects than the minimum, compulsory ones included.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <Field label="Fewest subjects a student takes" htmlFor="min-subjects" hint={offered > 0 ? `Up to ${Math.min(20, offered)}: ${offered} ${offered === 1 ? "subject is" : "subjects are"} on offer.` : undefined} error={value !== "" && !valid ? "Enter a whole number the subjects on offer can reach." : undefined}>
          <Input id="min-subjects" type="number" min={1} max={20} className="w-28" disabled={!editable} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        {editable && (
          <Button variant="outline" disabled={!valid || n === min || pending} onClick={() => void onSave(n)}>
            Save minimum
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** A percentage on top of every subject fee, for example to cover the payment company's charges (spec section 49.1.3). */
export function MarkupCard({ percent, money, editable, pending, onSave }: { percent: number; money: (n: number) => string; editable: boolean; pending: boolean; onSave: (percent: number) => Promise<void> }) {
  const [value, setValue] = useState(String(percent));
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= MAX_MARKUP;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Markup</CardTitle>
        <CardDescription>A percentage added to every subject fee, bundles included. Families see and pay the fee with the markup. It applies to new registrations.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <Field label="Markup (%)" htmlFor="markup-percent" hint={valid ? `A fee of ${money(100)} becomes ${money(chargedMajor(100, n))}` : undefined} error={value !== "" && !valid ? "Enter a markup from 0 to 100%." : undefined}>
          <Input id="markup-percent" type="number" min={0} max={MAX_MARKUP} step="0.01" className="w-28" disabled={!editable} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        {editable && (
          <Button variant="outline" disabled={!valid || n === percent || pending} onClick={() => void onSave(Math.round(n * 100) / 100)}>
            Save markup
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** Under a fee while there is a markup: what a family pays for it. */
export function StudentsPay({ fee, percent, money }: { fee: number | undefined; percent: number; money: (n: number) => string }) {
  if (percent === 0 || !fee) return null;
  return <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{`Students pay ${money(chargedMajor(fee, percent))}`}</p>;
}

function BundleDialog({
  value,
  page,
  money,
  pending,
  onSave,
  onClose,
}: {
  value: VacationBundleRow | "new" | null;
  page: VacationPricingPage;
  money: (n: number) => string;
  pending: boolean;
  onSave: (body: { name: string; description: string; class_ids: string[]; subject_ids: string[]; active: boolean; featured: boolean }, id?: string) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({ name: "", description: "", classIds: [] as string[], subjectIds: [] as string[], active: true, featured: false });
  const [loaded, setLoaded] = useState<string | null>(null);
  const key = value === "new" ? "new" : value?.id ?? null;
  if (key !== loaded) {
    setLoaded(key);
    setDraft(
      value && value !== "new"
        ? { name: value.name, description: value.description, classIds: value.class_ids, subjectIds: value.subject_ids, active: value.active, featured: value.featured }
        : { name: "", description: "", classIds: [], subjectIds: [], active: true, featured: false },
    );
  }
  // The price is the sum of the subjects' fees (spec section 49.1.3), so only subjects with a fee can go in. Shown with the markup, as families pay them.
  const feeOf = (id: string) => {
    const fee = page.prices.find((p) => p.subject_id === id)?.fee_minor;
    return fee === undefined ? undefined : charged(fee, page.markup_percent);
  };
  const full = draft.subjectIds.reduce((t, id) => t + major(feeOf(id) ?? 0), 0);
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
            {page.classes.length === 0 && <NoneYet what="levels" href="/school/classes" page="Classes" />}
            <div className="grid grid-cols-2 gap-1.5">
              {page.classes.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.classIds.includes(c.id)} onCheckedChange={(on) => toggle("classIds", c.id, !!on)} /> <span data-no-translate>{c.name}</span>
                </label>
              ))}
            </div>
          </Field>
          <Field label="Subjects (at least 2)" required hint={page.subjects.length > 0 ? "Tick the subjects in the bundle. A subject needs a fee first." : undefined}>
            {page.subjects.length < 2 && <NoneYet what="subjects" href="/school/subjects" page="Subjects" />}
            <div className="grid grid-cols-2 gap-1.5">
              {page.subjects.map((s) => {
                const fee = feeOf(s.id);
                const ticked = draft.subjectIds.includes(s.id);
                return (
                  <label key={s.id} className={cn("flex items-center gap-2 text-sm", fee === undefined && !ticked && "text-muted-foreground")}>
                    <Checkbox checked={ticked} disabled={fee === undefined && !ticked} onCheckedChange={(on) => toggle("subjectIds", s.id, !!on)} /> <span data-no-translate>{s.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">{fee === undefined ? "No fee yet" : money(major(fee))}</span>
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
            disabled={!valid || pending}
            onClick={() => {
              void (async () => {
                try {
                  await onSave(
                    {
                      name: draft.name.trim(),
                      description: draft.description,
                      class_ids: draft.classIds,
                      subject_ids: draft.subjectIds,
                      active: draft.active,
                      featured: draft.featured,
                    },
                    value && value !== "new" ? value.id : undefined,
                  );
                  toast.success("Bundle saved");
                  onClose();
                } catch (e) {
                  toast.error(e instanceof ApiError ? e.message : "The bundle couldn't be saved.");
                }
              })();
            }}
          >
            Save bundle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Said where a bundle's choices would be: the Vacation Classes have none yet, and where to add them. */
function NoneYet({ what, href, page }: { what: "levels" | "subjects"; href: string; page: string }) {
  return (
    <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
      {what === "subjects" ? "A bundle needs at least two subjects, and the Vacation Classes don't have that many yet." : "The Vacation Classes have no year groups yet."}{" "}
      <Link href={href} className="font-medium text-primary underline underline-offset-2">
        {page === "Subjects" ? "Add subjects on the Subjects page" : "Add year groups on the Classes page"}
      </Link>
      .
    </p>
  );
}
