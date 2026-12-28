"use client";

import { useState } from "react";
import { LibraryBig } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { DIFFICULTIES, type BankDetails } from "@/lib/question-bank";
import { useBankChanges, useBankSummary } from "@/lib/sources/question-bank";
import { useRun } from "@/lib/use-run";
import type { Difficulty, ID, Question } from "@/lib/types";

export const NEW_DETAILS: BankDetails = { topic: "", level: "", difficulty: "medium", shared: false };
const ANY = "any";

/** Subject, topic, year group, difficulty and sharing: the same fields wherever a question is saved. */
export function BankDetailsFields({ subjectId, onSubject, details, onChange, keepSubject }: { subjectId: ID; onSubject?: (id: ID) => void; details: BankDetails; onChange: (d: BankDetails) => void; /** The name of a subject the person doesn't work with now: the question may stay in it. */ keepSubject?: string }) {
  const { subjects, levels } = useBankSummary();
  const topics = subjects.find((s) => s.id === subjectId)?.topics ?? [];
  const levelNames = details.level && !levels.includes(details.level) ? [details.level, ...levels] : levels;
  const set = <K extends keyof BankDetails>(k: K, v: BankDetails[K]) => onChange({ ...details, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Subject" required>
        <AppSelect value={subjectId || (keepSubject ? "" : null)} onChange={(x) => onSubject?.(x)} disabled={!onSubject} options={[...(keepSubject ? [{ value: "", label: keepSubject }] : []), ...subjects.map((s) => ({ value: s.id, label: s.name }))]} placeholder="Select" />
      </Field>
      <Field label="Topic" htmlFor="bank-topic" hint="Questions with the same topic are listed together.">
        <Input id="bank-topic" list="bank-topics" maxLength={120} value={details.topic} onChange={(e) => set("topic", e.target.value)} placeholder="e.g. Networking" />
        <datalist id="bank-topics">
          {topics.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Field>
      <Field label="Year group">
        <AppSelect value={details.level || ANY} onChange={(x) => set("level", x === ANY ? "" : x)} options={[{ value: ANY, label: "Any year group" }, ...levelNames.map((l) => ({ value: l, label: l }))]} />
      </Field>
      <Field label="Difficulty">
        <AppSelect value={details.difficulty} onChange={(x) => set("difficulty", x as Difficulty)} options={DIFFICULTIES} />
      </Field>
      <label className="flex items-center justify-between gap-4 rounded-lg border p-3 sm:col-span-2">
        <span>
          <span className="block text-sm font-medium">Share with other teachers of this subject</span>
          <span className="text-xs text-muted-foreground">They can use it in their own assessments, but only you can change it. School administrators can see every question.</span>
        </span>
        <Switch checked={details.shared} onCheckedChange={(on) => set("shared", on)} />
      </label>
    </div>
  );
}

/** Says how many were saved, and how many were in the bank already. */
export function toastSaved({ added, skipped }: { added: number; skipped: number }) {
  const had = skipped === 1 ? "1 question was in your bank already" : `${skipped} questions were in your bank already`;
  if (added === 0) return void toast.message(had);
  toast.success(added === 1 ? "1 question saved to the bank" : `${added} questions saved to the bank`, skipped ? { description: had } : undefined);
}

/** Asks where questions go in the bank, and saves them. Open while `questions` has any. */
export function SaveToBankDialog({ questions, subjectId, level, linkThem, onClose, onSaved }: { questions: Question[] | null; /** The course's subject; left out, the person chooses. */ subjectId?: ID; level?: string; /** They come from a saved assessment: tie them to it, so its marks count in the bank. */ linkThem?: boolean; onClose: () => void; onSaved?: (ids: ID[]) => void }) {
  return (
    <Dialog open={!!questions?.length} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">{questions && <SaveForm questions={questions} subjectId={subjectId} level={level} linkThem={linkThem} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  );
}

function SaveForm({ questions, subjectId, level, linkThem, onClose, onSaved }: { questions: Question[]; subjectId?: ID; level?: string; linkThem?: boolean; onClose: () => void; onSaved?: (ids: ID[]) => void }) {
  const { subjects } = useBankSummary();
  const { add } = useBankChanges();
  const [busy, run] = useRun();
  const [chosen, setChosen] = useState<ID>("");
  const [details, setDetails] = useState<BankDetails>({ ...NEW_DETAILS, level: level ?? "" });
  const subject = subjectId ?? (chosen || (subjects.length === 1 ? subjects[0]!.id : ""));
  const save = () =>
    run(async () => {
      const saved = await add(subject, details, questions, linkThem);
      toastSaved(saved);
      onSaved?.(saved.ids);
      onClose();
    });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Save to question bank</DialogTitle>
        <DialogDescription>{questions.length === 1 ? "Keep this question to use again, in this session or a later one." : `Keep these ${questions.length} questions to use again, in this session or a later one.`}</DialogDescription>
      </DialogHeader>
      <BankDetailsFields subjectId={subject} onSubject={subjectId ? undefined : setChosen} details={details} onChange={setDetails} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy || !subject} onClick={() => void save()}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** On an assessment's page: keeps those of its questions that aren't in the bank yet. */
export function SaveQuestionsButton({ questions, subjectId, level }: { questions: Question[]; subjectId: ID; level?: string }) {
  const [open, setOpen] = useState(false);
  const left = questions.filter((q) => !q.bankId);
  if (left.length === 0) return null;
  return (
    <div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <LibraryBig /> Save questions to bank
      </Button>
      <SaveToBankDialog questions={open ? left : null} subjectId={subjectId} level={level} linkThem onClose={() => setOpen(false)} />
    </div>
  );
}
