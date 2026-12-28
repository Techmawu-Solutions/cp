"use client";

import { useDeferredValue, useState } from "react";
import { Dices } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { BankFilters, BankPages } from "@/components/question-bank/bank-filters";
import { BankRowItem } from "@/components/question-bank/bank-row";
import { copyFromBank, type BankFilter, type PickCounts } from "@/lib/question-bank";
import { useBankChanges, useBankList, useBankSummary, type BankRow, type BankSummary } from "@/lib/sources/question-bank";
import { useRun } from "@/lib/use-run";
import type { ID, Question } from "@/lib/types";

interface PickerProps {
  /** The course's subject, to start with. */
  subjectId?: ID;
  courseIds: ID[];
  /** Bank questions already in the paper. */
  already: ID[];
  onPick: (qs: Question[]) => void;
}

/** Questions from the bank for an assessment (spec section 37.3): several chosen by hand, or picked at random. */
export function BankPickerDialog({ open, onOpenChange, ...props }: PickerProps & { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">{open && <Picker {...props} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

const added = (n: number) => (n === 1 ? "1 question added" : `${n} questions added`);

function Picker({ subjectId, courseIds, already, onPick, onClose }: PickerProps & { onClose: () => void }) {
  const summary = useBankSummary();
  const own = summary.subjects.some((s) => s.id === subjectId) ? subjectId : undefined;
  const take = (rows: BankRow[]) => (onPick(rows.map(copyFromBank)), onClose());
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add from question bank</DialogTitle>
        <DialogDescription>Questions are copied, so changing them here or in the bank later never changes the other.</DialogDescription>
      </DialogHeader>
      {summary.state.pending || summary.state.error ? (
        <PageLoading state={summary.state} />
      ) : summary.total === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Your question bank is empty. Save questions from an assessment, or add them on the Question Bank page.</p>
      ) : (
        <Tabs defaultValue="choose">
          <TabsList variant="line" className="mb-3">
            <TabsTrigger value="choose">Choose questions</TabsTrigger>
            <TabsTrigger value="random">Pick at random</TabsTrigger>
          </TabsList>
          <TabsContent value="choose">
            <Choose summary={summary} start={own} already={already} onTake={(rows) => (take(rows), toast.success(added(rows.length)))} />
          </TabsContent>
          <TabsContent value="random">
            <AtRandom summary={summary} start={own} courseIds={courseIds} already={already} onTake={take} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function Choose({ summary, start, already, onTake }: { summary: BankSummary; start?: ID; already: ID[]; onTake: (rows: BankRow[]) => void }) {
  const [filter, setFilter] = useState<BankFilter>({ subjectId: start });
  const [page, setPage] = useState(1);
  const wanted = useDeferredValue(filter);
  const list = useBankList(wanted, page);
  // Ticks stay while the filters and pages change, in the order they were made.
  const [chosen, setChosen] = useState<Map<ID, BankRow>>(new Map());
  const toggle = (r: BankRow, on: boolean) =>
    setChosen((was) => {
      const next = new Map(was);
      if (on) next.set(r.id, r);
      else next.delete(r.id);
      return next;
    });
  return (
    <div className="space-y-3">
      <BankFilters filter={filter} onChange={(f) => (setFilter(f), setPage(1))} summary={summary} />
      {list.state.pending || list.state.error ? (
        <PageLoading state={list.state} />
      ) : (
        <div className="max-h-[45vh] divide-y overflow-y-auto rounded-lg border">
          {list.rows.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No questions match.</p>}
          {list.rows.map((r) => (
            <BankRowItem key={r.id} row={r} checked={chosen.has(r.id)} onCheck={(on) => toggle(r, on)} disabled={already.includes(r.id)} note={already.includes(r.id) ? "Already in this assessment" : undefined} />
          ))}
        </div>
      )}
      <BankPages page={page} total={list.total} onPage={setPage} />
      <DialogFooter>
        <Button disabled={chosen.size === 0} onClick={() => onTake([...chosen.values()])}>
          {chosen.size === 0 ? "Add questions" : chosen.size === 1 ? "Add 1 question" : `Add ${chosen.size} questions`}
        </Button>
      </DialogFooter>
    </div>
  );
}

const COUNTS: { key: keyof PickCounts; label: string }[] = [
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
  { key: "any", label: "Any difficulty" },
];

function AtRandom({ summary, start, courseIds, already, onTake }: { summary: BankSummary; start?: ID; courseIds: ID[]; already: ID[]; onTake: (rows: BankRow[]) => void }) {
  const [filter, setFilter] = useState<BankFilter>({ subjectId: start ?? (summary.subjects.length === 1 ? summary.subjects[0]!.id : undefined) });
  const [counts, setCounts] = useState<PickCounts>({ easy: 0, medium: 0, hard: 0, any: 0 });
  const [fresh, setFresh] = useState(true);
  const { pick } = useBankChanges();
  const [busy, run] = useRun();
  const total = counts.easy + counts.medium + counts.hard + counts.any;
  const go = () =>
    run(async () => {
      const rows = await pick({ filter: { ...filter, subjectId: filter.subjectId! }, counts, already, freshFor: fresh ? courseIds : [] });
      if (rows.length === 0) return void toast.error("No questions match. Try another topic, or allow questions the class has had.");
      onTake(rows);
      if (rows.length < total) toast.message(`Only ${rows.length} of the ${total} questions you asked for were found. They were added.`);
      else toast.success(added(rows.length));
    });
  return (
    <div className="space-y-4">
      <Field label="Subject" required>
        <AppSelect value={filter.subjectId} onChange={(id) => setFilter({ ...filter, subjectId: id, topic: undefined })} options={summary.subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.questions})` }))} placeholder="Select" />
      </Field>
      <BankFilters filter={filter} onChange={setFilter} summary={summary} hide={["search", "subject", "difficulty"]} />
      <div>
        <p className="mb-2 text-sm font-medium">How many questions?</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COUNTS.map((c) => (
            <Field key={c.key} label={c.label} htmlFor={`pick-${c.key}`}>
              <Input id={`pick-${c.key}`} numeric="integer" min={0} max={100} value={counts[c.key] || ""} onChange={(e) => setCounts({ ...counts, [c.key]: Math.min(100, Math.max(0, Math.floor(Number(e.target.value)) || 0)) })} placeholder="0" />
            </Field>
          ))}
        </div>
      </div>
      {courseIds.length > 0 && (
        <label className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <span>
            <span className="block text-sm font-medium">Only questions the class hasn&apos;t had</span>
            <span className="text-xs text-muted-foreground">Leaves out questions from the bank that are in another of the class&apos;s assessments.</span>
          </span>
          <Switch checked={fresh} onCheckedChange={setFresh} />
        </label>
      )}
      <DialogFooter>
        <Button disabled={busy || !filter.subjectId || total === 0} onClick={() => void go()}>
          <Dices /> {busy ? "Picking…" : "Pick and add"}
        </Button>
      </DialogFooter>
    </div>
  );
}
