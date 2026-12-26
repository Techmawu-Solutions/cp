"use client";

import { Check, GraduationCap, Package } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { subjectGroups } from "@/lib/vacation-rules";

/**
 * The choices on a Vacation Classes registration (spec section 49.1.4), the
 * same in demo mode and on the server: the year group, then the programme where
 * the year group has programmes, then subjects.
 */

export function YearGroupStep({
  groups,
  value,
  onChange,
  programmes,
  programmeId,
  onProgramme,
}: {
  groups: { id: string; name: string; subjects: number; bundles: number }[];
  value: string;
  onChange: (id: string) => void;
  /** Empty when the chosen year group has none (Basic and JHS). */
  programmes: { id: string; name: string }[];
  programmeId: string;
  onProgramme: (id: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Year group">
        {groups.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)} className={cn("flex items-center gap-3 rounded-xl border p-4 text-left transition-colors hover:border-primary/60", value === c.id && "border-primary bg-primary/5 ring-2 ring-primary/30")}>
            <GraduationCap className="size-6 text-primary" />
            <span>
              <span className="block font-semibold" data-no-translate>{c.name}</span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">{c.subjects} subjects</span>
                {c.bundles > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                    <Package className="size-3" /> {c.bundles} bundles
                  </span>
                )}
              </span>
            </span>
          </button>
        ))}
      </div>
      {programmes.length > 0 && (
        <section>
          <h2 className="font-semibold">Your programme</h2>
          <p className="mb-3 text-sm text-muted-foreground">The programme you do at school. You can still take any subject.</p>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Your programme">
            {programmes.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={programmeId === p.id} onClick={() => onProgramme(p.id)} className={cn("flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors hover:border-primary/60", programmeId === p.id && "border-primary bg-primary/5 ring-2 ring-primary/30")}>
                <span data-no-translate>{p.name}</span>
                {programmeId === p.id && <Check className="size-4 text-primary" />}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** The subjects to tick: core subjects and the programme's own first, then the rest. */
export function SubjectList<T extends { id: string; programmeId?: string | null }>({ subjects, programmeId, children }: { subjects: T[]; programmeId: string; children: (subject: T) => ReactNode }) {
  const { first, others } = subjectGroups(subjects, programmeId);
  return (
    <div className="space-y-5">
      {first.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{first.map(children)}</div>}
      {others.length > 0 && (
        <section>
          {first.length > 0 && <h2 className="mb-2 text-sm font-medium text-muted-foreground">Subjects of other programmes</h2>}
          <div className="grid gap-2 sm:grid-cols-2">{others.map(children)}</div>
        </section>
      )}
    </div>
  );
}

/** Under a chosen bundle: subjects it doesn't have, each at its own fee (spec section 49.1.3). */
export function MoreSubjects({ subjects, programmeId, picked, onPicked }: { subjects: { id: string; name: string; color?: string | null; programmeId?: string | null; fee: string }[]; programmeId: string; picked: Set<string>; onPicked: (ids: Set<string>) => void }) {
  if (subjects.length === 0) return null;
  return (
    <section className="mt-3 sm:col-span-2">
      <h2 className="font-semibold">Add more subjects</h2>
      <p className="mb-3 text-sm text-muted-foreground">Optional. Each costs its own fee, on top of the bundle.</p>
      <SubjectList subjects={subjects} programmeId={programmeId}>
        {(s) => (
          <label key={s.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", picked.has(s.id) && "border-primary bg-primary/5")}>
            <Checkbox
              checked={picked.has(s.id)}
              onCheckedChange={(c) => {
                const next = new Set(picked);
                if (c) next.add(s.id);
                else next.delete(s.id);
                onPicked(next);
              }}
            />
            <span className="size-2.5 rounded-full" style={{ background: s.color ?? undefined }} />
            <span className="flex-1 text-sm font-medium">{s.name}</span>
            <span className="text-sm tabular-nums">{s.fee}</span>
          </label>
        )}
      </SubjectList>
    </section>
  );
}
