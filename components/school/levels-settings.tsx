"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, GraduationCap, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setSchoolLevels } from "@/lib/actions";
import { PROGRESSION_LABEL, defaultLadder, finalsOf, levelsOf, progressionOf } from "@/lib/promotion";
import type { School } from "@/lib/types";

type Row = { key: number; orig?: string; name: string; final: boolean };

/**
 * The school's class levels, lowest first (spec section 22.4). Promotion moves each
 * class one level up; students who complete the last level graduate.
 */
export function LevelsSettings({ school, canEdit }: { school: School; canEdit: boolean }) {
  const toRows = (levels: string[], finals: string[]): Row[] => levels.map((name, key) => ({ key, orig: name, name, final: finals.includes(name) }));
  const [rows, setRows] = useState<Row[]>(() => toRows(levelsOf(school), finalsOf(school)));
  const [nextKey, setNextKey] = useState(1000);
  const saved = levelsOf(school);
  const savedFinals = finalsOf(school);
  /** The last level is a final year whatever its switch says. */
  const isFinal = (r: Row, i: number) => r.final || i === rows.length - 1;
  const dirty = rows.length !== saved.length || rows.some((r, i) => r.name.trim() !== saved[i] || isFinal(r, i) !== savedFinals.includes(saved[i]!));
  const move = (i: number, by: number) =>
    setRows((rs) => {
      const n = [...rs];
      const [r] = n.splice(i, 1);
      n.splice(i + by, 0, r!);
      return n;
    });

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Class levels</CardTitle>
        <CardDescription>Lowest first. Each year students move up one level; those who complete a final year graduate. A school that runs Basic and JHS together lists both, so Basic 6 moves on to JHS 1. Where programmes run side by side, such as SHS and TVET, each has its own final year.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ol className="space-y-1.5">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-1.5">
              <span className="w-6 text-right text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <Input value={r.name} disabled={!canEdit} aria-label={`Level ${i + 1}`} onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))} className="max-w-56" />
              {canEdit && i < rows.length - 1 ? (
                <Button size="sm" variant={r.final ? "secondary" : "ghost"} aria-pressed={r.final} className={r.final ? "" : "text-muted-foreground"} onClick={() => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, final: !x.final } : x)))}>
                  <GraduationCap /> {r.final ? "Final year" : "Set as final year"}
                </Button>
              ) : (
                isFinal(r, i) && (
                  <span className="inline-flex items-center gap-1 px-2.5 text-xs text-violet-700 dark:text-violet-300">
                    <GraduationCap className="size-3.5" /> Final year
                  </span>
                )
              )}
              {canEdit && (
                <span className="ml-auto flex gap-0.5">
                  <Button size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp />
                  </Button>
                  <Button size="icon-xs" variant="ghost" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    <ArrowDown />
                  </Button>
                  <Button size="icon-xs" variant="ghost" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Remove level">
                    <Trash2 />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ol>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => (setRows((rs) => [...rs, { key: nextKey, name: "", final: false }]), setNextKey((k) => k + 1))}>
              <Plus /> Add level
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRows(toRows(defaultLadder(school.categories).levels, defaultLadder(school.categories).finals))}>
              Use the default levels
            </Button>
            <Button
              size="sm"
              className="ml-auto"
              disabled={!dirty}
              onClick={() => {
                const renames = Object.fromEntries(rows.filter((r) => r.orig && r.orig !== r.name.trim()).map((r) => [r.orig!, r.name.trim()]));
                const res = setSchoolLevels(school.id, rows.map((r) => r.name), renames, rows.filter(isFinal).map((r) => r.name));
                if (!res.ok) return void toast.error(res.error);
                setRows(toRows(rows.map((r) => r.name.trim()).filter(Boolean), rows.filter(isFinal).map((r) => r.name.trim())));
                toast.success("Class levels saved", { description: Object.keys(renames).length ? "Classes in current and upcoming sessions follow the new names; closed sessions keep theirs." : undefined });
              }}
            >
              Save levels
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{`Progression: ${PROGRESSION_LABEL[progressionOf(school)]}. Set by the platform administrator.`}</p>
      </CardContent>
    </Card>
  );
}
