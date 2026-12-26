"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppSelect } from "@/components/common/app-select";
import { errorText } from "@/lib/errors";

export interface ProgrammeRow {
  id: string;
  student: string;
  programmeId: string;
}

/** The year group and, under it, the student's programme; the coordinator can set it (spec section 49.1.6). */
export function YearGroupCell({ name, programme, onEdit }: { name: string | undefined; programme: string | undefined; onEdit?: () => void }) {
  return (
    <div>
      <p data-no-translate>{name ?? "—"}</p>
      {programme && !onEdit && <p className="text-xs text-muted-foreground" data-no-translate>{programme}</p>}
      {onEdit && (
        <button type="button" onClick={onEdit} title="Change programme" className="text-left text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {programme ? <span data-no-translate>{programme}</span> : "Set programme"}
        </button>
      )}
    </div>
  );
}

/** Fill in or correct a student's programme. */
export function ProgrammeDialog({ row, programmes, onClose, onSave }: { row: ProgrammeRow | null; programmes: { id: string; name: string }[]; onClose: () => void; onSave: (id: string, programmeId: string) => unknown }) {
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Programme</DialogTitle>
          <DialogDescription data-no-translate>{row?.student}</DialogDescription>
        </DialogHeader>
        {row && <ProgrammeForm key={row.id} row={row} programmes={programmes} onClose={onClose} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function ProgrammeForm({ row, programmes, onClose, onSave }: { row: ProgrammeRow; programmes: { id: string; name: string }[]; onClose: () => void; onSave: (id: string, programmeId: string) => unknown }) {
  const [value, setValue] = useState(row.programmeId);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <AppSelect value={value} onChange={setValue} options={programmes.map((p) => ({ value: p.id, label: p.name }))} placeholder="Select programme" />
      <p className="text-sm text-muted-foreground">Their subjects and what they paid stay the same.</p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button
          disabled={!value || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSave(row.id, value);
              toast.success("Programme saved");
              onClose();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
