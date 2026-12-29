"use client";

import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { ThumbnailPicker } from "@/components/academic/thumbnail";
import { useScope } from "@/lib/session";
import { usePlatformInfo } from "@/lib/sources/platform";
import { categoryOfLevel } from "@/lib/promotion";
import { isCalendarYearName, suggestYear, yearNameProblem } from "@/lib/academic-year";
import type { Programme, SchoolClass, SessionType, Subject, Teacher } from "@/lib/types";

const Actions = ({ onCancel, label, busy }: { onCancel: () => void; label: string; busy?: boolean }) => (
  <div className="flex justify-end gap-2 sm:col-span-2">
    <Button type="button" variant="outline" onClick={onCancel}>
      Cancel
    </Button>
    <Button type="submit" disabled={busy}>
      {label}
    </Button>
  </div>
);

// ------------------------------------------------------------------ AcademicSessionForm (spec section 6.1)

const yearSchema = z
  .object({
    name: z
      .string()
      .trim()
      .superRefine((v, ctx) => {
        const message = yearNameProblem(v);
        if (message) ctx.addIssue({ code: "custom", message });
      }),
    startDate: z.string().min(1, "Required"),
    endDate: z.string().min(1, "Required"),
    type: z.enum(["semester", "term", "vacation"]),
    sessions: z.array(z.object({ name: z.string().min(1, "Required"), startDate: z.string().min(1, "Required"), endDate: z.string().min(1, "Required") })).min(1),
  })
  .refine((v) => v.endDate > v.startDate, { message: "Must be after the start date", path: ["endDate"] })
  .superRefine((v, ctx) =>
    v.sessions.forEach((s, i) => {
      if (s.endDate <= s.startDate) ctx.addIssue({ code: "custom", message: "Ends before it starts", path: ["sessions", i, "endDate"] });
      else if (s.startDate < v.startDate || s.endDate > v.endDate) ctx.addIssue({ code: "custom", message: "Outside the academic year", path: ["sessions", i, "startDate"] });
      else if (i > 0 && s.startDate <= v.sessions[i - 1]!.endDate) ctx.addIssue({ code: "custom", message: "Overlaps previous", path: ["sessions", i, "startDate"] });
    }),
  );
export type YearValues = z.infer<typeof yearSchema>;

/** Creates an academic year together with its semesters/terms. */
export function AcademicSessionForm({ initial, takenYears, onSubmit, onCancel }: { initial: YearValues; takenYears: string[]; onSubmit: (v: YearValues) => unknown; onCancel: () => void }) {
  const form = useForm<YearValues>({
    resolver: zodResolver(yearSchema.refine((v) => !takenYears.includes(v.name), { message: "This academic year already exists", path: ["name"] })),
    defaultValues: initial,
  });
  const { fields, replace, append, remove } = useFieldArray({ control: form.control, name: "sessions" });
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Academic year" htmlFor="ay" error={e.name?.message} required>
        <Input id="ay" {...form.register("name")} />
      </Field>
      <Field label="Session type" hint="Semesters or terms — flexible for other structures later">
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <AppSelect
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                const name = form.getValues("name");
                replace(suggestYear(Number(name.slice(0, 4)) || new Date().getFullYear(), v as SessionType, isCalendarYearName(name)).sessions);
              }}
              options={[
                { value: "semester", label: "Semester" },
                { value: "term", label: "Term" },
                { value: "vacation", label: "Vacation period" },
              ]}
            />
          )}
        />
      </Field>
      <Field label="Start date" htmlFor="ays" error={e.startDate?.message} required>
        <Input id="ays" type="date" {...form.register("startDate")} />
      </Field>
      <Field label="End date" htmlFor="aye" error={e.endDate?.message} required>
        <Input id="aye" type="date" {...form.register("endDate")} />
      </Field>
      <div className="space-y-2 sm:col-span-2">
        <p className="text-sm font-medium">{form.watch("type") === "semester" ? "Semesters" : "Terms"}</p>
        {fields.map((f, i) => (
          <div key={f.id} className="grid grid-cols-1 items-start gap-2 rounded-lg border p-2.5 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Input aria-label="Name" {...form.register(`sessions.${i}.name`)} />
            <div>
              <Input type="date" aria-label="Start date" {...form.register(`sessions.${i}.startDate`)} />
              {e.sessions?.[i]?.startDate && <p className="mt-1 text-xs text-destructive">{e.sessions[i]!.startDate!.message}</p>}
            </div>
            <div>
              <Input type="date" aria-label="End date" {...form.register(`sessions.${i}.endDate`)} />
              {e.sessions?.[i]?.endDate && <p className="mt-1 text-xs text-destructive">{e.sessions[i]!.endDate!.message}</p>}
            </div>
            <Button type="button" variant="ghost" size="sm" disabled={fields.length === 1} onClick={() => remove(i)}>
              Remove
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => append({ name: `${form.getValues("type") === "semester" ? "Semester" : "Term"} ${fields.length + 1}`, startDate: "", endDate: "" })}>
          Add {form.watch("type")}
        </Button>
      </div>
      <Actions onCancel={onCancel} label="Create academic year" busy={form.formState.isSubmitting} />
    </form>
  );
}

