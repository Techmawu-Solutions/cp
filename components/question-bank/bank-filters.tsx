"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { DIFFICULTIES, type BankFilter } from "@/lib/question-bank";
import { QUESTION_TYPES } from "@/lib/questions";
import { BANK_PAGE, type BankSummary } from "@/lib/sources/question-bank";
import { Button } from "@/components/ui/button";
import type { Difficulty, QuestionType } from "@/lib/types";

const ALL = "all";

/** The bank's filters, one row that wraps. `hide` leaves out what the place already fixes. */
export function BankFilters({ filter, onChange, summary, hide = [] }: { filter: BankFilter; onChange: (f: BankFilter) => void; summary: BankSummary; hide?: ("search" | "subject" | "difficulty")[] }) {
  const topics = filter.subjectId ? (summary.subjects.find((s) => s.id === filter.subjectId)?.topics ?? []) : [...new Set(summary.subjects.flatMap((s) => s.topics))].sort((a, b) => a.localeCompare(b));
  const set = (patch: Partial<BankFilter>) => onChange({ ...filter, ...patch });
  const pick = (v: string) => (v === ALL ? undefined : v);
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {!hide.includes("search") && (
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={filter.q ?? ""} onChange={(e) => set({ q: e.target.value })} placeholder="Search questions" aria-label="Search questions" maxLength={100} />
        </div>
      )}
      {!hide.includes("subject") && (
        <AppSelect aria-label="Subject" value={filter.subjectId ?? ALL} onChange={(v) => set({ subjectId: pick(v), topic: undefined })} options={[{ value: ALL, label: "All subjects" }, ...summary.subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.questions})` }))]} />
      )}
      <AppSelect aria-label="Topic" value={filter.topic ?? ALL} onChange={(v) => set({ topic: pick(v) })} options={[{ value: ALL, label: "All topics" }, ...topics.map((t) => ({ value: t, label: t }))]} />
      <AppSelect aria-label="Year group" value={filter.level ?? ALL} onChange={(v) => set({ level: pick(v) })} options={[{ value: ALL, label: "All year groups" }, ...summary.levels.map((l) => ({ value: l, label: l }))]} />
      {!hide.includes("difficulty") && <AppSelect aria-label="Difficulty" value={filter.difficulty ?? ALL} onChange={(v) => set({ difficulty: pick(v) as Difficulty | undefined })} options={[{ value: ALL, label: "Any difficulty" }, ...DIFFICULTIES]} />}
      <AppSelect aria-label="Question type" value={filter.type ?? ALL} onChange={(v) => set({ type: pick(v) as QuestionType | undefined })} options={[{ value: ALL, label: "All question types" }, ...QUESTION_TYPES.map((t) => ({ value: t.value, label: t.label }))]} />
    </div>
  );
}

export function BankPages({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / BANK_PAGE));
  if (last === 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        Page {page} of {last}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={page >= last} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
