"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ClipboardPaste, Copy, Download, FileSpreadsheet, FileText, FileType2, Info, Loader2, Sigma, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/errors";
import { downloadTemplate, parseFile } from "@/lib/import-files";
import { QUESTION_IMPORT_COLUMNS, QUESTION_TEMPLATE_ROWS, rowsToQuestions, type ImportedQuestion } from "@/lib/question-import";
import { PAPER_TEMPLATE, parseQuestionPaper } from "@/lib/question-paper";
import { questionLabel } from "@/lib/questions";
import { MathText } from "@/components/common/math-text";
import { MathDialog } from "@/components/classroom/math-dialog";
import { downloadBlob, uid } from "@/lib/helpers";
import { imageToDataUrl } from "@/lib/images";
import type { Question } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The ways questions come in (spec section 27.6), as on the old LMS's import
 * page: a spreadsheet with a row per question, a question paper typed in Word
 * or saved as text, or questions pasted in.
 */
const METHODS = {
  sheet: { label: "Spreadsheet", hint: "Excel, one question per row", icon: FileSpreadsheet, accept: ".csv,.xlsx", ext: /\.(csv|xlsx)$/i, wrongFile: "Upload an Excel file (.xlsx)." },
  word: { label: "Word document", hint: "A question paper typed in Word, equations and pictures included", icon: FileType2, accept: ".docx", ext: /\.docx$/i, wrongFile: "Choose a Word document (.docx). Save older .doc files as .docx first." },
  text: { label: "Text file", hint: "A question paper saved as plain text (.txt)", icon: FileText, accept: ".txt", ext: /\.txt$/i, wrongFile: "Choose a .txt file" },
  paste: { label: "Paste questions", hint: "Copy questions from anywhere and paste them in", icon: ClipboardPaste, accept: "", ext: /$^/, wrongFile: "" },
} as const;
type Method = keyof typeof METHODS;

/** A picture from a Word document, shrunk as the builder shrinks an upload, so questions stay light on phones. */
async function shrink(dataUrl: string, maxDim: number): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob();
  return imageToDataUrl(new File([blob], "picture", { type: blob.type }), maxDim);
}