// ------------------------------------------------------------------ ProgrammeForm (spec section 17)

const programmeSchema = z.object({
  name: z.string().trim().min(2, "Enter a name"),
  code: z.string().trim().min(2, "2–8 characters").max(8, "2–8 characters"),
  description: z.string().trim(),
  status: z.enum(["active", "inactive"]),
});
export type ProgrammeValues = z.infer<typeof programmeSchema>;

export function ProgrammeForm({ initial, takenCodes, onSubmit, onCancel, lockIdentity }: { initial?: Partial<Programme>; takenCodes: string[]; onSubmit: (v: ProgrammeValues) => unknown; onCancel: () => void; lockIdentity?: boolean }) {
  const form = useForm<ProgrammeValues>({
    resolver: zodResolver(programmeSchema.refine((v) => !takenCodes.includes(v.code.toUpperCase()), { message: "Code already used this session", path: ["code"] })),
    defaultValues: { name: initial?.name ?? "", code: initial?.code ?? "", description: initial?.description ?? "", status: initial?.status ?? "active" },
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Programme name" htmlFor="pn" error={e.name?.message} required>
        <Input id="pn" placeholder="e.g. General Science" readOnly={lockIdentity} {...form.register("name")} />
      </Field>
      <Field label="Programme code" htmlFor="pc" error={e.code?.message} required>
        <Input id="pc" placeholder="GSCI" readOnly={lockIdentity} {...form.register("code")} />
      </Field>
      <Field label="Description" htmlFor="pd" className="sm:col-span-2">
        <Textarea id="pd" rows={2} {...form.register("description")} />
      </Field>
      <Field label="Status">
        <Controller control={form.control} name="status" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />} />
      </Field>
      <Actions onCancel={onCancel} label="Save programme" busy={form.formState.isSubmitting} />
    </form>
  );
}

// ------------------------------------------------------------------ ClassForm (spec section 18)

const classSchema = z.object({
  name: z.string().trim().min(2, "Enter a class name"),
  /** "" in Vacation Classes: every programme, or those in programmeIds. */
  programmeId: z.string(),
  /** Vacation Classes: the programmes a year group is offered to; empty for every one. */
  programmeIds: z.array(z.string()),
  level: z.string().min(1, "Select a year group"),
  classTeacherId: z.string(),
  capacity: z.coerce.number().int().min(1, "At least 1"),
  status: z.enum(["active", "inactive"]),
  /** "" for none, the address it has, or a new picture as a data URL. */
  thumbnail: z.string(),
});
export type ClassValues = z.infer<typeof classSchema>;

/** The largest capacity a class may have here: the platform administrator's limit for schools or for Vacation Classes. A class already above it keeps its size. */
export function useClassCapacityLimit(current?: number) {
  const { school } = useScope();
  const platform = usePlatformInfo();
  const limit = school?.kind === "vacation" ? platform.maxVacationClassCapacity : platform.maxClassCapacity;
  return Math.max(limit, current ?? 0);
}

