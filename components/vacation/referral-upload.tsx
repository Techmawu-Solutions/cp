"use client";

import { useState } from "react";
import { Download, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/common/status-badge";
import { exportExcel } from "@/components/tables/export-button";
import { ImportWizard } from "@/components/tables/import-wizard";
import { errorText } from "@/lib/errors";
import { templateHeader } from "@/lib/import-files";
import { CODES_IN_A_FILE, type CodeProblem, type CodeRow } from "@/lib/referrals";

type Row = CodeRow & Record<string, string>;

/** Many referral codes from an Excel or CSV file (spec section 49.1.4.6): checked first, then the good rows are added. */
export function ReferralUpload({ onCheck, onAdd }: { onCheck: (rows: CodeRow[]) => Promise<CodeProblem[]>; /** Answers with how many were added. */ onAdd: (rows: CodeRow[]) => Promise<number> }) {
  const [open, setOpen] = useState(false);
  const plain = (rows: Row[]) => rows.map((r) => ({ name: r.name ?? "", code: r.code ?? "" }));
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
        <p className="mr-2 text-sm text-muted-foreground">Many codes at once?</p>
        <Button variant="outline" size="sm" onClick={() => void exportExcel("referral-codes", templateHeader("referral_codes", ["name", "code"]), [])}>
          <Download /> Download template
        </Button>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <UploadCloud /> Upload list
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Upload referral codes</DialogTitle>
            <DialogDescription>One code on each row: who it is for, and the code. Leave the code empty to have one made.</DialogDescription>
          </DialogHeader>
          <ImportWizard<Row>
            kind="referral_codes"
            columns={["name", "code"]}
            requiredColumns={["name"]}
            aliases={{ name: ["who_it_is_for", "belongs_to"], code: ["referral_code"] }}
            prepare={(r) => ({ ...r, code: (r.code ?? "").toUpperCase() })}
            check={async (rows) => {
              if (rows.length > CODES_IN_A_FILE) throw new Error(`A file can have at most ${CODES_IN_A_FILE} codes.`);
              const problems = rows.length ? await onCheck(plain(rows)) : [];
              return rows.map((_, i) => problems.filter((p) => p.row === i).map(({ field, message }) => ({ field, message })));
            }}
            previewColumns={[{ key: "name", label: "Who it is for" }, { key: "code", label: "Code" }]}
            entityLabel="codes"
            renderStatus={(issues) => (issues.length === 0 ? <StatusBadge status="active">Ready</StatusBadge> : <span className="text-xs text-red-600 dark:text-red-400">{issues[0]!.message}</span>)}
            onConfirm={async (rows) => {
              try {
                const added = await onAdd(plain(rows));
                toast.success(added === 1 ? "1 referral code added" : `${added} referral codes added`);
                setOpen(false);
              } catch (e) {
                toast.error(errorText(e, "The codes couldn't be added. Try again."));
                return false;
              }
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
