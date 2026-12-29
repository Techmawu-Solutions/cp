"use client";

import { useState } from "react";
import { CheckCircle2, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { LinkButton } from "@/components/common/link-button";
import { SubjectList } from "@/components/vacation/registration-choices";
import { cn } from "@/lib/utils";
import type { BundlePlan, Priced } from "@/lib/vacation-rules";

/**
 * Registration in a batch that prices by the number of subjects (spec section
 * 49.1.3), the same in demo mode and on the server: the student chooses how
 * many subjects, ticks that many, and can always add the free ones.
 */

export interface SizedSubject {
  id: string;
  name: string;
  color?: string | null;
  programmeId?: string | null;
  compulsory: boolean;
  free: boolean;
  /** What it adds to the bundle price; 0 for most. */
  surcharge: number;
}

const inOrder = (plan: BundlePlan) => [...plan.sizes].sort((a, b) => a.subjects - b.subjects);
const subjectsWord = (n: number) => (n === 1 ? "1 subject" : `${n} subjects`);

export function BundleSizeStep({ plan, subjects, programmeId, picked, onPicked, size, onSize, money }: { plan: BundlePlan; subjects: SizedSubject[]; programmeId: string; picked: Set<string>; onPicked: (ids: Set<string>) => void; size: number | null; onSize: (n: number) => void; money: (n: number) => string }) {
  const [asking, setAsking] = useState<SizedSubject | null>(null);
  const sizes = inOrder(plan);
  const biggest = sizes.at(-1)!.subjects;
  const paid = subjects.filter((s) => !s.free);
  const free = subjects.filter((s) => s.free);
  const count = paid.filter((s) => s.compulsory || picked.has(s.id)).length;
  const fits = sizes.find((x) => x.subjects >= count) ?? sizes.at(-1)!;
  // Going back from payment, or with compulsory subjects, what is ticked says which bundle it is.
  const chosen = size !== null && size >= count && sizes.some((x) => x.subjects === size) ? size : count > 0 ? fits.subjects : sizes.length === 1 ? biggest : null;
  const full = chosen !== null && chosen !== biggest && count >= chosen;

  const tick = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    onPicked(next);
  };

  const row = (s: SizedSubject) => {
    const on = s.compulsory || picked.has(s.id);
    const off = s.compulsory || (!s.free && !on && (chosen === null || full));
    return (
      <label key={s.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", on && "border-primary bg-primary/5", off && "cursor-not-allowed", off && !on && "opacity-60")}>
        <Checkbox disabled={off} checked={on} onCheckedChange={(c) => (c && s.surcharge > 0 ? setAsking(s) : tick(s.id, !!c))} />
        <span className="size-2.5 rounded-full" style={{ background: s.color ?? undefined }} />
        <span className="flex-1 text-sm font-medium">
          {s.name}
          {s.compulsory && (
            <Badge variant="secondary" className="ml-2">
              Compulsory
            </Badge>
          )}
        </span>
        <SubjectCost free={s.free} surcharge={s.surcharge} money={money} />
      </label>
    );
  };

  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-semibold">How many subjects?</h2>
        <p className="mb-3 text-sm text-muted-foreground">Choose a bundle, then tick your subjects. Free subjects don&apos;t count.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="How many subjects?">
          {sizes.map((x) => {
            const selected = chosen === x.subjects;
            const tooSmall = x.subjects < count && x.subjects !== biggest;
            return (
              <button
                key={x.subjects}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={tooSmall}
                title={tooSmall ? "You have ticked more subjects than this" : undefined}
                onClick={() => onSize(x.subjects)}
                className={cn(
                  "flex flex-col gap-1 rounded-xl border-2 p-4 text-left shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  selected ? "border-primary bg-primary/15 ring-2 ring-primary/40" : "border-primary/30 bg-primary/[0.07] hover:border-primary hover:bg-primary/10",
                )}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <Package className="size-5 text-primary" />
                  <span className="flex-1">{subjectsWord(x.subjects)}</span>
                  {selected && <CheckCircle2 className="size-4 text-primary" />}
                </span>
                <span className="text-2xl font-bold text-primary tabular-nums">{money(x.price)}</span>
                {x.subjects === biggest && <span className="text-xs text-muted-foreground">{`Each extra subject: ${money(plan.extra)}`}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="font-semibold">Your subjects</h2>
        <p className={cn("mb-3 text-sm", full ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground")} role="status">
          {statusText({ plan, count, chosen, biggest, fits, money })}
        </p>
        <SubjectList subjects={paid} programmeId={programmeId}>
          {row}
        </SubjectList>
      </section>

      {free.length > 0 && (
        <section>
          <h2 className="font-semibold">Free subjects</h2>
          <p className="mb-3 text-sm text-muted-foreground">These cost nothing and don&apos;t count in your bundle. Tick any you want.</p>
          <div className="grid gap-2 sm:grid-cols-2">{free.map(row)}</div>
        </section>
      )}

      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking ? `${asking.name} costs more` : ""}
        description={asking ? `It adds ${money(asking.surcharge)} to the price of your bundle.` : undefined}
        confirmLabel="Add this subject"
        onConfirm={() => asking && tick(asking.id, true)}
      />
    </div>
  );
}

function statusText({ plan, count, chosen, biggest, fits, money }: { plan: BundlePlan; count: number; chosen: number | null; biggest: number; fits: BundlePlan["sizes"][number]; money: (n: number) => string }) {
  if (chosen === null) return "First choose how many subjects you want.";
  if (count > chosen) return `${chosen} subjects in your bundle and ${count - chosen} extra, at ${money(plan.extra)} each.`;
  if (count === chosen) return chosen === biggest ? `${count} of ${chosen} chosen. Each extra subject costs ${money(plan.extra)}.` : `${count} of ${chosen} chosen. To add another, choose a bigger bundle or untick a subject.`;
  if (count === 0) return `Tick up to ${subjectsWord(chosen)}.`;
  if (fits.subjects < chosen) return `${count} of ${chosen} chosen. If you stop here, you pay the price for ${subjectsWord(fits.subjects)}: ${money(fits.price)}.`;
  return `${count} of ${chosen} chosen. You can tick ${chosen - count} more for the same bundle price.`;
}

/** Beside a subject: free, or what it adds to the bundle price. */
export function SubjectCost({ free, surcharge, money, plain }: { free: boolean; surcharge: number; money: (n: number) => string; /** Said for a subject that is neither. */ plain?: string }) {
  if (free) return <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Free</span>;
  if (surcharge > 0) return <span className="text-sm font-medium text-amber-700 tabular-nums dark:text-amber-400">{`+ ${money(surcharge)} extra`}</span>;
  return plain ? <span className="text-sm text-muted-foreground">{plain}</span> : null;
}

/** How the total is made up, under the chosen subjects. */
export function PricedLines({ priced, nameOf, money }: { priced: Priced; nameOf: (id: string) => string; money: (n: number) => string }) {
  if (!priced.size) return null;
  const lines: [string, number][] = [
    [`Bundle: ${subjectsWord(priced.size)}`, priced.bundlePrice],
    ...(priced.extraCount > 0 ? [[`Extra subjects: ${priced.extraCount}`, priced.extraCount * priced.extraEach] as [string, number]] : []),
    ...priced.dearer.map((d): [string, number] => [`Extra charge: ${nameOf(d.subjectId)}`, d.amount]),
  ];
  return (
    <ul className="space-y-1 border-t pt-3">
      {lines.map(([label, amount]) => (
        <li key={label} className="flex justify-between gap-2">
          <span>{label}</span>
          <span className="tabular-nums">{money(amount)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The bundles on the public page: for every year group, and for each that has prices of its own. */
export function BundlePrices({ plans, classes, money, ended }: { plans: BundlePlan[]; classes: { id: string; name: string }[]; money: (n: number) => string; ended: boolean }) {
  const own = plans.filter((p) => p.classId !== null);
  const groups = plans.flatMap((plan) => {
    if (plan.classId === null) return classes.length > own.length || classes.length === 0 ? [{ plan, title: own.length ? "Other year groups" : "All year groups", name: false }] : [];
    const cls = classes.find((c) => c.id === plan.classId);
    return cls ? [{ plan, title: cls.name, name: true }] : [];
  });
  // Year groups with their own prices first, by name.
  groups.sort((a, b) => Number(b.name) - Number(a.name) || a.title.localeCompare(b.title));
  return (
    <div className="mt-6 space-y-8">
      {groups.map(({ plan, title, name }) => (
        <div key={title}>
          <h3 className="mb-3 font-semibold" data-no-translate={name ? true : undefined}>
            {title}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {inOrder(plan).map((x) => (
              <div key={x.subjects} className="flex flex-col gap-2 rounded-xl border-2 border-primary/30 bg-primary/[0.07] p-4 shadow-sm">
                <p className="flex items-center gap-2 font-semibold">
                  <Package className="size-5 text-primary" /> {subjectsWord(x.subjects)}
                </p>
                <p className="text-2xl font-bold text-primary tabular-nums">{money(x.price)}</p>
                {!ended && (
                  <LinkButton className="mt-auto" href={`/vacation/register?size=${x.subjects}${plan.classId ? `&class=${plan.classId}` : ""}`}>
                    Choose
                  </LinkButton>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{`Each subject after ${inOrder(plan).at(-1)!.subjects}: ${money(plan.extra)}.`}</p>
        </div>
      ))}
    </div>
  );
}