/** `levels` is the school's ladder (School Settings → Year groups, spec section 22.4). */
export function ClassForm({ initial, levels, programmes, teachers, takenNames, onSubmit, onCancel }: { initial?: Partial<SchoolClass>; levels: string[]; programmes: Programme[]; teachers: Teacher[]; takenNames: string[]; onSubmit: (v: ClassValues) => unknown; onCancel: () => void }) {
  const maxCapacity = useClassCapacityLimit(initial?.capacity);
  // Vacation Classes: a year group is for every programme unless it is kept for one (spec section 49.1.4).
  const { school } = useScope();
  const vacation = school?.kind === "vacation";
  const known = programmes.some((p) => p.id === initial?.programmeId);
  // A class keeps a level the school has since dropped until it's moved to another.
  const levelOptions = initial?.level && !levels.includes(initial.level) ? [...levels, initial.level] : levels;
  const form = useForm<z.input<typeof classSchema>, unknown, ClassValues>({
    resolver: zodResolver(
      classSchema
        .refine((v) => !takenNames.includes(v.name.trim().toLowerCase()), { message: "A class with this name already exists this session", path: ["name"] })
        .refine((v) => vacation || v.programmeId !== "", { message: "Select a programme", path: ["programmeId"] })
        .refine((v) => v.capacity <= maxCapacity, { message: `At most ${maxCapacity}. The platform administrator can raise this limit in Platform Settings.`, path: ["capacity"] }),
    ),
    defaultValues: { name: initial?.name ?? "", programmeId: vacation && !known ? "" : (initial?.programmeId ?? ""), programmeIds: initial?.programmeIds ?? [], level: initial?.level ?? levels[0] ?? "", classTeacherId: initial?.classTeacherId ?? "", capacity: initial?.capacity ?? (vacation ? Math.min(300, maxCapacity) : 45), status: initial?.status ?? "active", thumbnail: initial?.thumbnailUrl ?? "" },
  });
  const [className, level, programmeId, limits] = useWatch({ control: form.control, name: ["name", "level", "programmeId", "programmeIds"] });
  // Which programmes a year group is for is asked for SHS only: Basic and JHS have none.
  const byProgramme = vacation && !!school && categoryOfLevel(school, level) === "SHS" && programmes.length > 0;
  const ticked = programmeId ? [programmeId] : limits.length > 0 ? limits : programmes.map((p) => p.id);
  const [noneTicked, setNoneTicked] = useState(false);
  const tick = (id: string, on: boolean) => {
    const next = programmes.map((p) => p.id).filter((p) => (p === id ? on : !noneTicked && ticked.includes(p)));
    setNoneTicked(next.length === 0);
    // Every one is "all programmes", so one added later is offered too; a single one makes it that programme's class.
    form.setValue("programmeId", next.length === 1 && programmes.length > 1 ? next[0]! : "");
    form.setValue("programmeIds", next.length > 1 && next.length < programmes.length ? next : []);
  };
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit((v) => (byProgramme && noneTicked ? undefined : onSubmit(v)))} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label={vacation ? "Name" : "Class name"} htmlFor="cn" error={e.name?.message} required>
        <Input id="cn" placeholder={vacation ? "e.g. SHS 1" : "e.g. SHS 1A"} {...form.register("name")} />
      </Field>
      <Field label="Year group" error={e.level?.message} required>
        <Controller control={form.control} name="level" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={levelOptions.map((l) => ({ value: l, label: l }))} />} />
      </Field>
      {!vacation && (
        <Field label="Programme" error={e.programmeId?.message} required>
          <Controller control={form.control} name="programmeId" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={programmes.map((p) => ({ value: p.id, label: p.name }))} placeholder="Select programme" />} />
        </Field>
      )}
      {byProgramme && (
        <Field label="Programmes" required error={noneTicked ? "Tick at least one programme" : undefined} hint="Students choose from the ones you tick when they register. With only one ticked, they are not asked." className="sm:col-span-2">
          <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2" role="group" aria-label="Programmes">
            {programmes.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={!noneTicked && ticked.includes(p.id)} onCheckedChange={(on) => tick(p.id, on === true)} />
                <span data-no-translate>{p.name}</span>
              </label>
            ))}
          </div>
        </Field>
      )}
      <Field label="Class (form) teacher">
        <Controller control={form.control} name="classTeacherId" render={({ field }) => <AppSelect value={field.value || "__none"} onChange={(v) => field.onChange(v === "__none" ? "" : v)} options={[{ value: "__none", label: "Not assigned" }, ...teachers.map((t) => ({ value: t.id, label: `${t.title} ${t.firstName} ${t.lastName}` }))]} />} />
      </Field>
      <Field label="Capacity" htmlFor="cc" error={e.capacity?.message} required>
        <Input id="cc" numeric="integer" min={1} {...form.register("capacity")} />
      </Field>
      <Field label="Status">
        <Controller control={form.control} name="status" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />} />
      </Field>
      <Field label="Picture" hint="Shown on the class's cards and lists. A wide picture works best." className="sm:col-span-2">
        <Controller control={form.control} name="thumbnail" render={({ field }) => <ThumbnailPicker value={field.value} onChange={field.onChange} name={className} />} />
      </Field>
      <Actions onCancel={onCancel} label={vacation ? "Save year group" : "Save class"} busy={form.formState.isSubmitting} />
    </form>
  );
}

