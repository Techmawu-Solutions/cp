"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { MistakeTable, downloadMistakes, headingName, type Mistake } from "@/components/tables/mistakes";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api/client";
import { errorText } from "@/lib/errors";
import { parseFile, placesOf, type ImportFile } from "@/lib/import-files";

export interface ImportIssue {
  field: string;
  message: string;
  /** "warning" is shown but doesn't block the row from importing. "review" blocks it until someone chooses to import it anyway. */
  kind?: "error" | "duplicate" | "review" | "warning";
}

/** The progress sits under a long preview: bring it into sight once, when it appears. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" });

/** Rows shown on screen. Past this, those needing attention come first. */
const SHOWN = 200;

const STEPS = ["Choose file", "Preview", "Import"];

/**
 * Bulk import flow (spec section 23): Choose → Check → Preview → Correct →
 * Import. Nothing is saved before Import is pressed. A file with a mistake in any row is refused whole: the
 * mistakes are listed, and nothing is written until they are corrected.
 */
export function ImportWizard<T extends Record<string, string>>({
  kind,
  columns,
  requiredColumns,
  validate,
  check,
  recheck,
  progress,
  previewColumns,
  onConfirm,
  entityLabel,
  renderStatus,
  extraOptions,
  aliases,
  prepare,
}: {
  /** Which of our templates this import takes. */
  kind: ImportFile;
  columns: string[];
  requiredColumns: string[];
  /** The checks, in the browser. */
  validate?: (rows: T[]) => ImportIssue[][];
  /** The checks, on the server: asked when the file is chosen and again when a row is removed. */
  check?: (rows: T[]) => Promise<ImportIssue[][]>;
  /** The choices outside the file that the server's checks depend on; a change asks again. */
  recheck?: string;
  /** How many records have been written, while the server imports them; `waiting` while other imports go first. */
  progress?: { done: number; total: number; waiting?: boolean } | null;
  previewColumns: { key: string; label: string }[];
  /** `approved`: the rows someone said are a different person. */
  onConfirm: (rows: T[], approved: ReadonlySet<T>) => unknown;
  entityLabel: string;
  renderStatus: (issues: ImportIssue[]) => React.ReactNode;
  extraOptions?: React.ReactNode;
  /** Other header names accepted for a column, in snake_case (e.g. jhs_index_number ← bece_index_number). */
  aliases?: Record<string, string[]>;
  /** Rewrites each row after headers are matched, before it is checked: capitals, phone numbers, derived fields. */
  prepare?: (row: T) => T;
}) {
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<T[]>([]);
  /** Where each row came from, by row: its number in the file and what was typed in it. */
  const [source, setSource] = useState<Map<T, { line: number; typed: Record<string, string> }>>(new Map());
  const [letters, setLetters] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** Rows someone looked at and chose to import although they may already exist. */
  const [approved, setApproved] = useState<Set<T>>(new Set());
  const input = useRef<HTMLInputElement>(null);

  // By row, so a row removed takes its own answer with it while the rest are checked again.
  const [answers, setAnswers] = useState<Map<T, ImportIssue[]>>(new Map());
  const asked = useRef(0);
  const ask = async (list: T[]) => {
    if (!check) return;
    const turn = ++asked.current;
    const found = await check(list);
    if (turn === asked.current) setAnswers(new Map(list.map((r, i) => [r, found[i] ?? []])));
  };

  const issues = useMemo(() => (validate ? validate(rows) : rows.map((r) => answers.get(r) ?? [])), [rows, validate, answers]);
  const blocking = (list: ImportIssue[]) => list.some((i) => i.kind !== "warning");
  const reviewOnly = (list: ImportIssue[]) => blocking(list) && list.every((i) => i.kind === "review" || i.kind === "warning");
  const stopped = (i: number) => blocking(issues[i]!) && !(reviewOnly(issues[i]!) && approved.has(rows[i]!));
  const invalidCount = rows.filter((_, i) => stopped(i)).length;
  const warningCount = issues.filter((l) => !blocking(l) && l.length > 0).length;
  const refused = invalidCount > 0;
  // Every column with something in it or something wrong with it, so what is saved is what was seen.
  const shown = [
    ...previewColumns,
    ...Object.keys(letters)
      .filter((k) => !previewColumns.some((c) => c.key === k) && rows.some((r, i) => r[k] || issues[i]!.some((x) => x.field === k)))
      .map((key) => ({ key, label: headingName(key) })),
  ];
  const column = (field: string) => shown.find((c) => c.key === field)?.label ?? headingName(field);
  const lineOf = (r: T, i: number) => source.get(r)?.line ?? i + 2;
  const mistakes: Mistake[] = rows.flatMap((r, i) =>
    stopped(i)
      ? issues[i]!.filter((x) => x.kind !== "warning").map((x) => ({ cell: letters[x.field] ? `${letters[x.field]}${lineOf(r, i)}` : "", row: lineOf(r, i), column: column(x.field), typed: source.get(r)?.typed[x.field] ?? r[x.field] ?? "", problem: x.message }))
      : [],
  );
  const summary = useMemo(() => {
    // "Already registered: Ama Mensah" counts with the others already registered; a reason found once keeps its details.
    const kinds = new Map<string, { n: number; text: string }>();
    issues.forEach((list, i) => !approved.has(rows[i]!) && list.filter((i) => i.kind !== "warning").forEach(({ message }) => {
      const kind = message.split(": ")[0]!;
      const seen = kinds.get(kind);
      kinds.set(kind, { n: (seen?.n ?? 0) + 1, text: !seen || seen.text === message ? message : kind });
    }));
    return [...kinds.values()].sort((a, b) => b.n - a.n);
  }, [issues, approved, rows]);

  const handleFile = async (f: File) => {
    setError(null);
    if (!/\.(csv|xlsx)$/i.test(f.name)) return setError("Upload an Excel file (.xlsx).");
    if (f.size > 5 * 1024 * 1024) return setError("Files must be 5 MB or smaller.");
    setBusy(true);
    try {
      const raw = await parseFile(f, kind);
      if (raw.length === 0) throw new Error("The file has no data rows.");
      const rename = new Map(Object.entries(aliases ?? {}).flatMap(([col, alts]) => alts.map((a) => [a, col] as const)));
      const named = <V,>(r: Record<string, V>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [rename.has(k) && !(rename.get(k)! in r) ? rename.get(k)! : k, v])) as Record<string, V>;
      const places = placesOf(raw);
      const typed = raw.map((r) => named(r));
      const parsed = typed.map((r) => (prepare ? prepare(r as T) : ({ ...r } as T)));
      const headers = Object.keys(parsed[0]!);
      const missing = requiredColumns.filter((c) => !headers.includes(c));
      if (missing.length) throw new Error(`Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Download the template to see the expected format.`);
      await ask(parsed as T[]);
      setFile(f);
      setRows(parsed as T[]);
      setSource(new Map(parsed.map((r, i) => [r, { line: places.lines[i]!, typed: typed[i]! }])));
      setLetters(named(places.columns));
      setApproved(new Set());
      setStep(1);
    } catch (e) {
      setError(errorText(e, "Couldn't read that file."));
    } finally {
      setBusy(false);
    }
  };

  const askAgain = async (list: T[]) => {
    setError(null);
    try {
      await ask(list);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setError(e.message);
    }
  };
  const removeRow = async (i: number) => {
    const left = rows.filter((_, j) => j !== i);
    setRows(left);
    await askAgain(left);
  };
  const recheckNow = useEffectEvent(() => {
    if (step === 1 && check) void askAgain(rows);
  });
  // A moment later, so ticking three categories asks once.
  useEffect(() => {
    const t = setTimeout(recheckNow, 300);
    return () => clearTimeout(t);
  }, [recheck]);
  const order = rows.map((_, i) => i);
  if (rows.length > SHOWN) order.sort((a, b) => Number(stopped(b)) - Number(stopped(a)) || a - b);
  const importing = async () => {
    setStep(2);
    setBusy(true);
    const ok = await onConfirm(rows, approved);
    setBusy(false);
    // Refused: back to the file, with the reason already shown.
    if (ok === false) setStep(1);
  };

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap items-center gap-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("flex size-6 items-center justify-center rounded-full border text-xs", i < step && "border-primary bg-primary text-primary-foreground", i === step && "border-primary text-primary")}>{i + 1}</span>
            <span className={cn(i === step ? "font-medium" : "text-muted-foreground")}>{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <CardContent>
            <div
              onDragOver={(e) => (e.preventDefault(), setDragging(true))}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) handleFile(f);
              }}
              className={cn("flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors", dragging && "border-primary bg-accent/40")}
            >
              {busy ? <Loader2 className="size-8 animate-spin text-primary" /> : <UploadCloud className="size-10 text-muted-foreground" />}
              <p className="mt-3 font-medium">Drag and drop an Excel file</p>
              <p className="text-sm text-muted-foreground">or</p>
              <Button className="mt-2" variant="outline" onClick={() => input.current?.click()} disabled={busy}>
                Choose file
              </Button>
              <input ref={input} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => (e.target.files?.[0] && void handleFile(e.target.files[0]), (e.target.value = ""))} />
              <p className="mt-4 text-sm text-muted-foreground">Only the template downloaded from this page can be uploaded. Keep its headings as they are.</p>
              <p className="mt-1 text-sm text-muted-foreground">You see every row before anything is saved. If a column has the wrong kind of data, the whole file is refused and the cells to correct are listed.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Columns: {columns.join(", ")} · required: {requiredColumns.join(", ")}
              </p>
            </div>
            {error && (
              <Alert variant="destructive" className="mt-4">
                <AlertTriangle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {step >= 1 && file && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="size-4" /> {file.name}
              </CardTitle>
              <CardDescription>
                {rows.length} records · {rows.length - invalidCount} ready · {invalidCount} need attention
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {refused ? (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertTitle>{invalidCount === 1 ? "Upload refused: 1 row has a mistake" : `Upload refused: ${invalidCount} rows have mistakes`}</AlertTitle>
                  <AlertDescription>
                    <p>Nothing has been imported. Correct the rows below in your file, then upload it again.</p>
                    <ul className="mt-1 space-y-0.5">
                      {summary.map(({ n, text }) => (
                        <li key={text}>
                          {n} × {text}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 w-full">
                      <MistakeTable mistakes={mistakes} />
                    </div>
                    <Button size="sm" variant="outline" className="mt-2 text-foreground" onClick={() => downloadMistakes(mistakes)}>
                      <Download /> Download the mistakes
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert className="border-emerald-500/40 bg-emerald-500/5">
                  <CheckCircle2 className="text-emerald-600" />
                  <AlertTitle>All {rows.length} records passed validation</AlertTitle>
                  {warningCount > 0 && <AlertDescription>{warningCount} records have missing details that will be collected later.</AlertDescription>}
                </Alert>
              )}
              <div className="max-h-[420px] overflow-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead className="w-12">Row</TableHead>
                      {shown.map((c) => (
                        <TableHead key={c.key}>{c.label}</TableHead>
                      ))}
                      <TableHead>Status</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {order.slice(0, SHOWN).map((i) => {
                      const r = rows[i]!;
                      const rowIssues = issues[i]!;
                      return (
                        <TableRow key={i} className={cn(stopped(i) && "bg-red-500/5")}>
                          <TableCell className="text-muted-foreground tabular-nums">{lineOf(r, i)}</TableCell>
                          {shown.map((c) => (
                            <TableCell key={c.key} className={cn(rowIssues.some((x) => x.field === c.key && x.kind !== "warning") && "bg-red-500/10 font-medium text-red-600 dark:text-red-400")}>
                              {r[c.key] || <span className="text-muted-foreground italic">empty</span>}
                            </TableCell>
                          ))}
                          <TableCell>
                            {renderStatus(rowIssues)}
                            {reviewOnly(rowIssues) && (
                              <label className="mt-1.5 flex items-center gap-1.5 text-xs whitespace-nowrap">
                                <Checkbox
                                  checked={approved.has(r)}
                                  onCheckedChange={(c) =>
                                    setApproved((prev) => {
                                      const next = new Set(prev);
                                      if (c) next.add(r);
                                      else next.delete(r);
                                      return next;
                                    })
                                  }
                                />
                                Import anyway
                              </label>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon-xs" aria-label="Remove row" disabled={busy} onClick={() => void removeRow(i)}>
                              <X />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {rows.length > SHOWN && <p className="text-xs text-muted-foreground">{`Showing ${SHOWN} of ${rows.length} records, those needing attention first.`}</p>}
              {error && (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              {extraOptions}
            </CardContent>
          </Card>
          {progress && (
            <div ref={intoView} className="space-y-1.5 rounded-lg border p-3" role="status">
              <p className="text-sm">{progress.done > 0 ? `${progress.done} of ${progress.total} records imported` : progress.waiting ? "Waiting for other imports to finish. Yours starts by itself, so there is no need to upload the file again." : "Waiting to start…"}</p>
              <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} />
              <p className="text-xs text-muted-foreground">You can leave this page. The import carries on.</p>
            </div>
          )}
          <div className="flex justify-between">
            <Button
              variant={refused ? "default" : "outline"}
              disabled={busy}
              onClick={() => {
                setStep(0);
                setFile(null);
                setRows([]);
              }}
            >
              {refused ? "Upload the corrected file" : "Upload a different file"}
            </Button>
            <Button disabled={busy || rows.length === 0 || refused} onClick={() => void importing()}>
              {busy && <Loader2 className="animate-spin" />}
              Import {rows.length} {entityLabel}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
