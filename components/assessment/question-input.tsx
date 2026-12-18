"use client";

import { FileUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { MathText } from "@/components/common/math-text";
import { ZoomableImage } from "@/components/common/zoomable-image";
import { DragWordsInput, MatchingInput, OrderingInput } from "@/components/assessment/drag-inputs";
import { parseList, parseMap, questionLabel, wordBank } from "@/lib/questions";
import type { Question } from "@/lib/types";
import { cn } from "@/lib/utils";

/** How a student answers each kind of question (spec section 37.1), in the demo and on the server. */

export function FilePicker({ file, onFile }: { file: File | null; onFile: (f: File | null) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 text-sm hover:bg-muted/50">
      <FileUp className="size-5 text-primary" />
      <span className="flex-1">{file ? `${file.name} (${(file.size / 1024).toFixed(0)} KB)` : "Upload a file — PDF, Word or image"}</span>
      <Input type="file" className="hidden" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      <span className="text-xs text-primary">{file ? "Change" : "Browse"}</span>
    </label>
  );
}

/** Options are shown in `optionOrder` (indices into q.options); answers always store the original index. */
export function QuestionInput({ q, index, value, onChange, onFile, file, optionOrder }: { q: Question; index: number; value: string; onChange: (v: string) => void; onFile: (f: File | null) => void; file: File | null; optionOrder: number[] }) {
  const picked = new Set(q.type === "multi_select" ? parseList<number>(value) : []);
  const pictures = (q.optionImages ?? []).some(Boolean);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-start gap-2 text-base">
          <span className="text-muted-foreground">{index + 1}.</span> <MathText className="flex-1 font-normal" text={q.type === "drag_words" ? "Drag the words into the blanks." : q.prompt} />
        </CardTitle>
        <CardDescription>
          {questionLabel(q.type)} · {q.marks} marks{q.type === "multi_select" ? " · select all that apply" : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {q.image && <ZoomableImage src={q.image} alt={q.imageAlt} className="mb-4 block w-fit" />}
        {q.type === "mcq" && (
          <RadioGroup value={value} onValueChange={(v) => onChange(String(v))} className={pictures ? "grid grid-cols-2 gap-2" : "gap-2"}>
            {optionOrder.map((i, pos) => (
              <label key={i} className={cn("flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 text-sm", pictures ? "flex-col" : "items-center", value === String(i) && "border-primary bg-accent/50 ring-1 ring-primary")}>
                {q.optionImages?.[i] && <ZoomableImage src={q.optionImages[i]!} alt={q.options![i] || `Option ${String.fromCharCode(65 + pos)}`} cornerOnly />}
                <span className="flex items-center gap-3">
                  <RadioGroupItem value={String(i)} /> <span className="font-medium text-muted-foreground">{String.fromCharCode(65 + pos)}.</span> <MathText text={q.options![i]!} />
                </span>
              </label>
            ))}
          </RadioGroup>
        )}
        {q.type === "multi_select" && (
          <div className={pictures ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
            {optionOrder.map((i, pos) => (
              <label key={i} className={cn("flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 text-sm", pictures ? "flex-col" : "items-center", picked.has(i) && "border-primary bg-accent/50 ring-1 ring-primary")}>
                {q.optionImages?.[i] && <ZoomableImage src={q.optionImages[i]!} alt={q.options![i] || `Option ${String.fromCharCode(65 + pos)}`} cornerOnly />}
                <span className="flex items-center gap-3">
                  <Checkbox checked={picked.has(i)} onCheckedChange={() => onChange(JSON.stringify(picked.has(i) ? [...picked].filter((x) => x !== i) : [...picked, i].sort((x, y) => x - y)))} />
                  <span className="font-medium text-muted-foreground">{String.fromCharCode(65 + pos)}.</span> <MathText text={q.options![i]!} />
                </span>
              </label>
            ))}
          </div>
        )}
        {q.type === "true_false" && (
          <RadioGroup value={value} onValueChange={(v) => onChange(String(v))} className="grid grid-cols-2 gap-2">
            {["true", "false"].map((v) => (
              <label key={v} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm", value === v && "border-primary bg-accent/50")}>
                <RadioGroupItem value={v} /> {v === "true" ? "True" : "False"}
              </label>
            ))}
          </RadioGroup>
        )}
        {(q.type === "short_answer" || q.type === "fill_blank") && <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Your answer" />}
        {q.type === "numeric" && <Input value={value} numeric="signed" onChange={(e) => onChange(e.target.value)} placeholder="Enter a number" className="max-w-48" />}
        {(q.type === "long_answer" || q.type === "essay") && <Textarea rows={q.type === "essay" ? 10 : 5} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Your answer" />}
        {q.type === "matching" && <MatchingInput id={q.id} pairs={q.pairs ?? []} value={parseMap(value)} onChange={(m) => onChange(JSON.stringify(m))} />}
        {q.type === "ordering" && <OrderingInput id={q.id} items={q.options ?? []} value={parseList<number>(value)} onChange={(o) => onChange(JSON.stringify(o))} />}
        {q.type === "drag_words" && <DragWordsInput prompt={q.prompt} bank={wordBank(q)} value={parseList<string | null>(value)} onChange={(w) => onChange(JSON.stringify(w))} />}
        {q.type === "file" && <FilePicker file={file} onFile={onFile} />}
      </CardContent>
    </Card>
  );
}