// ------------------------------------------------------------------ SubjectForm (spec section 19)

const subjectSchema = z.object({
  name: z.string().trim().min(2, "Enter a subject name"),
  code: z.string().trim().min(2, "2–8 characters").max(8, "2–8 characters"),
  description: z.string().trim(),
  programmeId: z.string(),
  color: z.string(),
  /** "" for none, the address it has, or a new picture as a data URL. */
  thumbnail: z.string(),
});
export type SubjectValues = z.infer<typeof subjectSchema>;
const COLORS = ["#2563eb", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#dc2626", "#4f46e5", "#059669"];

export function SubjectForm({ initial, programmes, takenCodes, onSubmit, onCancel, lockIdentity }: { initial?: Partial<Subject>; programmes: Programme[]; takenCodes: string[]; onSubmit: (v: SubjectValues) => unknown; onCancel: () => void; lockIdentity?: boolean }) {
  const form = useForm<SubjectValues>({
    resolver: zodResolver(subjectSchema.refine((v) => !takenCodes.includes(v.code.toUpperCase()), { message: "Code already used this session", path: ["code"] })),
    defaultValues: { name: initial?.name ?? "", code: initial?.code ?? "", description: initial?.description ?? "", programmeId: initial?.programmeId ?? "", color: initial?.color ?? COLORS[0]!, thumbnail: initial?.thumbnailUrl ?? "" },
  });
  const [subjectName, subjectColor] = useWatch({ control: form.control, name: ["name", "color"] });
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Subject name" htmlFor="sn" error={e.name?.message} required>
        <Input id="sn" placeholder="e.g. Physics" readOnly={lockIdentity} {...form.register("name")} />
      </Field>
      <Field label="Subject code" htmlFor="sc" error={e.code?.message} required>
        <Input id="sc" placeholder="PHY" readOnly={lockIdentity} {...form.register("code")} />
      </Field>
      <Field label="Programme" hint="Leave as core for subjects every student takes">
        <Controller control={form.control} name="programmeId" render={({ field }) => <AppSelect value={field.value || "__core"} onChange={(v) => field.onChange(v === "__core" ? "" : v)} options={[{ value: "__core", label: "Core (all programmes)" }, ...programmes.map((p) => ({ value: p.id, label: p.name }))]} />} />
      </Field>
      <Field label="Colour">
        <Controller
          control={form.control}
          name="color"
          render={({ field }) => (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => field.onChange(c)} className={`size-6 rounded-full ring-offset-2 ring-offset-background ${field.value === c ? "ring-2 ring-foreground" : ""}`} style={{ background: c }} aria-label={`Colour ${c}`} />
              ))}
            </div>
          )}
        />
      </Field>
      <Field label="Description" htmlFor="sd" className="sm:col-span-2">
        <Textarea id="sd" rows={2} {...form.register("description")} />
      </Field>
      <Field label="Picture" hint="Shown on the subject's cards, and on its courses for teachers and students. A wide picture works best." className="sm:col-span-2">
        <Controller control={form.control} name="thumbnail" render={({ field }) => <ThumbnailPicker value={field.value} onChange={field.onChange} color={subjectColor} name={subjectName} />} />
      </Field>
      <Actions onCancel={onCancel} label="Save subject" busy={form.formState.isSubmitting} />
    </form>
  );
}
