"use client";

import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { joinName, splitName, type NameParts } from "@/lib/names";
import { useState } from "react";
import { AtSign, KeyRound, Mail, Phone, Plus, Unlink, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/forms/field";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { StatusBadge } from "@/components/common/status-badge";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { RELATIONSHIP_LABEL } from "@/lib/actions";
import { ApiError } from "@/lib/api/client";
import { useCurrentUser, useTenant } from "@/lib/session";
import { useGuardianActions, type Guardian } from "@/lib/sources/guardians";
import { Refused } from "@/lib/sources/load";
import { refusalText, useRun } from "@/lib/use-run";
import type { GuardianRelationship, ID, Student } from "@/lib/types";

/**
 * A student's parents and guardians (spec section 22.3). Only where the Super Administrator
 * turned parent access on for the school; otherwise it explains who can turn it on.
 */
export function GuardianCard({ student, guardians }: { student: Student; guardians: Guardian[] }) {
  const me = useCurrentUser();
  const { school } = useTenant();
  const { remove } = useGuardianActions(student.id);
  const [, run] = useRun();
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<ID | null>(null);
  const [slipFor, setSlipFor] = useState<{ linkId: ID; signedIn: boolean } | null>(null);
  if (!school || school.kind === "vacation" || !me?.can("guardians.view")) return null;
  const canManage = me.can("guardians.manage");
  // The parent or guardian the school wrote down for this student, who may have no account to sign in with yet.
  const contact = { name: student.guardianName.trim(), phone: student.guardianPhone.trim() };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UsersRound className="size-4" /> Parents &amp; guardians
        </CardTitle>
        <CardDescription>{school.parentAccess ? "They sign in to follow this student's progress, grades, work and attendance." : "Parent access is off for this school."}</CardDescription>
        {school.parentAccess && canManage && (
          <CardAction>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              <Plus /> {guardians.length === 0 && contact.name ? "Create account" : "Add"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!school.parentAccess && <p className="text-muted-foreground">The platform administrator turns parent access on per school, usually for Basic and JHS levels.</p>}
        {guardians.length === 0 && (contact.name || contact.phone) && (
          <div className="rounded-lg border p-2.5">
            {contact.name && (
              <p className="font-medium" data-no-translate>
                {contact.name}
              </p>
            )}
            {contact.phone && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="size-3" /> {contact.phone}
              </p>
            )}
            {school.parentAccess && <p className="mt-1 text-xs text-muted-foreground">On the student&apos;s record. They have no account to sign in with yet.</p>}
          </div>
        )}
        {school.parentAccess && guardians.length === 0 && !contact.name && !contact.phone && <p className="text-muted-foreground">No parent account yet. Add one so a parent can follow this student.</p>}
        {guardians.map((g) => (
          <div key={g.linkId} className="flex items-start gap-2 rounded-lg border p-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {g.name} <span className="font-normal text-muted-foreground">· {RELATIONSHIP_LABEL[g.relationship]}</span>
              </p>
              {g.email ? (
                <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                  <Mail className="size-3" /> {g.email}
                </p>
              ) : (
                g.username && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <AtSign className="size-3" /> {g.username}
                  </p>
                )
              )}
              {g.phone && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Phone className="size-3" /> {g.phone}
                </p>
              )}
              <StatusBadge status={g.status} className="mt-1" />
            </div>
            {canManage && school.parentAccess && g.status !== "disabled" && (
              <Button size="icon-sm" variant="ghost" aria-label={`Sign-in code for ${g.name}`} title={g.status === "invited" ? "Sign-in slip" : "Reset password with a code"} onClick={() => setSlipFor({ linkId: g.linkId, signedIn: g.status !== "invited" })}>
                <KeyRound />
              </Button>
            )}
            {canManage && (
              <Button size="icon-sm" variant="ghost" aria-label={`Unlink ${g.name}`} title="Unlink" onClick={() => setRemoving(g.linkId)}>
                <Unlink />
              </Button>
            )}
          </div>
        ))}
      </CardContent>
      {open && <AddGuardianDialog onClose={() => setOpen(false)} onNeedsSlip={(linkId) => setSlipFor({ linkId, signedIn: false })} studentId={student.id} studentFirstName={student.firstName} defaultName={guardians.length ? "" : contact.name} defaultPhone={guardians.length ? "" : contact.phone} />}
      {slipFor && <SignInSlipsDialog open onOpenChange={(o) => !o && setSlipFor(null)} schoolId={school.id} target={{ parent: slipFor.linkId }} signedIn={slipFor.signedIn ? 1 : 0} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Unlink this parent?"
        description="They will no longer see this student. A parent with no other children linked can no longer sign in."
        confirmLabel="Unlink"
        destructive
        onConfirm={() => {
          const linkId = removing;
          setRemoving(null);
          if (linkId) void run(async () => (await remove(linkId), toast.success("Parent unlinked")));
        }}
      />
    </Card>
  );
}

function AddGuardianDialog({ onClose, onNeedsSlip, studentId, studentFirstName, defaultName, defaultPhone }: { onClose: () => void; /** Added without an email: they need a slip to sign in the first time. */ onNeedsSlip: (linkId: ID) => void; studentId: ID; studentFirstName: string; defaultName: string; defaultPhone: string }) {
  const [parts, setParts] = useState<NameParts>(() => splitName(defaultName));
  const name = joinName(parts);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [relationship, setRelationship] = useState<GuardianRelationship>("guardian");
  const [error, setError] = useState<string | null>(null);
  const { add } = useGuardianActions(studentId);
  const [busy, run] = useRun();

  const submit = async () => {
    if (!parts.firstName.trim() || !parts.lastName.trim()) return setError("Enter the parent's first and last name");
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address");
    if (!email.trim() && phone.replace(/\D/g, "").length < 9) return setError("Enter a phone number, or an email address");
    await run(async () => {
      try {
        const { invited, linkId } = await add({ ...parts, email, phone, relationship });
        if (invited && !email.trim()) {
          toast.success("Parent added", { description: "Now give them a sign-in slip, so they can choose a password." });
          onNeedsSlip(linkId);
        } else toast.success(invited ? "Parent invited" : "Parent linked", { description: invited ? `${name.trim()} will receive an email to set a password and follow ${studentFirstName}.` : `${name.trim()} can now follow ${studentFirstName} with their existing sign-in.` });
      } catch (e) {
        // The reason belongs in the dialog, beside what was typed.
        if (!(e instanceof ApiError || e instanceof Refused)) throw e;
        return setError(refusalText(e));
      }
      onClose();
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a parent or guardian</DialogTitle>
          <DialogDescription>With an email, they get an invitation to choose a password. Without one, you give them a username and a one-time code. A parent who already follows a brother or sister keeps one account.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <NameFields id="g-name" className="sm:col-span-2" bind={(part) => ({ value: parts[NAME_KEYS[part]] ?? "", onChange: (e) => setParts((p) => ({ ...p, [NAME_KEYS[part]]: e.target.value })) })} />
          <Field label="Email (optional)" htmlFor="g-email">
            <Input id="g-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Phone" htmlFor="g-phone" required={!email.trim()}>
            <Input id="g-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Relationship" className="sm:col-span-2">
            <AppSelect value={relationship} onChange={(v) => setRelationship(v as GuardianRelationship)} options={(Object.keys(RELATIONSHIP_LABEL) as GuardianRelationship[]).map((k) => ({ value: k, label: RELATIONSHIP_LABEL[k] }))} />
          </Field>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            <Plus /> Add parent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
