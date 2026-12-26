"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useServerRegistrationMessage, type RegistrationMessagePage, type RegistrationMessageWords } from "@/lib/api/vacation-registration-message";
import { errorText } from "@/lib/errors";
import { groupLinksFor } from "@/lib/group-links";
import { fmtDate } from "@/lib/helpers";
import { fillFields, SMS_MAX, smsParts, unknownField } from "@/lib/message-center";
import { useSchoolData } from "@/lib/queries";
import { useCurrentUser, useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** What the words can fill in (cpback Vacation\Support\RegistrationMessage). Group links are buttons in the email already. */
const EMAIL_FIELDS = ["first_name", "name", "guardian_name", "batch", "class", "start_date"];
const SMS_FIELDS = [...EMAIL_FIELDS, "group_links"];
const EMAIL_MAX = 1500;
const LABEL: Record<string, string> = { first_name: "First name", name: "Full name", guardian_name: "Parent or guardian's name", batch: "Batch", class: "Year group", start_date: "Start date", group_links: "Group links" };

export function ServerRegistrationMessage() {
  const { schoolId } = useScope();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const { query, save } = useServerRegistrationMessage(schoolId);
  if (!query.data) return <PageLoading state={loadState(true, query)} />;
  return <RegistrationMessageView page={query.data} editable={canEdit} onSave={async (w) => void (await save.mutateAsync(w))} />;
}

/** The in-browser demo sends nothing; it keeps the words and shows the preview. */
export function DemoRegistrationMessage() {
  const d = useSchoolData();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const school = useStore((s) => s.schools).find((x) => x.id === d.schoolId);
  const session = useStore((s) => s.academicSessions).find((x) => x.id === d.sessionId);
  if (!school) return null;
  return (
    <RegistrationMessageView
      editable={canEdit}
      page={{
        email_text: school.registrationMessage?.email ?? null,
        sms_text: school.registrationMessage?.sms ?? null,
        standard_sms: "Katon360 Classroom: {first_name} is registered for {batch}. Join the group:\n{group_links}",
        sample: {
          first_name: "AMA",
          name: "AMA MENSAH",
          guardian_name: "KOFI MENSAH",
          batch: session?.name ?? "",
          class: d.classes[0]?.name ?? "",
          start_date: session ? fmtDate(session.startDate) : "",
          group_links: groupLinksFor(session?.batch?.groupLinks ?? []).map((l) => `${l.name}: ${l.url}`).join("\n"),
        },
      }}
      onSave={async (w) => {
        const st = useStore.getState();
        st.update("schools", school.id, { registrationMessage: { email: w.email_text, sms: w.sms_text } });
        st.audit({ schoolId: school.id, action: "Vacation registration message updated", target: school.name, category: "school" });
      }}
    />
  );
}

/** The page itself, for the server and the in-browser demo alike. */
export function RegistrationMessageView({ page, editable, onSave }: { page: RegistrationMessagePage; editable: boolean; onSave: (words: RegistrationMessageWords) => Promise<void> }) {
  const [edited, setEdited] = useState<RegistrationMessageWords | null>(null);
  const [busy, setBusy] = useState(false);
  const { email_text: email, sms_text: sms } = edited ?? page;
  const change = (part: Partial<RegistrationMessageWords>) => setEdited({ email_text: email, sms_text: sms, ...part });

  const emailWrong = unknownField(email ?? "", EMAIL_FIELDS);
  const smsWrong = unknownField(sms ?? "", SMS_FIELDS);
  const ownSms = !!sms?.trim();
  const hasLinks = page.sample.group_links !== "";
  const smsPreview = ownSms ? fillFields(sms ?? "", page.sample) : hasLinks ? fillFields(page.standard_sms, page.sample) : "";
  const tooLong = [...smsPreview].length > SMS_MAX;
  const parts = smsParts(smsPreview);
  const wrongText = (field: string | null) => (field ? `{${field}} can't be filled in. Pick fields from the buttons below.` : undefined);
  const changed = !!edited && ((email?.trim() || null) !== page.email_text || (sms?.trim() || null) !== page.sms_text);

  return (
    <>
      <PageHeader
        title="Registration Message"
        description="What a student gets once their place is confirmed: straight after paying, or after registering when there is nothing to pay."
        breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Registration Message" }]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Email</CardTitle>
            <CardDescription>Your words appear at the top of the receipt email. The receipt number, amount, subjects and group links stay as they are. Leave it empty to send the receipt alone.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Your message in the email" htmlFor="rm-email" error={wrongText(emailWrong)}>
              <Textarea id="rm-email" rows={7} maxLength={EMAIL_MAX} disabled={!editable} value={email ?? ""} onChange={(e) => change({ email_text: e.target.value })} data-no-translate />
            </Field>
            {editable && <FieldButtons fields={EMAIL_FIELDS} onPick={(f) => change({ email_text: `${email ?? ""}{${f}}` })} />}
            <Preview label="Preview of the email">
              <p className="font-medium">Payment receipt</p>
              <p className="text-muted-foreground">Your registration is confirmed and paid. Here is your receipt.</p>
              {email?.trim() && (
                <p className="whitespace-pre-wrap" data-no-translate>
                  {fillFields(email, page.sample)}
                </p>
              )}
              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Receipt number, amount, class and subjects</p>
            </Preview>
            <p className="text-xs text-muted-foreground">Students registered in a group get the text, not this email.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Text message</CardTitle>
            <CardDescription>Goes to the student and the parent or guardian, once when they share a phone. Each text uses SMS credit.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sms === null ? (
              <div className="space-y-3 rounded-lg bg-muted/60 p-3 text-sm">
                <p>The standard text is in use. It is sent only when the batch has group links.</p>
                {editable && (
                  <Button size="sm" variant="outline" onClick={() => change({ sms_text: page.standard_sms })}>
                    Write my own text
                  </Button>
                )}
              </div>
            ) : (
              <>
                <Field label="Your text message" htmlFor="rm-sms" error={wrongText(smsWrong) ?? (tooLong ? "This is too long for a text once the names and links are filled in. Shorten it." : undefined)}>
                  <Textarea id="rm-sms" rows={5} maxLength={SMS_MAX} disabled={!editable} value={sms} onChange={(e) => change({ sms_text: e.target.value })} data-no-translate />
                </Field>
                {editable && (
                  <>
                    <FieldButtons fields={SMS_FIELDS} onPick={(f) => change({ sms_text: `${sms}{${f}}` })} />
                    <Button size="sm" variant="outline" onClick={() => change({ sms_text: null })}>
                      Use the standard text
                    </Button>
                  </>
                )}
                <p className="text-xs text-muted-foreground">Your own text is sent for every confirmed place, with or without group links.</p>
                {hasLinks && ownSms && !sms.includes("{group_links}") && <p className="text-xs text-amber-700 dark:text-amber-400">This batch has group links, but your text doesn&apos;t include them. Add Group links to send them by text too.</p>}
              </>
            )}
            <Preview label="Preview of the text">
              {smsPreview ? (
                <p className="break-words whitespace-pre-wrap" data-no-translate>
                  {smsPreview}
                </p>
              ) : (
                <p className="text-muted-foreground">No text is sent, because the batch has no group links.</p>
              )}
            </Preview>
            {smsPreview && (
              <p className={cn("text-xs", tooLong ? "text-destructive" : "text-muted-foreground")}>
                {`${[...smsPreview].length} of ${SMS_MAX} characters`}
                {" · "}
                {parts === 1 ? "1 text for each person" : `${parts} texts for each person`}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      {editable && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" disabled={!edited || busy} onClick={() => setEdited(null)}>
            Discard
          </Button>
          <Button
            disabled={!changed || !!emailWrong || !!smsWrong || tooLong || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave({ email_text: email?.trim() || null, sms_text: sms?.trim() || null });
                setEdited(null);
                toast.success("Registration message saved. New registrations get it from now on.");
              } catch (e) {
                toast.error(errorText(e, "The message couldn't be saved. Try again."));
              } finally {
                setBusy(false);
              }
            }}
          >
            Save message
          </Button>
        </div>
      )}
    </>
  );
}

function FieldButtons({ fields, onPick }: { fields: string[]; onPick: (field: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {fields.map((f) => (
        <Button key={f} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onPick(f)}>
          {LABEL[f]}
        </Button>
      ))}
    </div>
  );
}

function Preview({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</p>
      <div className="space-y-3 rounded-lg border bg-background p-4 text-sm">{children}</div>
    </div>
  );
}
