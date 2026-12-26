"use client";

import { useState } from "react";
import { Split, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorText } from "@/lib/errors";

/** One line of Teacher Matching: a subject of a year group, or of some of its programmes (spec section 49.1.5). */
export interface SplitPair {
  subject: string;
  className: string;
  teachingGroup: boolean;
  split: boolean;
  programmes: { id: string; name: string; students: number }[];
}

export function PairLabel({ pair }: { pair: SplitPair }) {
  return (
    <>
      <p className="font-medium" data-no-translate>{pair.subject}</p>
      <p className="text-xs text-muted-foreground">
        <span data-no-translate>{pair.className}</span>
        {pair.programmes.length > 0 && (
          <>
            {" · "}
            {pair.teachingGroup || pair.split ? <span data-no-translate>{pair.programmes.map((p) => p.name).join(", ")}</span> : <span>All programmes</span>}
          </>
        )}
      </p>
    </>
  );
}

/** Give some programmes a teacher of their own, or put them back. */
export function SplitActions({ pair, teachers, onSplit, onUndo }: { pair: SplitPair; teachers: { value: string; label: string; group?: string }[]; onSplit: (programmeIds: string[], teacherId: string) => unknown; onUndo: () => unknown }) {
  const [open, setOpen] = useState(false);
  if (pair.teachingGroup)
    return (
      <>
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
          <Undo2 /> Undo split
        </Button>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Undo this split?"
          description="These students go back to the year group's teacher for this subject. Work they have already done stays with them."
          confirmLabel="Undo split"
          onConfirm={async () => {
            try {
              await onUndo();
              toast.success("Split undone");
            } catch (e) {
              toast.error(errorText(e));
            }
          }}
        />
      </>
    );
  if (pair.programmes.length < 2) return null;
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Split /> Split by programme
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Split by programme</DialogTitle>
            <DialogDescription>
              <span data-no-translate>{`${pair.subject} · ${pair.className}`}</span>
            </DialogDescription>
          </DialogHeader>
          <SplitForm pair={pair} teachers={teachers} onCancel={() => setOpen(false)} onSplit={async (ids, teacher) => (await onSplit(ids, teacher), setOpen(false))} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SplitForm({ pair, teachers, onSplit, onCancel }: { pair: SplitPair; teachers: { value: string; label: string; group?: string }[]; onSplit: (programmeIds: string[], teacherId: string) => Promise<unknown>; onCancel: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [teacher, setTeacher] = useState("");
  const [busy, setBusy] = useState(false);
  const all = picked.length === pair.programmes.length;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Choose the programmes that get their own teacher. They will have their own live classes, notes and assessments; everyone else stays with the current teacher.</p>
      <div className="space-y-2">
        {pair.programmes.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm">
            <Checkbox checked={picked.includes(p.id)} onCheckedChange={(on) => setPicked(on === true ? [...picked, p.id] : picked.filter((x) => x !== p.id))} />
            <span className="flex-1" data-no-translate>{p.name}</span>
            <span className="text-xs text-muted-foreground">{p.students} students</span>
          </label>
        ))}
      </div>
      {all && <p className="text-sm text-destructive">Leave at least one programme with the first teacher. To give them all to one teacher, change the teacher instead.</p>}
      <AppSelect value={teacher} onChange={setTeacher} options={teachers} placeholder="Choose teacher" />
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button
          disabled={picked.length === 0 || all || !teacher || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSplit(picked, teacher);
              toast.success("Subject split");
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Split subject
        </Button>
      </div>
    </div>
  );
}
