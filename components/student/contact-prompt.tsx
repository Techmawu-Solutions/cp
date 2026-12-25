"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { PhoneInput } from "@/components/forms/phone-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import { useMe } from "@/lib/api/identity";
import { rememberMe, saveMyContacts } from "@/lib/api/profile";
import { contactsMayInterrupt, contactsPutOff, putOffContacts } from "@/lib/contact-prompt";
import { inCapitals, nameFits } from "@/lib/import-text";
import { phoneProblem } from "@/lib/phone";
import { useRun } from "@/lib/use-run";

type Errors = Partial<Record<"phone" | "guardian_name" | "guardian_phone", string>>;

/**
 * Asks a student for the contacts their school left out: their own phone, and
 * their parent's or guardian's name and phone (spec section 22.3.1). It comes
 * back at every sign-in until they are given. The server says what is missing,
 * and never lets a number the school recorded be replaced here.
 */
export function ContactPrompt() {
  const { data: me } = useMe();
  const client = useQueryClient();
  const pathname = usePathname();
  const missing = me?.missing_contacts ?? null;
  const [later, setLater] = useState(false);
  const [phone, setPhone] = useState("");
  const [shared, setShared] = useState(false);
  const [name, setName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, run] = useRun();
  if (!me || !missing || later || contactsPutOff(me.id) || !contactsMayInterrupt(pathname)) return null;
  const countryId = missing.country.toLowerCase();

  const notNow = () => {
    putOffContacts(me.id);
    setLater(true);
  };

  const submit = () => {
    const found: Errors = {};
    if (missing.phone && !shared) {
      const problem = phoneProblem(phone);
      if (problem) found.phone = phone ? problem : "Enter your phone number.";
    }
    if (missing.guardian_name && (name.trim().length < 2 || !nameFits(name.trim()))) found.guardian_name = "Enter your parent's or guardian's full name.";
    if (missing.guardian_phone) {
      const problem = phoneProblem(guardianPhone);
      if (problem) found.guardian_phone = guardianPhone ? problem : "Enter your parent's or guardian's phone number.";
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    void run(async () => {
      try {
        rememberMe(client, await saveMyContacts({ phone: shared ? null : phone, use_guardian_phone: shared, guardian_name: inCapitals(name) || null, guardian_phone: guardianPhone || null }));
        toast.success("Your contacts are saved");
      } catch (e) {
        // The reason belongs beside what was typed.
        if (!(e instanceof ApiError) || !Object.keys(e.fieldErrors()).length) throw e;
        setErrors(e.fieldErrors());
      }
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && notNow()} disablePointerDismissal>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Add your contact details</DialogTitle>
          <DialogDescription>Your school doesn&apos;t have these yet. It uses them to reach you and your parent or guardian, and to help you if you forget your password.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {missing.guardian_name && (
            <Field label="Parent or guardian's name" htmlFor="mc-guardian" required error={errors.guardian_name}>
              <Input id="mc-guardian" autoComplete="off" className="uppercase" value={name} aria-invalid={!!errors.guardian_name} onChange={(e) => setName(e.target.value)} data-no-translate />
            </Field>
          )}
          {missing.guardian_phone && (
            <Field label="Parent or guardian's phone" htmlFor="mc-guardian-phone" required error={errors.guardian_phone}>
              <PhoneInput id="mc-guardian-phone" countryId={countryId} value={guardianPhone} onChange={setGuardianPhone} invalid={!!errors.guardian_phone} />
            </Field>
          )}
          {missing.phone && (
            <div className="space-y-3">
              {!shared && (
                <Field label="Your phone number" htmlFor="mc-phone" required error={errors.phone}>
                  <PhoneInput id="mc-phone" countryId={countryId} value={phone} onChange={setPhone} invalid={!!errors.phone} />
                </Field>
              )}
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={shared} onCheckedChange={(c) => setShared(c === true)} className="mt-0.5" />
                <span>I don&apos;t have my own phone. Use my parent&apos;s or guardian&apos;s number.</span>
              </label>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={notNow} disabled={busy}>
              Not now
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
