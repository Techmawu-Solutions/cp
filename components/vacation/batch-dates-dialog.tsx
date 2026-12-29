"use client";

import { useState } from "react";
import { AlertTriangle, CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtDate } from "@/lib/helpers";
import { useNow } from "@/lib/use-now";
import { batchProblem, registrationOn, type BatchDates } from "@/lib/vacation-batch-dates";

/** Changes the name and dates of a batch already set up, also while it runs (spec section 49.1.7). */
export function BatchDatesDialog({
  batch,
  others,
  active,
  lastClassOn,
  pending = false,
  onSave,
  onDone,
}: {
  batch: BatchDates;
  others: { name: string; startDate: string; endDate: string }[];
  /** The batch the public page shows. */
  active: boolean;
  /** The day of the last live class still to come. */
  lastClassOn: string | null;
  pending?: boolean;
  onSave: (dates: BatchDates) => void;
  onDone: () => void;
}) {
  const now = useNow();
  const [d, setD] = useState(batch);
  const set = (k: keyof BatchDates) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });
  const problem = batchProblem(d, others) ?? (!d.opens || !d.closes ? "Set the dates registration opens and closes." : null);
  const changed = (Object.keys(batch) as (keyof BatchDates)[]).some((k) => d[k].trim() !== batch[k]);
  const registration = registrationOn(d, now);

  return (
    <Dialog open onOpenChange={(o) => !o && onDone()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit dates</DialogTitle>
          <DialogDescription>Changes show on the Vacation Classes page straight away. Students, classes and payments stay as they are.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edname">Name</Label>
            <Input id="edname" value={d.name} maxLength={60} onChange={set("name")} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edstart">Classes start</Label>
              <Input id="edstart" type="date" value={d.startDate} onChange={set("startDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edend">Classes end</Label>
              <Input id="edend" type="date" value={d.endDate} onChange={set("endDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edopen">Registration opens</Label>
              <Input id="edopen" type="date" value={d.opens} onChange={set("opens")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edclose">Registration closes</Label>
              <Input id="edclose" type="date" value={d.closes} onChange={set("closes")} />
            </div>
          </div>
          {problem ? (
            <p className="text-sm text-destructive" role="alert">
              {problem}
            </p>
          ) : (
            <>
              {active && (
                <p className="text-sm text-muted-foreground">
                  {registration === "open"
                    ? `With these dates, students can register now. The last day is ${fmtDate(d.closes)}.`
                    : registration === "later"
                      ? `With these dates, registration opens on ${fmtDate(d.opens)}.`
                      : "With these dates, registration is over and nobody can register."}
                </p>
              )}
              {lastClassOn && lastClassOn > d.endDate && (
                <p className="flex items-start gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span>{`Live classes are still scheduled up to ${fmtDate(lastClassOn)}, after this end date. Any left when you close the batch are cancelled.`}</span>
                </p>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button onClick={() => onSave({ ...d, name: d.name.trim() })} disabled={!!problem || !changed || pending}>
            <CalendarRange /> Save dates
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
