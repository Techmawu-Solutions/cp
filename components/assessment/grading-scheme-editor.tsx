"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { describeScheme, gradeWith, MAX_BANDS, OUT_OF_20, schemeProblem, tidyScheme, WAEC, type GradingBand, type GradingScheme } from "@/lib/grading";
import { useSchoolGrading } from "@/lib/sources/grading";
import { useCurrentUser } from "@/lib/session";
import { useRun } from "@/lib/use-run";
import { cn } from "@/lib/utils";

type Row = GradingBand & { key: number };

const SAMPLES = [92, 74, 58, 46, 31];

/**
 * Edits a grading scheme (spec section 38.2): bands, each from a lowest
 * percentage with a grade, a remark and whether it passes; or marks out of a
 * top mark with a pass mark. A preview shows a few scores in it.
 */
export function GradingSchemeEditor({ initial, canEdit, busy, onSave, saveLabel = "Save grading" }: { initial: GradingScheme; canEdit: boolean; busy?: boolean; onSave: (scheme: GradingScheme) => void; saveLabel?: string }) {
  const toRows = (s: GradingScheme): Row[] => s.bands.map((b, key) => ({ ...b, key }));
  const [kind, setKind] = useState<GradingScheme["kind"]>(initial.kind);
  const [rows, setRows] = useState<Row[]>(() => toRows(initial.kind === "bands" ? initial : WAEC));
  const [scaleMax, setScaleMax] = useState(String(initial.scaleMax ?? OUT_OF_20.scaleMax));
  const [scalePass, setScalePass] = useState(String(initial.scalePass ?? OUT_OF_20.scalePass));
  const [nextKey, setNextKey] = useState(1000);
  const scheme: GradingScheme = kind === "scale" ? { kind, bands: [], scaleMax: Number(scaleMax), scalePass: Number(scalePass) } : { kind, bands: rows.map((r) => ({ minPercent: r.minPercent, label: r.label, remark: r.remark, passing: r.passing })) };
  const problem = schemeProblem(scheme);
  const set = (key: number, patch: Partial<GradingBand>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-4">
      <Field label="Grades are shown as" htmlFor="grading-kind" className="max-w-xs">
        <AppSelect
          id="grading-kind"
          value={kind}
          disabled={!canEdit}
          onChange={(v) => setKind(v as GradingScheme["kind"])}
          options={[
            { value: "bands", label: "Grade bands (such as A1 to F9)" },
            { value: "scale", label: "Marks out of a top mark (such as 0 to 20)" },
          ]}
        />
      </Field>

      {kind === "scale" ? (
        <div className="flex flex-wrap gap-4">
          <Field label="Top mark" htmlFor="grading-max" className="w-32">
            <Input id="grading-max" type="number" inputMode="numeric" min={2} max={100} value={scaleMax} disabled={!canEdit} onChange={(e) => setScaleMax(e.target.value)} />
          </Field>
          <Field label="Pass mark" htmlFor="grading-pass" className="w-32">
            <Input id="grading-pass" type="number" inputMode="decimal" min={0} step={0.5} value={scalePass} disabled={!canEdit} onChange={(e) => setScalePass(e.target.value)} />
          </Field>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-1.5 font-medium">From (%)</th>
                  <th className="pb-1.5 font-medium">Grade</th>
                  <th className="pb-1.5 font-medium">Remark</th>
                  <th className="pb-1.5 text-center font-medium">Passes</th>
                  {canEdit && <th className="pb-1.5" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key}>
                    <td className="py-1 pr-2">
                      <Input type="number" inputMode="decimal" min={0} max={100} step={0.5} className="w-24" aria-label={`Band ${i + 1}: from (%)`} value={Number.isNaN(r.minPercent) ? "" : r.minPercent} disabled={!canEdit} onChange={(e) => set(r.key, { minPercent: e.target.value === "" ? Number.NaN : Number(e.target.value) })} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input className="w-24" maxLength={20} aria-label={`Band ${i + 1}: grade`} value={r.label} disabled={!canEdit} onChange={(e) => set(r.key, { label: e.target.value })} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input className="min-w-40" maxLength={60} aria-label={`Band ${i + 1}: remark`} value={r.remark} disabled={!canEdit} onChange={(e) => set(r.key, { remark: e.target.value })} />
                    </td>
                    <td className="py-1 text-center">
                      <Switch aria-label={`Band ${i + 1}: passes`} checked={r.passing} disabled={!canEdit} onCheckedChange={(v) => set(r.key, { passing: v })} />
                    </td>
                    {canEdit && (
                      <td className="py-1 pl-1 text-right">
                        <Button size="icon-xs" variant="ghost" disabled={rows.length <= 2} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label={`Remove band ${i + 1}`}>
                          <Trash2 />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              disabled={rows.length >= MAX_BANDS}
              onClick={() => {
                setRows((rs) => [...rs, { key: nextKey, minPercent: Number.NaN, label: "", remark: "", passing: true }]);
                setNextKey((k) => k + 1);
              }}
            >
              <Plus /> Add band
            </Button>
          )}
          <p className="text-xs text-muted-foreground">A score gets the grade of the highest band it reaches. One band must start at 0%.</p>
        </div>
      )}

      {!problem && (
        <div className="rounded-md border px-3 py-2 text-sm">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Preview</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {SAMPLES.map((p) => {
              const g = gradeWith(scheme, p);
              return (
                <span key={p} className="tabular-nums">
                  {p}% → <span className={cn("font-semibold", !g.passing && "text-red-700 dark:text-red-300")}>{g.letter}</span> {g.remark && <span className="text-muted-foreground">({g.remark})</span>}
                </span>
              );
            })}
          </p>
        </div>
      )}
      {problem && <p className="text-sm text-destructive">{problem}</p>}

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !!problem} onClick={() => onSave(tidyScheme(scheme))}>
            {saveLabel}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setKind(initial.kind);
              setRows(toRows(initial.kind === "bands" ? initial : WAEC));
              setScaleMax(String(initial.scaleMax ?? OUT_OF_20.scaleMax));
              setScalePass(String(initial.scalePass ?? OUT_OF_20.scalePass));
            }}
          >
            Undo changes
          </Button>
        </div>
      )}
    </div>
  );
}

/** School Settings: the country's grading, or the school's own (spec section 38.2). */
export function SchoolGradingSettings() {
  const { state, own, country, save } = useSchoolGrading();
  const me = useCurrentUser();
  const canEdit = !!me?.can("grading.manage");
  const [busy, run] = useRun();
  const [ownOn, setOwnOn] = useState<boolean | null>(null);
  if (state.pending || state.error) return <PageLoading state={state} />;
  const showOwn = ownOn ?? !!own;

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Grading</CardTitle>
        <CardDescription>How scores are shown as grades in the gradebook, on report pages and to parents. Schools use their country&apos;s grading unless they set their own.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">
          Your country&apos;s grading: <span className="font-medium">{describeScheme(country)}</span>
        </p>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={showOwn}
            disabled={!canEdit || busy}
            onCheckedChange={(on) => {
              if (on || !own) return setOwnOn(on);
              run(async () => {
                await save(null);
                setOwnOn(null);
                toast.success("Your school now uses the country's grading");
              });
            }}
          />
          Use our own grading
        </label>
        {showOwn && (
          <GradingSchemeEditor
            key={own ? JSON.stringify(own) : "country"}
            initial={own ?? country}
            canEdit={canEdit}
            busy={busy}
            onSave={(scheme) =>
              run(async () => {
                await save(scheme);
                setOwnOn(null);
                toast.success("Grading saved");
              })
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
