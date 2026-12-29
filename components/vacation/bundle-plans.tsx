"use client";

import { useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field } from "@/components/forms/field";
import { cn } from "@/lib/utils";
import { chargedMajor, type BundlePlan } from "@/lib/vacation-rules";

/**
 * The coordinator's side of prices by the number of subjects (spec section
 * 49.1.3), the same in demo mode and on the server. Amounts are in whole
 * currency and without the markup.
 */

const MOST_SIZES = 10;
const MOST_SUBJECTS = 20;

/** A fee for each subject, or a price for a number of them. */
export function PriceByCard({ priceBy, ready, editable, pending, onChange }: { priceBy: "subject" | "bundle"; /** There are bundle prices for all year groups, so it can be switched on. */ ready: boolean; editable: boolean; pending: boolean; onChange: (by: "subject" | "bundle") => void }) {
  const [asking, setAsking] = useState<"subject" | "bundle" | null>(null);
  const options = [
    { by: "subject", title: "By subject", text: "Each subject has its own fee. You can also make bundles of set subjects." },
    { by: "bundle", title: "By number of subjects", text: "One price for 2, 3 or 4 subjects of the student's choice. Free subjects don't count." },
  ] as const;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>How students pay</CardTitle>
        <CardDescription>It applies to new registrations in this batch. Students already registered keep what they paid.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How students pay">
        {options.map((o) => (
          <button
            key={o.by}
            type="button"
            role="radio"
            aria-checked={priceBy === o.by}
            disabled={!editable || pending}
            onClick={() => priceBy !== o.by && (o.by === "bundle" && !ready ? onChange("bundle") : setAsking(o.by))}
            className={cn("rounded-xl border p-4 text-left transition-colors hover:border-primary/60 disabled:opacity-60", priceBy === o.by && "border-primary bg-primary/5 ring-2 ring-primary/30")}
          >
            <span className="block font-semibold">{o.title}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{o.text}</span>
          </button>
        ))}
      </CardContent>
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking === "bundle" ? "Price by number of subjects?" : "Price by subject?"}
        description={asking === "bundle" ? "New registrations pay your bundle prices from now on. Bundles of set subjects are hidden." : "New registrations pay each subject's own fee from now on. A paid subject without a fee is not offered until you enter one."}
        confirmLabel="Change"
        onConfirm={() => asking && onChange(asking)}
      />
    </Card>
  );
}

/** The prices for 2, 3, 4… subjects: for all year groups, and for each that needs its own. */
export function BundlePlansCard({
  plans,
  classes,
  currency,
  percent,
  money,
  editable,
  pending,
  firstTime,
  onSave,
  onRemove,
}: {
  plans: BundlePlan[];
  classes: { id: string; name: string }[];
  currency: string;
  percent: number;
  money: (n: number) => string;
  editable: boolean;
  pending: boolean;
  /** Not switched on yet: saving switches it on. */
  firstTime: boolean;
  onSave: (plan: BundlePlan) => Promise<void>;
  onRemove: (classId: string) => Promise<void>;
}) {
  const [at, setAt] = useState("all");
  const [own, setOwn] = useState(false);
  const classId = at === "all" ? null : at;
  const everyone = plans.find((p) => p.classId === null);
  const saved = plans.find((p) => p.classId === classId);
  const choices = [{ value: "all", label: "All year groups" }, ...classes.map((c) => ({ value: c.id, label: plans.some((p) => p.classId === c.id) ? `${c.name} (own prices)` : c.name }))];
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Bundle prices</CardTitle>
        <CardDescription>The price for a number of subjects. A student who ticks fewer pays for the smallest bundle that fits.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {everyone && (
          <Field label="Prices for" htmlFor="plan-for" className="max-w-xs">
            <AppSelect id="plan-for" value={at} onChange={(v) => (setAt(v), setOwn(false))} options={choices} />
          </Field>
        )}
        {classId !== null && !saved && !own ? (
          <div className="space-y-3 rounded-lg border border-dashed p-4 text-sm">
            <p className="text-muted-foreground">This year group uses the prices for all year groups.</p>
            {editable && (
              <Button variant="outline" onClick={() => setOwn(true)}>
                Set its own prices
              </Button>
            )}
          </div>
        ) : (
          <PlanForm
            key={`${at}-${JSON.stringify(saved ?? null)}`}
            plan={saved ?? everyone ?? { classId, extra: 0, sizes: [] }}
            isNew={!saved}
            currency={currency}
            percent={percent}
            money={money}
            editable={editable}
            pending={pending}
            saveLabel={firstTime ? "Save and use these prices" : "Save bundle prices"}
            onSave={async (sizes, extra) => {
              await onSave({ classId, sizes, extra });
              setOwn(false);
            }}
            onRemove={classId !== null && saved ? () => onRemove(classId) : undefined}
          />
        )}
      </CardContent>
    </Card>
  );
}

