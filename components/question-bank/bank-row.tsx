"use client";

import { useState } from "react";
import { ChevronDown, ImageIcon, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { MathText } from "@/components/common/math-text";
import { QuestionPreview } from "@/components/assessment/question-preview";
import { DIFFICULTIES } from "@/lib/question-bank";
import { questionLabel } from "@/lib/questions";
import type { BankRow } from "@/lib/sources/question-bank";
import { cn } from "@/lib/utils";

/** "Used in 3 assessments · students earned 64% of the marks", each a whole sentence so every language has its own. */
function usedLine({ used, percent }: BankRow): string {
  if (used === 0) return "Not used yet";
  if (percent == null) return used === 1 ? "Used in 1 assessment" : `Used in ${used} assessments`;
  return used === 1 ? `Used in 1 assessment · students earned ${percent}% of the marks` : `Used in ${used} assessments · students earned ${percent}% of the marks`;
}

/** One question of the bank: its text, what it is about, how it did, and the whole question when opened. */
export function BankRowItem({ row, checked, onCheck, disabled, note, menu }: { row: BankRow; checked: boolean; onCheck: (on: boolean) => void; disabled?: boolean; note?: string; menu?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const q = row.question;
  return (
    <div className={cn("flex items-start gap-3 p-3", disabled && "opacity-60")}>
      <Checkbox className="mt-1" checked={checked} disabled={disabled} onCheckedChange={(on) => onCheck(!!on)} aria-label="Select question" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <button type="button" className="flex w-full items-start gap-2 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <MathText className={cn("min-w-0 flex-1 text-sm break-words", !open && "line-clamp-2")} text={q.prompt || "(picture)"} />
          <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{questionLabel(q.type)}</Badge>
          <Badge variant="outline">{DIFFICULTIES.find((d) => d.value === row.difficulty)?.label}</Badge>
          <Badge variant="secondary" data-no-translate>
            {row.subjectName}
          </Badge>
          {row.topic && (
            <Badge variant="secondary" data-no-translate>
              {row.topic}
            </Badge>
          )}
          {row.level && (
            <Badge variant="secondary" data-no-translate>
              {row.level}
            </Badge>
          )}
          {(q.image || q.optionImages?.some(Boolean)) && (
            <Badge variant="outline" className="gap-1">
              <ImageIcon className="size-3" /> Picture
            </Badge>
          )}
          {row.shared && (
            <Badge variant="outline" className="gap-1">
              <Users className="size-3" /> Shared
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {note ? <span className="font-medium">{note} · </span> : null}
          <span>{usedLine(row)}</span>
          {!row.mine && row.ownerName && (
            <span>
              {" "}
              · <span data-no-translate>{row.ownerName}</span>
            </span>
          )}
        </p>
        {open && <QuestionPreview q={q} />}
      </div>
      {menu}
    </div>
  );
}