/** Imports questions of every type from a spreadsheet, a Word or text question paper, or pasted text into the assessment builder. */
export function QuestionImportDialog({ open, onOpenChange, onImport }: { open: boolean; onOpenChange: (o: boolean) => void; onImport: (qs: Question[]) => void }) {
  const [method, setMethod] = useState<Method>("sheet");
  const [source, setSource] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportedQuestion[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [pasted, setPasted] = useState("");
  const [marks, setMarks] = useState("2");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  // The equation builder: teachers make the maths with buttons and paste it into the file.
  const [mathOpen, setMathOpen] = useState(false);
  const [equation, setEquation] = useState<string | null>(null);
  const copyEquation = (cell: string) =>
    navigator.clipboard.writeText(cell).then(
      () => toast.success("Equation copied — paste it where the maths goes"),
      () => toast.message("Select the equation below, copy it and paste it where the maths goes"),
    );
  const input = useRef<HTMLInputElement>(null);
  const valid = parsed.filter((p) => p.question && p.errors.length === 0);
  const invalid = parsed.length - valid.length;
  const defaultMarks = Number(marks) > 0 ? Number(marks) : 2;
  const M = METHODS[method];
  // A spreadsheet is taken whole or not at all, like every template (spec section 23.1).
  const refused = method === "sheet" && invalid > 0;

  const reset = () => (setSource(null), setParsed([]), setNotes([]));
  const show = (name: string, questions: ImportedQuestion[], extra: string[] = []) => {
    if (questions.length === 0) return toast.error(extra[0] ?? "No questions were found");
    setSource(name);
    setParsed(questions);
    setNotes(extra);
  };

  const readPaper = (name: string, text: string, images: Record<string, string> = {}, extra: string[] = []) => {
    const { questions, notes: paperNotes } = parseQuestionPaper(text, () => uid("q"), defaultMarks, images);
    show(name, questions, [...paperNotes, ...extra]);
  };

  const load = async (f: File) => {
    if (!M.ext.test(f.name)) return toast.error(M.wrongFile);
    setBusy(true);
    try {
      if (method === "sheet") {
        const rows = await parseFile(f, "questions");
        if (rows.length === 0) return toast.error("That file has no question rows");
        if (!("type" in rows[0]!) || !("question" in rows[0]!)) return toast.error("The file needs “type” and “question” columns — download the template to see the format");
        show(f.name, rowsToQuestions(rows, () => uid("q"), defaultMarks));
      } else if (method === "word") {
        const { readDocx } = await import("@/lib/docx-paper");
        const paper = readDocx(new Uint8Array(await f.arrayBuffer()));
        const images: Record<string, string> = {};
        // Option pictures are drawn smaller than question pictures, as in the builder.
        const inOption = new Set([...paper.text.matchAll(/^\s*\(?[a-h][.)].*\[\[picture:(\d+)\]\]/gim)].map((m) => m[1]!));
        for (const [k, src] of Object.entries(paper.images)) images[k] = await shrink(src, inOption.has(k) ? 700 : 1200).catch(() => src);
        const extra: string[] = [];
        // Whole sentences, so each language has its own.
        if (paper.equations === 1) extra.push("1 Word equation was read. Check it shows as in your document.");
        else if (paper.equations > 1) extra.push(`${paper.equations} Word equations were read. Check they show as in your document.`);
        if (paper.skippedPictures === 1) extra.push("1 picture couldn't be read and was left out.");
        else if (paper.skippedPictures > 1) extra.push(`${paper.skippedPictures} pictures couldn't be read and were left out.`);
        if (paper.skippedPictures > 0) extra.push("Equations made with the old MathType add-in are pictures: redo them with Insert > Equation in Word, or add them in the builder.");
        readPaper(f.name, paper.text, images, extra);
      } else readPaper(f.name, await f.text());
    } catch (e) {
      toast.error(errorText(e, "Couldn't read that file"));
    } finally {
      setBusy(false);
    }
  };

  const templates: { label: string; run: () => void }[] =
    method === "sheet"
      ? [
          { label: "Excel (.xlsx)", run: () => void downloadTemplate("question-import-template", "questions", QUESTION_IMPORT_COLUMNS, QUESTION_TEMPLATE_ROWS) },
        ]
      : [
          {
            label: "Word (.docx)",
            run: () =>
              void import("@/lib/docx-paper").then(({ questionPaperDocx }) => downloadBlob(new Blob([questionPaperDocx() as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), "question-paper-template.docx")),
          },
          { label: "Text (.txt)", run: () => downloadBlob(new Blob([PAPER_TEMPLATE], { type: "text/plain;charset=utf-8" }), "question-paper-template.txt") },
        ];

  return (
    <Dialog open={open} onOpenChange={(o) => (onOpenChange(o), !o && (reset(), setPasted("")))}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Import questions</DialogTitle>
          <DialogDescription>Bring in questions from a spreadsheet, a Word or text question paper, or by pasting them. You check every question before it is added.</DialogDescription>
        </DialogHeader>

        {!source ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="How to import">
              {(Object.keys(METHODS) as Method[]).map((m) => {
                const I = METHODS[m].icon;
                return (
                  <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)} className={cn("flex flex-col items-start gap-1 rounded-lg border p-3 text-left", method === m ? "border-primary bg-accent" : "hover:bg-muted")}>
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <I className="size-4 text-primary" /> {METHODS[m].label}
                    </span>
                    <span className="text-xs text-muted-foreground">{METHODS[m].hint}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-3">
                {method === "paste" ? (
                  <div className="space-y-2">
                    <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={12} placeholder={PAPER_TEMPLATE.split("\n\n").slice(0, 2).join("\n\n")} className="font-mono text-xs" aria-label="Questions" />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={!pasted.trim()} onClick={() => readPaper("Pasted questions", pasted)}>
                        Check the questions
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setPasted(PAPER_TEMPLATE)}>
                        Use the example
                      </Button>
                    </div>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => (e.preventDefault(), setDragging(true))}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const f = e.dataTransfer.files[0];
                      if (f) void load(f);
                    }}
                    className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center hover:bg-muted/50", dragging && "border-primary bg-primary/5")}
                  >
                    {busy ? <Loader2 className="size-8 animate-spin text-primary" /> : <UploadCloud className="size-8 text-primary" />}
                    <span className="font-medium">Drop a file here or browse</span>
                    <span className="text-xs text-muted-foreground">{method === "sheet" ? <>.xlsx — columns: {QUESTION_IMPORT_COLUMNS.join(", ")}</> : method === "word" ? ".docx" : ".txt"}</span>
                    {method === "sheet" && <span className="text-xs text-muted-foreground">Only the template downloaded from this page can be uploaded. Keep its headings as they are.</span>}
                    <input key={method} ref={input} type="file" accept={M.accept} className="hidden" onChange={(e) => (e.target.files?.[0] && load(e.target.files[0]), (e.target.value = ""))} />
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label htmlFor="import-marks" className="text-muted-foreground">
                    Marks for a question that doesn&apos;t give its own
                  </label>
                  <Input id="import-marks" numeric="decimal" className="h-8 w-20" value={marks} onChange={(e) => setMarks(e.target.value)} />
                  <span className="text-xs text-muted-foreground">Essays and file uploads get at least 10.</span>
                </div>
              </div>

              <Guide method={method} onBuild={() => setMathOpen(true)} equation={equation} onCopy={copyEquation} />
            </div>
          </div>
        ) : (
          <Preview source={source} parsed={parsed} notes={notes} valid={valid.length} invalid={invalid} refused={refused} onBack={reset} />
        )}

        <DialogFooter className="sm:justify-between">
          {!source ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" />}>
                <Download /> Download template
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {templates.map((t) => (
                  <DropdownMenuItem key={t.label} onClick={t.run}>
                    {t.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span />
          )}
          <Button
            disabled={valid.length === 0 || refused}
            onClick={() => {
              onImport(valid.map((p) => p.question!));
              toast.success(`${valid.length} question${valid.length === 1 ? "" : "s"} imported${invalid ? ` · ${invalid} skipped` : ""}`);
              onOpenChange(false);
              reset();
              setPasted("");
            }}
          >
            Import {valid.length > 0 ? valid.length : ""} question{valid.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
        <MathDialog
          open={mathOpen}
          onOpenChange={setMathOpen}
          forText
          color="#111827"
          initial={equation ? equation.slice(1, -1) : ""}
          action="Copy the equation"
          note="Copy it, then paste it where the maths goes: a question, an option or an answer."
          onInsert={(tex) => {
            const cell = `$${tex}$`;
            setEquation(cell);
            void copyEquation(cell);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** How to lay out the file for the chosen method, with the equation builder for text that can't hold Word equations. */
function Guide({ method, onBuild, equation, onCopy }: { method: Method; onBuild: () => void; equation: string | null; onCopy: (e: string) => void }) {
  const maths: ReactNode =
    method === "word" ? (
      <li>
        <b>Equations</b>: put them in with <b>Insert &gt; Equation</b> in Word, as you normally would. They come through as equations, and you see each one before importing. Pictures pasted into a question or an option come through too.
      </li>
    ) : (
      <li>
        <b>Equations</b>: choose <b>Build an equation</b>, make it with the buttons, then paste it in. It goes between dollar signs: <code data-no-translate>{"$\\frac{1}{2}$"}</code> shows as <MathText text={"$\\frac{1}{2}$"} />. Symbols typed as text, such as x², √ and π, work too.
      </li>
    );
  return (
    <div className="min-w-0 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
      <p className="mb-1 font-medium text-foreground">How to lay out the questions</p>
      {method === "sheet" ? (
        <ul className="list-disc space-y-0.5 pl-4">
          <li>
            <b>type</b>: mcq, multi_select, true_false, fill_blank, numeric, matching, ordering, drag_words, short_answer, long_answer, essay or file.
          </li>
          <li>
            <b>options</b>, separated by <code>|</code>: the choices; ordering items in the correct order; matching pairs as <code>term=match</code>; extra wrong words for drag_words.
          </li>
          <li>
            <b>answer</b>: a letter such as <code>B</code> (or <code>A,C</code> for multi_select), true/false, the text (use <code>|</code> for alternatives), a number, or the word for each blank separated by <code>|</code>.
          </li>
          <li>
            Mark gaps in fill_blank and drag_words questions with <code>______</code>.
          </li>
          {maths}
          <li>An equation may hold | and = without splitting the options.</li>
          <li>
            Add a picture to a question with an optional <b>image</b> column holding a web link. The template has an example of every type, including equations.
          </li>
        </ul>
      ) : (
        <>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>
              Number each question: <code>1.</code> or <code>1)</code>. Word&apos;s automatic numbering works too.
            </li>
            <li>
              Letter the options <code>A.</code> to <code>H.</code>, one per line or several on one line.
            </li>
            <li>
              Then <code>Answer: B</code> (<code>Answer: A, C</code> when several are right). Add <code>Marks: 2</code> or end the question with <code>[2 marks]</code>.
            </li>
            <li>
              The type is worked out: options make a choice question, <code>term = match</code> options a matching one, True or False a true/false one, <code>______</code> a fill-in-the-blank, a number a numeric one, other answers a short answer, and no answer an essay. Or say it: <code>Type: ordering</code>.
            </li>
            {maths}
          </ul>
          <pre className="mt-2 max-h-40 overflow-auto rounded border bg-background p-2 font-mono text-[11px] leading-snug text-foreground" data-no-translate>
            {PAPER_TEMPLATE.split("\n\n").slice(0, 2).join("\n\n")}
          </pre>
        </>
      )}
      {method !== "word" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={onBuild}>
            <Sigma /> Build an equation
          </Button>
          {equation && (
            <>
              <code className="max-w-full truncate rounded border bg-background px-2 py-1 text-foreground select-all" data-no-translate>
                {equation}
              </code>
              <Button size="sm" variant="ghost" onClick={() => onCopy(equation)}>
                <Copy /> Copy
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** What was found, before anything is added: each question as students will see it, its answer marked, and any problem. */
function Preview({ source, parsed, notes, valid, invalid, refused, onBack }: { source: string; parsed: ImportedQuestion[]; notes: string[]; valid: number; invalid: number; refused: boolean; onBack: () => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <FileSpreadsheet className="size-4 text-primary" /> <span className="font-medium" data-no-translate>
          {source}
        </span>
        <span className="text-muted-foreground">
          · {parsed.length} found · {valid} ready{invalid > 0 && <>, {invalid} with problems{refused ? "" : " (skipped)"}</>}
        </span>
        <Button size="xs" variant="ghost" className="ml-auto" onClick={onBack}>
          Go back
        </Button>
      </div>
      {refused && <p className="rounded-lg border border-destructive/40 p-2 text-sm text-destructive">{invalid === 1 ? "Upload refused: 1 row has a mistake" : `Upload refused: ${invalid} rows have mistakes`}. <span>Correct the rows below in your file, then upload it again.</span></p>}
      {notes.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-800 dark:text-amber-300">
          {notes.map((n) => (
            <li key={n} className="flex gap-1.5">
              <Info className="mt-0.5 size-3.5 shrink-0" /> {n}
            </li>
          ))}
        </ul>
      )}
      <div className="max-h-[52vh] divide-y overflow-y-auto rounded-lg border">
        {parsed.map((p, i) => (
          <div key={`${p.row}-${i}`} className={cn("flex items-start gap-3 px-3 py-2 text-sm", p.errors.length > 0 && "bg-red-500/5")}>
            {p.errors.length === 0 ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" />}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words">{p.question?.prompt ? <MathText text={p.question.prompt} /> : <em className="text-muted-foreground">No question text</em>}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- picture from the file, before it is stored */}
              {p.question?.image && <img src={p.question.image} alt="" className="max-h-28 rounded border" />}
              {p.question && <Answer q={p.question} />}
              <p className="text-xs text-muted-foreground">
                {source.endsWith("questions") || /\.(docx|txt)$/i.test(source) ? <>Question {p.row}</> : <>Row {p.row}</>}
                {p.question && (
                  <>
                    {" "}
                    · {questionLabel(p.question.type)} · {p.question.marks} marks
                  </>
                )}
              </p>
              {p.errors.length > 0 && <p className="text-xs text-red-700 dark:text-red-400">{p.errors.join(" · ")}</p>}
              {(p.warnings?.length ?? 0) > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{p.warnings!.join(" · ")}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The options with the right ones ticked, or the expected answer. */
function Answer({ q }: { q: Question }) {
  const right = new Set(q.type === "mcq" ? [q.answer ?? ""] : q.type === "multi_select" ? (q.answers ?? []) : []);
  if ((q.type === "mcq" || q.type === "multi_select" || q.type === "ordering") && q.options?.length)
    return (
      <ol className="space-y-0.5 text-xs">
        {q.options.map((o, i) => (
          <li key={i} className={cn("flex items-center gap-1.5", right.has(String(i)) && "font-medium text-emerald-700 dark:text-emerald-400")}>
            <span className="w-4 shrink-0 text-muted-foreground">{q.type === "ordering" ? `${i + 1}.` : `${String.fromCharCode(65 + i)}.`}</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- picture from the file, before it is stored */}
            {q.optionImages?.[i] && <img src={q.optionImages[i]!} alt="" className="max-h-12 rounded border" />}
            <MathText text={o} />
            {right.has(String(i)) && <CheckCircle2 className="size-3.5 shrink-0" aria-label="Correct" />}
          </li>
        ))}
      </ol>
    );
  if (q.type === "matching")
    return (
      <ul className="space-y-0.5 text-xs">
        {(q.pairs ?? []).map((p, i) => (
          <li key={i}>
            <MathText text={p.left} /> → <MathText text={p.right} />
          </li>
        ))}
      </ul>
    );
  const answer = q.type === "drag_words" ? (q.answers ?? []).join(", ") : q.type === "true_false" ? (q.answer === "true" ? "True" : "False") : (q.answer ?? "");
  if (!answer) return null;
  return (
    <p className="text-xs text-emerald-700 dark:text-emerald-400">
      Answer: <MathText text={answer} />
    </p>
  );
}
