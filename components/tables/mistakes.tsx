import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportCsv } from "@/components/tables/export-button";
import { cn } from "@/lib/utils";

/** One thing to correct in an uploaded file, and exactly where it is (spec section 23.1). */
export interface Mistake {
  /** As Excel names it, e.g. H7. Empty where the file doesn't have the column. */
  cell: string;
  row: number;
  column: string;
  typed: string;
  problem: string;
}

/** Listed on screen; the download has them all. */
const LISTED = 100;

/** "guardian_phone" → "Guardian phone", for a heading without a name of its own. */
export const headingName = (key: string) => (key === "jhs_index_number" ? "JHS index number" : (key.charAt(0).toUpperCase() + key.slice(1)).replaceAll("_", " "));

export function MistakeTable({ mistakes }: { mistakes: Mistake[] }) {
  return (
    <div className="space-y-1.5">
      <div className="max-h-80 overflow-auto rounded-lg border bg-card text-foreground">
        <Table>
          <TableHeader className="sticky top-0 bg-card">
            <TableRow>
              <TableHead>Cell</TableHead>
              <TableHead>Row</TableHead>
              <TableHead>Column</TableHead>
              <TableHead>What was typed</TableHead>
              <TableHead>What to correct</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mistakes.slice(0, LISTED).map((m, i) => (
              <TableRow key={i}>
                <TableCell className="tabular-nums font-semibold" data-no-translate>{m.cell || "—"}</TableCell>
                <TableCell className="tabular-nums">{m.row}</TableCell>
                <TableCell>{m.column}</TableCell>
                <TableCell>{m.typed ? <span className="font-medium text-red-600 dark:text-red-400" data-no-translate>{m.typed}</span> : <span className="text-muted-foreground italic">empty</span>}</TableCell>
                <TableCell className="whitespace-normal">{m.problem}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {mistakes.length > LISTED && <p className="text-xs text-muted-foreground">{`Showing the first ${LISTED} of ${mistakes.length} mistakes. Download them to see the rest.`}</p>}
    </div>
  );
}

export const downloadMistakes = (mistakes: Mistake[]) => exportCsv("mistakes-to-correct", ["Cell", "Row", "Column", "What was typed", "What to correct"], mistakes.map((m) => [m.cell, m.row, m.column, m.typed, m.problem]));

/** The rows of a file as they were typed, with the wrong cells marked. `wrong` holds "row|column". */
export function FileRows({ rows, lines, wrong }: { rows: Record<string, string>[]; lines: number[]; wrong: ReadonlySet<string> }) {
  const columns = Object.keys(rows[0] ?? {}).filter((c) => rows.some((r) => r[c]) || lines.some((l) => wrong.has(`${l}|${c}`)));
  return (
    <div className="max-h-[420px] overflow-auto rounded-lg border">
      <Table>
        <TableHeader className="sticky top-0 bg-card">
          <TableRow>
            <TableHead className="w-12">Row</TableHead>
            {columns.map((c) => (
              <TableHead key={c}>{headingName(c)}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i}>
              <TableCell className="text-muted-foreground tabular-nums">{lines[i]}</TableCell>
              {columns.map((c) => (
                <TableCell key={c} className={cn(wrong.has(`${lines[i]}|${c}`) && "bg-red-500/10 font-medium text-red-600 dark:text-red-400")}>
                  {r[c] ? <span data-no-translate>{r[c]}</span> : <span className="text-muted-foreground italic">empty</span>}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
