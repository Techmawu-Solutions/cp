"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Info, KeyRound, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SignInSlip } from "@/lib/actions";
import { ACTIVATION_DAYS, RESET_HOURS } from "@/lib/activation";
import { useSlipsSource, type IssuedSlips, type SlipTarget } from "@/lib/sources/slips";
import { SchoolLogo } from "@/components/common/user-avatar";
import { usePrintSchool } from "@/components/print/letterhead";
import { useRun } from "@/lib/use-run";
import { fmtDate, fmtDateTime, plural } from "@/lib/helpers";
import type { ID } from "@/lib/types";
import { usePlatformInfo } from "@/lib/sources/platform";

/**
 * Sign-in slips (spec section 10.1): one-time codes for students who can't be
 * invited by email, or who forgot their password, printed for the class and optionally texted to guardians.
 * A parent or guardian without an email gets one too (spec section 22.3).
 */
export function SignInSlipsDialog({ open, onOpenChange, schoolId, target, signedIn = 0 }: { open: boolean; onOpenChange: (open: boolean) => void; schoolId: ID; target: SlipTarget; /** How many of them can sign in already, where the page knows; the demo works it out for students. */ signedIn?: number }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">{open && <Slips schoolId={schoolId} target={target} signedIn={signedIn} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function Slips({ schoolId, target, signedIn, onClose }: { schoolId: ID; target: SlipTarget; signedIn: number; onClose: () => void }) {
  const { schoolName, count, already, left, canText, issue } = useSlipsSource(schoolId, target, signedIn);
  const [busy, run] = useRun();
  const [sms, setSms] = useState(false);
  const [issued, setIssued] = useState<IssuedSlips | null>(null);
  const parent = "parent" in target;

  if (issued)
    return (
      <>
        <DialogHeader>
          <DialogTitle>{issued.slips.length === 1 ? "1 sign-in slip ready" : `${issued.slips.length} sign-in slips ready`}</DialogTitle>
          <DialogDescription>{parent ? "Print it now and hand it to the parent. The slip shows when its code stops working." : "Print them now and hand each student their own. Each slip shows when its code stops working."}</DialogDescription>
        </DialogHeader>
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <Info className="text-amber-600" />
          <AlertTitle>These codes are shown only once</AlertTitle>
          <AlertDescription>If a slip is lost, create a new one. The old code then stops working.</AlertDescription>
        </Alert>
        {issued.texted > 0 && <p className="text-sm text-muted-foreground">{issued.texted === 1 ? "The code was also texted to 1 guardian." : `Codes were also texted to ${issued.texted} guardians.`}</p>}
        <div className="grid max-h-[50vh] gap-3 overflow-y-auto sm:grid-cols-2">
          {issued.slips.slice(0, SHOWN).map((s) => (
            <Slip key={s.studentId} slip={s} schoolId={schoolId} schoolName={schoolName} />
          ))}
        </div>
        {issued.slips.length > SHOWN && <p className="text-xs text-muted-foreground">{`Showing the first ${SHOWN}. All ${issued.slips.length} are printed.`}</p>}
        {createPortal(
          <div className="print-root">
            <div className="grid grid-cols-2 gap-3">
              {issued.slips.map((s) => (
                <Slip key={s.studentId} slip={s} schoolId={schoolId} schoolName={schoolName} />
              ))}
            </div>
          </div>,
          document.body,
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
          <Button onClick={() => window.print()}>
            <Printer /> Print slips
          </Button>
        </DialogFooter>
      </>
    );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Create sign-in slips</DialogTitle>
        <DialogDescription>{parent ? "The parent gets a slip with their username and a one-time code, which they use to choose their own password. No email address is needed." : "Each student gets a slip with their username and a one-time code, which they use to choose their own password. No email address is needed."}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-sm">
        <p>
          {!parent && (
            <>
              <span className="font-medium">{plural(count, "student")}</span>.{" "}
            </>
          )}
          <span>{`A first sign-in code works for ${ACTIVATION_DAYS} days, a password reset code for ${RESET_HOURS} hours. Any earlier code stops working.`}</span>
        </p>
        {already > 0 && <p className="text-amber-700 dark:text-amber-400">{parent ? "This parent can already sign in. Their password keeps working until they use the new code." : already === 1 ? "1 student can already sign in. Their password keeps working until they use the new code." : `${already} students can already sign in. Their passwords keep working until they use the new codes.`}</p>}
        {already > 0 && <p className="text-muted-foreground">{parent ? "First check that it really is the parent who asked, by phoning the number on their account." : "If the student asked from the sign-in page, first phone the guardian number on their record to check. During the holidays, text the code to that number."}</p>}
        {left > 0 && <p className="text-muted-foreground">{left === 1 ? "1 student was left out because their account is closed." : `${left} students were left out because their accounts are closed.`}</p>}
        {canText && (
          <label className="flex items-start gap-2 rounded-lg border p-3">
            <Checkbox checked={sms} onCheckedChange={(c) => setSms(!!c)} className="mt-0.5" />
            <span>
              <span className="block">{parent ? "Also text the code to the parent's phone" : "Also text each code to the guardian's phone"}</span>
              <span className="block text-xs text-muted-foreground">{parent ? "Uses the phone number on the parent's account." : "Uses the guardian phone on the student's record."}</span>
            </span>
          </label>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={count === 0 || busy}
          onClick={() =>
            run(async () => {
              const res = await issue(sms, activateUrl());
              setIssued(res);
              toast.success(`${res.slips.length} sign-in codes created`);
            })
          }
        >
          <KeyRound /> Create slips
        </Button>
      </DialogFooter>
    </>
  );
}

/** Slips shown on screen; drawing a whole school's twice takes a browser too long. */
const SHOWN = 20;

const activateUrl = () => `${window.location.origin}/activate`;

function Slip({ slip, schoolId, schoolName }: { slip: SignInSlip; schoolId: ID; schoolName: string }) {
  const platform = usePlatformInfo().name;
  const school = usePrintSchool(schoolId);
  // After the "#", so the code never reaches a server log.
  const link = `${activateUrl()}#${new URLSearchParams({ u: slip.username, c: slip.code })}`;
  return (
    <div className="flex break-inside-avoid gap-3 rounded-lg border border-dashed bg-white p-3 text-slate-900">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] text-slate-600" data-no-translate>
          {school && <SchoolLogo name={school.name} color={school.logoColor} src={school.logoUrl} size="sm" className="size-6 text-[9px]" />}
          <span className="truncate">
            {schoolName} · {platform}
          </span>
        </p>
        <p className="mt-1 font-semibold break-words" data-no-translate>{slip.name}</p>
        <p className="text-xs text-slate-600">{slip.parentOf ? `Parent or guardian of ${slip.parentOf}` : slip.className || "Not in a class"}</p>
        <dl className="mt-2 space-y-1 text-xs">
          <div>
            <dt className="text-slate-600">Username</dt>
            <dd className="tabular-nums text-sm break-all">{slip.username}</dd>
          </div>
          <div>
            <dt className="text-slate-600">One-time code</dt>
            <dd className="tabular-nums text-lg leading-tight font-semibold tracking-wider whitespace-nowrap">{slip.code}</dd>
          </div>
        </dl>
      </div>
      <div className="w-24 shrink-0 text-center">
        <QRCodeSVG value={link} size={96} marginSize={1} title="Scan to set your password" />
        <p className="mt-1 text-[10px] leading-tight break-words text-slate-600" data-no-translate>
          {window.location.host}
          <wbr />
          /activate
        </p>
        <p className="mt-1 text-[10px] leading-tight text-slate-600">{`Use by ${slip.reset ? fmtDateTime(slip.expiresAt) : fmtDate(slip.expiresAt)}`}</p>
      </div>
    </div>
  );
}
