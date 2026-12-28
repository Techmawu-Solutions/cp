"use client";

import { useState } from "react";
import { FileUp, Library, LibraryBig } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { RichTextEditor } from "@/components/common/rich-text-editor";
import { AddQuestionMenu, QuestionEditor, tidyQuestion } from "@/components/assessment/question-editor";
import { QuestionImportDialog } from "@/components/assessment/question-import-dialog";
import { BankPickerDialog } from "@/components/question-bank/bank-picker-dialog";
import { SaveToBankDialog } from "@/components/question-bank/save-to-bank";
import { finishedTitle, nextNumber, restarted, typeAfterNumber } from "@/lib/auto-title";
import { ASSESSMENT_TYPES } from "@/components/assessment/assessments-table";
import type { Assessment, Course, Question } from "@/lib/types";
import { isAutoMarked, questionProblems } from "@/lib/questions";
import { cn } from "@/lib/utils";

export interface BuilderValues {
  courseId: string;
  /** A new assessment set for several classes at once: one copy for each of these courses, `courseId` first (spec section 36). */
  courseIds?: string[];
  title: string;
  description: string;
  type: Assessment["type"];
  totalMarks: number;
  durationMinutes?: number;
  dueDate: string;
  questions: Question[];
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
}

function toLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The assessments a course already has, to number a new one after them. */
export type NumberedAfter = Pick<Assessment, "courseId" | "type" | "title">[];

/** "Quiz 3 — " for a new quiz: the next number in the course, or in the busiest of several. Nothing until a course is chosen. */
function autoStart(v: BuilderValues, existing: NumberedAfter | undefined): string {
  const word = ASSESSMENT_TYPES.find((t) => t.value === v.type)?.label;
  const ids = v.courseIds ?? (v.courseId ? [v.courseId] : []);
  if (!existing || !word || !ids.length) return "";
  const starts = ids.map((id) => nextNumber(word, existing.filter((a) => a.courseId === id && a.type === v.type).map((a) => a.title)));
  return `${word} ${Math.max(...starts)} — `;
}