type Row = { subjects: string; price: string };

function PlanForm({ plan, isNew, currency, percent, money, editable, pending, saveLabel, onSave, onRemove }: { plan: BundlePlan; isNew: boolean; currency: string; percent: number; money: (n: number) => string; editable: boolean; pending: boolean; saveLabel: string; onSave: (sizes: BundlePlan["sizes"], extra: number) => Promise<void>; onRemove?: () => Promise<void> }) {
  const start: Row[] = plan.sizes.length ? plan.sizes.map((s) => ({ subjects: String(s.subjects), price: String(s.price) })) : [2, 3, 4].map((n) => ({ subjects: String(n), price: "" }));
  const [rows, setRows] = useState(start);
  const [extra, setExtra] = useState(plan.extra ? String(plan.extra) : "");
  const sizes = rows.map((r) => ({ subjects: Number(r.subjects), price: Number(r.price) })).sort((a, b) => a.subjects - b.subjects);
  const typed = rows.every((r) => r.subjects !== "" && r.price !== "") && extra !== "";
  const problem = planProblem(sizes, Number(extra));
  const changed = isNew || JSON.stringify([rows, extra]) !== JSON.stringify([start, plan.extra ? String(plan.extra) : ""]);
  // Not refused, only said: a small bundle and an added subject would cost less than the next bundle.
  const step = Math.max(0, ...sizes.slice(1).map((s, i) => (s.price - sizes[i]!.price) / (s.subjects - sizes[i]!.subjects)));
  const cheapExtra = typed && !problem && Number(extra) < step;
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const pays = (n: string) => (percent > 0 && Number(n) > 0 ? `Students pay ${money(chargedMajor(Number(n), percent))}` : null);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-1.5 text-sm sm:gap-2">
            <Input type="number" min={1} max={MOST_SUBJECTS} className="w-14 sm:w-20" disabled={!editable} value={r.subjects} onChange={(e) => set(i, { subjects: e.target.value })} aria-label="Number of subjects" />
            <span>{r.subjects === "1" ? "subject for" : "subjects for"}</span>
            <span className="text-muted-foreground">{currency}</span>
            <Input type="number" min={0} step="0.01" className="w-20 sm:w-28" disabled={!editable} value={r.price} onChange={(e) => set(i, { price: e.target.value })} aria-label={`Price for ${r.subjects || "?"} subjects`} />
            {editable && rows.length > 1 && (
              <Button size="icon" variant="ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove this bundle" title="Remove this bundle">
                <Trash2 />
              </Button>
            )}
            {pays(r.price) && <span className="w-full text-xs text-muted-foreground tabular-nums sm:w-auto">{pays(r.price)}</span>}
          </div>
        ))}
        {editable && rows.length < MOST_SIZES && (
          <Button size="sm" variant="outline" onClick={() => setRows([...rows, { subjects: String(Math.max(0, ...sizes.map((s) => s.subjects || 0)) + 1), price: "" }])}>
            <Plus /> Add a bundle
          </Button>
        )}
      </div>
      <Field label={`Each extra subject (${currency})`} htmlFor="plan-extra" className="max-w-sm" hint={pays(extra) ?? "For subjects past the biggest bundle, and subjects added after paying once the bundle is full."}>
        <Input id="plan-extra" type="number" min={0} step="0.01" className="w-28" disabled={!editable} value={extra} onChange={(e) => setExtra(e.target.value)} />
      </Field>
      {typed && problem && <p className="text-sm text-destructive">{problem}</p>}
      {cheapExtra && <p className="text-sm text-amber-700 dark:text-amber-400">The extra price is low: a small bundle with one subject added later would cost less than the next bundle.</p>}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={!typed || !!problem || !changed || pending} onClick={() => void onSave(sizes, Number(extra))}>
            {saveLabel}
          </Button>
          {onRemove && (
            <Button variant="outline" disabled={pending} onClick={() => void onRemove()}>
              Use the prices for all year groups
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Why the prices can't be saved, as the server checks them (cpback SaveBundlePlan); null when they can. */
export function planProblem(sizes: BundlePlan["sizes"], extra: number): string | null {
  if (sizes.some((s) => !Number.isInteger(s.subjects) || s.subjects < 1 || s.subjects > MOST_SUBJECTS)) return `A bundle has 1 to ${MOST_SUBJECTS} subjects.`;
  if (new Set(sizes.map((s) => s.subjects)).size !== sizes.length) return "Each number of subjects can have one price.";
  if (sizes.some((s) => !(s.price > 0))) return "Enter a price for each bundle.";
  if (!(extra > 0)) return "Enter the price of each extra subject.";
  const low = sizes.findIndex((s, i) => i > 0 && s.price < sizes[i - 1]!.price);
  return low > 0 ? `The price for ${sizes[low]!.subjects} subjects can't be lower than the price for ${sizes[low - 1]!.subjects}.` : null;
}

export interface BundleSubjectRow {
  id: string;
  name: string;
  /** Unset = not offered in this batch yet. */
  price?: { free: boolean; surcharge: number; compulsory: boolean; classIds: string[] };
}
export type BundleSubjectPatch = { free?: boolean; surcharge?: number; compulsory?: boolean; classIds?: string[] };

const KINDS = [
  { value: "paid", label: "Paid" },
  { value: "free", label: "Free" },
];

/** Which subjects count in a bundle, which are free, and which cost more. */
export function BundleSubjectsCard({ subjects, classes, currency, percent, money, editable, onSave }: { subjects: BundleSubjectRow[]; classes: { id: string; name: string; level: string }[]; currency: string; percent: number; money: (n: number) => string; editable: boolean; onSave: (subject: BundleSubjectRow, patch: BundleSubjectPatch) => void }) {
  const [search, setSearch] = useState("");
  const shown = subjects.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Subjects</CardTitle>
        <CardDescription>A paid subject takes a place in the bundle. A free one doesn&apos;t. If a subject costs more, enter its extra charge: students are told before they tick it. Changes apply to new registrations.</CardDescription>
        <div className="relative mt-2 max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subjects" aria-label="Search subjects" className="pl-8" />
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Subject</th>
              <th className="px-4 py-2 text-left font-medium">Paid or free</th>
              <th className="px-4 py-2 text-left font-medium">{`Extra charge (${currency})`}</th>
              <th className="px-2 py-2 text-center font-medium">Compulsory</th>
              {classes.map((c) => (
                <th key={c.id} className="px-2 py-2 text-center font-medium">
                  {c.level}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={classes.length + 4} className="px-4 py-6 text-center text-muted-foreground">
                  {subjects.length ? "No subject matches your search." : "No subjects yet. Add them on the Subjects page."}
                </td>
              </tr>
            )}
            {shown.map((s) => {
              const p = s.price;
              return (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-2 font-medium" data-no-translate>
                    {s.name}
                  </td>
                  <td className="px-4 py-2">
                    <AppSelect className="h-8 w-32" disabled={!editable} value={p && (p.free ? "free" : "paid")} placeholder="Not offered" onChange={(v) => onSave(s, { free: v === "free" })} options={KINDS} aria-label={`${s.name}: paid or free`} />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      key={`${s.id}-${p?.surcharge ?? 0}`}
                      type="number"
                      min={0}
                      step="0.01"
                      className="h-8 w-28"
                      disabled={!editable || !p || p.free}
                      defaultValue={p?.surcharge || ""}
                      placeholder="None"
                      aria-label={`${s.name}: extra charge`}
                      onBlur={(e) => {
                        const n = Math.max(0, Number(e.target.value));
                        if (p && Number.isFinite(n) && n !== p.surcharge) onSave(s, { surcharge: n });
                      }}
                    />
                    {percent > 0 && !!p?.surcharge && <p className="mt-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{`Students pay ${money(chargedMajor(p.surcharge, percent))}`}</p>}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <Switch disabled={!editable || !p} checked={!!p?.compulsory} onCheckedChange={(on) => onSave(s, { compulsory: on })} aria-label={`${s.name} is compulsory`} />
                  </td>
                  {classes.map((c) => (
                    <td key={c.id} className="px-2 py-2 text-center">
                      <Checkbox disabled={!editable || !p} checked={!!p?.classIds.includes(c.id)} onCheckedChange={(on) => p && onSave(s, { classIds: on ? [...p.classIds, c.id] : p.classIds.filter((x) => x !== c.id) })} aria-label={`${s.name} for ${c.name}`} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
