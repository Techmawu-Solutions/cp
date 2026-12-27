"use client";

import { useId } from "react";
import { Copy, MessageCircle, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { translateText } from "@/lib/i18n/dom-translator";
import { HEARD_FROM, referralLink, type HeardFrom, type ReferralAnswers } from "@/lib/referrals";
import { cn } from "@/lib/utils";

/** Who referred the student and how they heard about us, on the registration form (spec section 49.1.4.6). Both can be left empty. */
export function ReferralFields({ value, valid, onChange, className }: { value: ReferralAnswers; /** Whether the code can be used; null = not known yet. */ valid: boolean | null; onChange: (value: ReferralAnswers) => void; className?: string }) {
  const id = useId();
  return (
    <div className={cn("grid gap-3 text-left sm:grid-cols-2", className)}>
      <Field label="Referral code" htmlFor={id} error={valid === false ? "We don't know this code. Check it, or leave it empty." : undefined} hint={valid ? "Code accepted" : "Optional. If someone told you about us, enter their code."}>
        <Input id={id} className="uppercase" autoCapitalize="characters" autoComplete="off" maxLength={24} data-no-translate aria-invalid={valid === false} value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value })} />
      </Field>
      <Field label="How did you hear about us?" hint={value.heardFrom === "other" ? undefined : "Optional"}>
        <AppSelect aria-label="How did you hear about us?" value={value.heardFrom} onChange={(v) => onChange({ ...value, heardFrom: v as HeardFrom })} placeholder="Choose one" options={Object.entries(HEARD_FROM).map(([k, label]) => ({ value: k, label }))} />
        {value.heardFrom === "other" && <Input className="mt-2" maxLength={120} aria-label="Where did you hear about us?" placeholder="Where did you hear about us?" value={value.other} onChange={(e) => onChange({ ...value, other: e.target.value })} />}
      </Field>
    </div>
  );
}

/** The student's own code to share, on the last registration step and on My Vacation Classes. */
export function ReferralShare({ referral, className }: { referral: { code: string; country?: string; joined: number } | null | undefined; className?: string }) {
  if (!referral) return null;
  const link = () => referralLink(window.location.origin, referral.code, referral.country);
  return (
    <div className={cn("rounded-xl border border-primary/30 bg-primary/5 p-4 text-center", className)}>
      <p className="flex items-center justify-center gap-2 text-sm font-medium">
        <Users className="size-4 text-primary" /> Tell your friends about Vacation Classes
      </p>
      <p className="mt-2 tabular-nums text-2xl font-bold tracking-widest" data-no-translate>
        {referral.code}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">This is your referral code. Friends enter it when they register, or open your link.</p>
      {referral.joined > 0 && <p className="mt-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">{referral.joined === 1 ? "1 friend has joined with your code" : `${referral.joined} friends have joined with your code`}</p>}
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => void navigator.clipboard.writeText(link()).then(() => toast.success("Link copied"), () => toast.error("The link couldn't be copied."))}>
          <Copy /> Copy my link
        </Button>
        <Button
          className="bg-emerald-700 text-white hover:bg-emerald-600"
          onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${translateText("Join me at Vacation Classes. Register here:")} ${link()}`)}`, "_blank", "noopener,noreferrer")}
        >
          <MessageCircle /> Share on WhatsApp
        </Button>
      </div>
    </div>
  );
}