/** Assessment Builder (spec section 36) with the question editor (spec section 37). */
export function AssessmentBuilder({ courses, initial, onSave, onCancel, lockedCourse, existing, saving = false }: { courses: Course[]; initial: BuilderValues; onSave: (v: BuilderValues, publish: boolean) => void; onCancel: () => void; lockedCourse?: boolean; existing?: NumberedAfter; saving?: boolean }) {
  const [v, setV] = useState<BuilderValues>(() => ({ ...initial, title: initial.title || autoStart(initial, existing) }));
  const [due, setDue] = useState(toLocal(initial.dueDate));
  const [autoTotal, setAutoTotal] = useState(initial.questions.length > 0);
  const [errors, setErrors] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [toBank, setToBank] = useState<Question[] | null>(null);
  const set = <K extends keyof BuilderValues>(k: K, val: BuilderValues[K]) => setV((s) => ({ ...s, [k]: val }));
  /** Another type or class: the title's number follows, unless the teacher wrote a title of their own. */
  const renumber = (patch: Partial<BuilderValues>) =>
    setV((s) => {
      const next = { ...s, ...patch };
      return existing ? { ...next, title: restarted(s.title, autoStart(s, existing), autoStart(next, existing)) } : next;
    });
  const qTotal = v.questions.reduce((a, q) => a + (Number(q.marks) || 0), 0);
  const total = autoTotal && v.questions.length ? qTotal : v.totalMarks;
  const course = courses.find((c) => c.id === v.courseId);
  const addQuestions = (qs: Question[]) => (set("questions", [...v.questions, ...qs]), setAutoTotal(true));
  // A question from the bank that is reworded here is no longer the bank's question; new marks don't matter.
  const updateQ = (id: string, patch: Partial<Question>) => set("questions", v.questions.map((q) => (q.id === id ? { ...q, ...patch, ...(Object.keys(patch).some((k) => k !== "marks") ? { bankId: undefined } : {}) } : q)));
  /** Only finished questions go to the bank; the first unfinished one is named. */
  const saveToBank = (qs: Question[]) => {
    const bad = qs.find((q) => questionProblems(q).length);
    if (bad) return toast.error(`Question ${v.questions.indexOf(bad) + 1} ${questionProblems(bad)[0]}.`);
    setToBank(qs.map(tidyQuestion));
  };
  const moveQ = (i: number, dir: -1 | 1) => {
    const qs = [...v.questions];
    [qs[i], qs[i + dir]] = [qs[i + dir]!, qs[i]!];
    set("questions", qs);
  };

  const validate = () => {
    const errs: string[] = [];
    if (!v.courseId) errs.push(lockedCourse || courses.length < 2 ? "Choose the subject and class." : "Choose at least one subject and class.");
    if (v.title.trim().length < 3) errs.push("Enter a title.");
    if (!total || total <= 0) errs.push("Total marks must be more than zero.");
    if (Number.isNaN(Date.parse(due))) errs.push("Set a due date.");
    v.questions.forEach((q, i) => questionProblems(q).forEach((p) => errs.push(`Question ${i + 1} ${p}.`)));
    setErrors(errs);
    return errs.length === 0;
  };

  const submit = (publish: boolean) => {
    if (!validate()) return toast.error("Some details need attention");
    onSave({ ...v, title: finishedTitle(v.title), totalMarks: total, dueDate: new Date(due).toISOString(), questions: v.questions.map(tidyQuestion) }, publish);
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="a-title" required className="sm:col-span-2">
              <Input id="a-title" onFocus={typeAfterNumber} value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Quiz 3 — Networking" />
            </Field>
            <Field label="Description / instructions" htmlFor="a-desc" className="sm:col-span-2">
              <RichTextEditor id="a-desc" value={v.description} onChange={(x) => set("description", x)} minHeight="10rem" placeholder="What students should do, what to bring, how it is marked" />
            </Field>
            {lockedCourse || courses.length < 2 ? (
              <Field label="Subject & class" required>
                <AppSelect value={v.courseId} onChange={(x) => renumber({ courseId: x })} options={courses.map((c) => ({ value: c.id, label: c.title }))} disabled={lockedCourse} placeholder="Select" />
              </Field>
            ) : (
              <Field label="Subjects & classes" hint="Tick every class it is for. Each class gets its own copy, with its own submissions and marks." required className="sm:col-span-2">
                <CoursePicker
                  courses={courses}
                  value={v.courseIds ?? (v.courseId ? [v.courseId] : [])}
                  onChange={(ids) => renumber({ courseIds: ids, courseId: ids[0] ?? "" })}
                />
              </Field>
            )}
            <div className="space-y-2 sm:col-span-2">
              <p className="text-sm font-medium">Assessment type</p>
              <RadioGroup value={v.type} onValueChange={(x) => renumber({ type: x as Assessment["type"] })} className="flex flex-wrap gap-2">
                {ASSESSMENT_TYPES.map((t) => (
                  <label key={t.value} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", v.type === t.value && "border-primary bg-accent/50")}>
                    <RadioGroupItem value={t.value} /> {t.label}
                  </label>
                ))}
              </RadioGroup>
            </div>
            <Field label="Total marks" htmlFor="a-total" hint={autoTotal && v.questions.length ? "Calculated from question marks" : undefined} required>
              <div className="flex gap-2">
                <Input id="a-total" type="number" min={1} value={total} disabled={autoTotal && v.questions.length > 0} onChange={(e) => set("totalMarks", Number(e.target.value))} />
                {v.questions.length > 0 && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setAutoTotal((a) => !a)}>
                    {autoTotal ? "Override" : "Auto"}
                  </Button>
                )}
              </div>
            </Field>
            <Field label="Duration (minutes)" htmlFor="a-dur" hint="Leave empty for no time limit">
              <Input id="a-dur" numeric="integer" min={1} value={v.durationMinutes ?? ""} onChange={(e) => set("durationMinutes", e.target.value ? Number(e.target.value) : undefined)} />
            </Field>
            <Field label="Due date" htmlFor="a-due" required>
              <Input id="a-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            </Field>
            <div className="space-y-3 rounded-lg border p-3 sm:col-span-2">
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">Shuffle questions</span>
                  <span className="text-xs text-muted-foreground">Each student gets the questions in a different order, which makes copying harder.</span>
                </span>
                <Switch checked={!!v.shuffleQuestions} onCheckedChange={(on) => set("shuffleQuestions", on)} />
              </label>
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">Shuffle answer options</span>
                  <span className="text-xs text-muted-foreground">Multiple choice and multiple select options appear in a different order for each student. Matching, ordering and drag-word items are always shuffled.</span>
                </span>
                <Switch checked={!!v.shuffleOptions} onCheckedChange={(on) => set("shuffleOptions", on)} />
              </label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Questions ({v.questions.length})</CardTitle>
            <CardDescription>Objective questions are marked automatically. Written answers and files are graded by you.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {v.questions.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No questions — students will submit a written answer or file against the instructions above.</p>}
            {v.questions.map((q, i) => (
              <QuestionEditor key={q.id} index={i} q={q} onChange={(p) => updateQ(q.id, p)} onRemove={() => set("questions", v.questions.filter((x) => x.id !== q.id))} onSaveToBank={() => saveToBank([q])} onMove={(dir) => moveQ(i, dir)} first={i === 0} last={i === v.questions.length - 1} />
            ))}
            <div className="flex flex-wrap gap-2">
              <AddQuestionMenu onAdd={(q) => addQuestions([q])} />
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp /> Import questions
              </Button>
              <Button variant="outline" onClick={() => setBankOpen(true)}>
                <Library /> Add from question bank
              </Button>
              {v.questions.some((q) => !q.bankId) && (
                <Button variant="outline" onClick={() => saveToBank(v.questions.filter((q) => !q.bankId))}>
                  <LibraryBig /> Save questions to bank
                </Button>
              )}
            </div>
            <QuestionImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={addQuestions} />
            <BankPickerDialog open={bankOpen} onOpenChange={setBankOpen} subjectId={course?.subjectId} courseIds={v.courseIds ?? (v.courseId ? [v.courseId] : [])} already={v.questions.flatMap((q) => (q.bankId ? [q.bankId] : []))} onPick={addQuestions} />
            <SaveToBankDialog
              questions={toBank}
              subjectId={course?.subjectId}
              onClose={() => setToBank(null)}
              onSaved={(ids) => {
                const bankOf = new Map((toBank ?? []).map((q, i) => [q.id, ids[i]]));
                set("questions", v.questions.map((q) => (bankOf.get(q.id) ? { ...q, bankId: bankOf.get(q.id) } : q)));
              }}
            />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="flex justify-between">
              <span className="text-muted-foreground">Type</span> {ASSESSMENT_TYPES.find((t) => t.value === v.type)?.label}
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">Questions</span> {v.questions.length}
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">Auto-marked</span> {v.questions.filter((q) => isAutoMarked(q.type)).length}
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">Total marks</span> <span className="font-semibold">{total || "—"}</span>
            </p>
            {errors.length > 0 && (
              <ul className="mt-3 list-disc space-y-0.5 rounded-lg bg-destructive/10 p-3 pl-6 text-xs text-destructive">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <div className="grid gap-2 pt-3">
              <Button onClick={() => submit(true)} disabled={saving}>Publish to students</Button>
              <Button variant="outline" onClick={() => submit(false)} disabled={saving}>
                Save as draft
              </Button>
              <Button variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** The teacher's courses grouped by subject, each class with a tick box; a subject's box ticks all its classes. */
function CoursePicker({ courses, value, onChange }: { courses: Course[]; value: string[]; onChange: (ids: string[]) => void }) {
  const chosen = new Set(value);
  const groups = new Map<string, Course[]>();
  for (const c of courses) groups.set(c.subjectId, [...(groups.get(c.subjectId) ?? []), c]);
  const subjectOf = (list: Course[]) => list[0]!.title.split(" — ")[0]!;
  return (
    <div className="rounded-lg border">
      <p className="border-b px-3 py-2 text-sm text-muted-foreground">
        {value.length === 0 ? "None chosen" : value.length === 1 ? "1 class chosen" : `${value.length} classes chosen`}
      </p>
      <div className="max-h-64 divide-y overflow-y-auto">
        {[...groups.values()].map((list) => {
          const all = list.every((c) => chosen.has(c.id));
          return (
            <div key={list[0]!.subjectId} className="px-3 py-2">
              {list.length > 1 && (
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox checked={all} onCheckedChange={(on) => onChange(on ? [...new Set([...value, ...list.map((c) => c.id)])] : value.filter((id) => !list.some((c) => c.id === id)))} />
                  <span data-no-translate>{subjectOf(list)}</span> · all classes
                </label>
              )}
              <div className={cn("grid gap-1 sm:grid-cols-2", list.length > 1 && "mt-1.5 pl-6")}>
                {list.map((c) => (
                  <label key={c.id} className="flex min-w-0 items-center gap-2 text-sm">
                    <Checkbox checked={chosen.has(c.id)} onCheckedChange={(on) => onChange(on ? [...value, c.id] : value.filter((id) => id !== c.id))} />
                    <span className="min-w-0 break-words" data-no-translate>
                      {c.title}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
