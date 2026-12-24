"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarClock, Check, Loader2, Search, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field } from "@/components/forms/field";
import { BY, CHANNEL, FIELD, PAYMENT, TO } from "@/components/messages/labels";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { CHANNELS, SMS_MAX, smsParts, unknownField, type AudienceBy, type AudienceTo, type Channel, type Draft, type MessageOptions, type MessagePerson, type MessagePreview, type PaymentFilter } from "@/lib/message-center";
import { useMessageActions, useMessagePeople, useMessagePreview } from "@/lib/sources/message-center";
import type { ID } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

export const EMPTY_DRAFT: Draft = { channels: ["sms"], to: ["guardians"], by: "all", ids: [], payment: "paid", subject: "", body: "" };

/** The value once it has stopped changing, so the server isn't asked at every key. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

export function ComposeMessage({ options, draft, onDraft, editable, onSent }: { options: MessageOptions; draft: Draft; onDraft: (d: Draft) => void; editable: boolean; onSent: (id: ID, scheduled: boolean) => void }) {
  const [people, setPeople] = useState<MessagePerson[]>([]);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // One key for one message: a double click or a lost reply never sends it twice.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const now = useNow();
  const box = useRef<HTMLTextAreaElement>(null);
  const actions = useMessageActions();
  const settled = useSettled(draft, 500);
  const preview = useMessagePreview(settled);
  const current = settled === draft && !preview.busy;
  const p = preview.data;

  const set = (patch: Partial<Draft>) => onDraft({ ...draft, ...patch });
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const has = (c: Channel) => draft.channels.includes(c);
  const wrong = unknownField(`${draft.body} ${has("email") ? draft.subject : ""}`, options.fields);
  const total = p ? p.sms.recipients + p.whatsapp.recipients + p.email.recipients : 0;
  const problem =
    draft.channels.length === 0
      ? "Choose SMS, WhatsApp or email."
      : has("sms") && !options.sms_ready
        ? "SMS is not set up for this country yet. Choose WhatsApp or email."
        : draft.to.length === 0 || (draft.by !== "all" && draft.ids.length === 0)
          ? "Choose who gets the message."
          : has("email") && !draft.subject.trim()
            ? "Give the email a subject."
            : !draft.body.trim()
              ? "Write the message first."
              : wrong
                ? "The message has a field that can't be filled in."
                : p && p.sms.too_long > 0
                  ? "The text is too long for an SMS."
                  : p && current && total === 0
                    ? "Nobody you chose can be reached this way."
                    : later && (!at || Date.parse(at) <= now)
                      ? "Choose a time that is still to come."
                      : null;

  const insert = (field: string) => {
    const el = box.current;
    const [from, to] = el ? [el.selectionStart, el.selectionEnd] : [draft.body.length, draft.body.length];
    const word = `{${field}}`;
    set({ body: draft.body.slice(0, from) + word + draft.body.slice(to) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(from + word.length, from + word.length);
    });
  };

  const send = async () => {
    setBusy(true);
    try {
      const id = await actions.send(draft, later ? new Date(at).toISOString() : null, requestKey);
      setRequestKey(crypto.randomUUID());
      toast.success(later ? "Message scheduled." : has("whatsapp") && draft.channels.length === 1 ? "Your WhatsApp messages are ready to send." : "Message on its way.");
      onSent(id, later);
    } catch (e) {
      toast.error(errorText(e, "The message couldn't be sent. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const lists: Partial<Record<AudienceBy, { id: ID; name: string }[]>> = { programmes: options.programmes, classes: options.classes, subjects: options.subjects };
  const list = lists[draft.by];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <fieldset disabled={!editable || busy} className="min-w-0 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>How to send it</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {CHANNELS.map((c) => {
              const { label, hint, icon: Icon } = CHANNEL[c];
              const on = has(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ channels: CHANNELS.filter((x) => toggle(draft.channels, c).includes(x)) })}
                  className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-primary bg-primary/5" : "hover:bg-muted/50")}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Icon className="size-4" /> <span data-no-translate>{label}</span>
                    {on && <Check className="ml-auto size-4 text-primary" />}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">{c === "sms" && !options.sms_ready ? "Not set up for this country yet." : hint}</span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Who gets it</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {(Object.keys(TO) as AudienceTo[]).map((t) => (
                <label key={t} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.to.includes(t)} onCheckedChange={() => set({ to: toggle(draft.to, t) })} /> {TO[t]}
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From">
                <AppSelect
                  aria-label="From"
                  value={draft.by}
                  onChange={(v) => {
                    setPeople([]);
                    set({ by: v as AudienceBy, ids: [] });
                  }}
                  options={(Object.keys(BY) as AudienceBy[]).map((value) => ({ value, label: BY[value] }))}
                />
              </Field>
              {options.vacation && (
                <Field label="Payment" hint={draft.to.includes("teachers") ? "Teachers get it either way." : undefined}>
                  <AppSelect aria-label="Payment" value={draft.payment} onChange={(v) => set({ payment: v as PaymentFilter })} options={(Object.keys(PAYMENT) as PaymentFilter[]).map((value) => ({ value, label: PAYMENT[value] }))} />
                </Field>
              )}
            </div>
            {list && (
              <div className="max-h-56 overflow-y-auto rounded-lg border">
                {list.length === 0 && <p className="p-3 text-sm text-muted-foreground">None in this session yet.</p>}
                {list.map((x) => (
                  <label key={x.id} className="flex items-center gap-2 border-b px-3 py-2 text-sm last:border-b-0 hover:bg-muted/50">
                    <Checkbox checked={draft.ids.includes(x.id)} onCheckedChange={() => set({ ids: toggle(draft.ids, x.id) })} /> <span data-no-translate>{x.name}</span>
                  </label>
                ))}
              </div>
            )}
            {draft.by === "people" && (
              <PeoplePicker
                chosen={people.filter((x) => draft.ids.includes(x.id))}
                onChange={(next) => {
                  setPeople(next);
                  // A teacher picked by name is always meant.
                  set({ ids: next.map((x) => x.id), to: next.some((x) => x.kind === "teacher") && !draft.to.includes("teachers") ? [...draft.to, "teachers"] : draft.to });
                }}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>The message</CardTitle>
            <CardDescription>Add a field and each person&apos;s own details are filled in.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {options.templates.length > 0 && (
              <Field label="Start from a template">
                <AppSelect
                  aria-label="Start from a template"
                  placeholder="Choose a template"
                  value={null}
                  onChange={(id) => {
                    const t = options.templates.find((x) => x.id === id);
                    if (t) set({ body: t.body, subject: t.subject ?? draft.subject });
                  }}
                  options={options.templates.map((t) => ({ value: t.id, label: t.name }))}
                />
              </Field>
            )}
            {has("email") && (
              <Field label="Email subject" htmlFor="message-subject" required>
                <Input id="message-subject" maxLength={150} value={draft.subject} onChange={(e) => set({ subject: e.target.value })} data-no-translate />
              </Field>
            )}
            <Field label="Message" htmlFor="message-body" required error={wrong ? `{${wrong}} can't be filled in. Pick fields from the buttons below.` : undefined}>
              <Textarea id="message-body" ref={box} rows={7} maxLength={2000} value={draft.body} onChange={(e) => set({ body: e.target.value })} data-no-translate />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {options.fields.map((f) => (
                <Button key={f} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => insert(f)}>
                  {FIELD[f] ?? f}
                </Button>
              ))}
            </div>
            {has("sms") && draft.body && (
              <p className={cn("text-xs", p && p.sms.too_long > 0 ? "text-destructive" : "text-muted-foreground")}>
                {`${[...draft.body].length} of ${SMS_MAX} characters`}
                {" · "}
                {smsParts(draft.body) === 1 ? "1 text for each person" : `${smsParts(draft.body)} texts for each person`}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>When</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={later ? "outline" : "secondary"} aria-pressed={!later} onClick={() => setLater(false)}>
                <Send className="size-4" /> Now
              </Button>
              <Button type="button" variant={later ? "secondary" : "outline"} aria-pressed={later} onClick={() => setLater(true)}>
                <CalendarClock className="size-4" /> Later
              </Button>
            </div>
            {later && (
              <Field label="Date and time" htmlFor="message-at" hint="In your device's time. Who gets it is worked out at that time, so people who join before then are included.">
                <Input id="message-at" type="datetime-local" className="max-w-64" value={at} onChange={(e) => setAt(e.target.value)} />
              </Field>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="lg" disabled={!!problem || !current || !p || !!preview.error || busy} onClick={() => setAsking(true)}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : later ? <CalendarClock className="size-4" /> : <Send className="size-4" />}
            {later ? "Schedule message" : "Send message"}
          </Button>
          {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
        </div>
      </fieldset>

      <PreviewCard draft={draft} preview={p} busy={!current} error={preview.error} />

      {p && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={later ? "Schedule this message?" : "Send this message?"}
          description={
            <span className="block space-y-1">
              {later && at && <span className="block" data-no-translate>{fmtDateTime(new Date(at).toISOString())}</span>}
              {has("sms") && <span className="block">{`SMS to ${p.sms.recipients} phones, ${p.sms.parts} texts to pay for`}</span>}
              {has("whatsapp") && <span className="block">{`WhatsApp to ${p.whatsapp.recipients} phones, for you to send one by one`}</span>}
              {has("email") && <span className="block">{`Email to ${p.email.recipients} addresses`}</span>}
              {has("sms") && !later && <span className="block">A text can&apos;t be taken back once it is sent.</span>}
            </span>
          }
          confirmLabel={later ? "Schedule" : "Send"}
          onConfirm={() => void send()}
        />
      )}
    </div>
  );
}

/** Who it reaches and how it reads, as the draft stands. */
function PreviewCard({ draft, preview: p, busy, error }: { draft: Draft; preview?: MessagePreview; busy: boolean; error: Error | null }) {
  const [which, setWhich] = useState(0);
  const sample = p?.samples[Math.min(which, p.samples.length - 1)];
  const count: Record<Channel, number> = { sms: p?.sms.recipients ?? 0, whatsapp: p?.whatsapp.recipients ?? 0, email: p?.email.recipients ?? 0 };
  return (
    <Card className="lg:sticky lg:top-20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Preview {busy && p && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-destructive">{errorText(error, "The preview couldn't be made. Try again.")}</p>
        ) : !p ? (
          <p className="text-sm text-muted-foreground">Choose who gets the message and write it, to see how many people it reaches and how it reads.</p>
        ) : (
          <>
            <ul className="space-y-2 text-sm">
              {draft.channels.map((c) => {
                const { label, icon: Icon } = CHANNEL[c];
                const missing = p.missing[c];
                return (
                  <li key={c}>
                    <div className="flex items-center gap-2">
                      <Icon className="size-4 text-muted-foreground" /> <span data-no-translate>{label}</span>
                      <span className="ml-auto font-semibold tabular-nums">{count[c]}</span>
                    </div>
                    {c === "sms" && <p className="pl-6 text-xs text-muted-foreground">{`${p.sms.parts} texts to pay for`}</p>}
                    {missing.count > 0 && (
                      <details className="pl-6 text-xs text-amber-700 dark:text-amber-400">
                        <summary className="cursor-pointer">
                          <AlertTriangle className="mr-1 inline size-3" />
                          <span>{c === "email" ? `${missing.count} have no email to use` : `${missing.count} have no phone number to use`}</span>
                        </summary>
                        <p className="mt-1 text-muted-foreground" data-no-translate>
                          {missing.names.join(", ")}
                          {missing.count > missing.names.length && ` +${missing.count - missing.names.length}`}
                        </p>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
            {sample && (
              <div>
                <div className="rounded-xl border bg-muted/40 p-3 text-sm">
                  <p className="mb-2 truncate text-xs text-muted-foreground" data-no-translate>
                    {sample.name} · {sample.address}
                  </p>
                  {sample.subject && (
                    <p className="mb-1 font-semibold" data-no-translate>
                      {sample.subject}
                    </p>
                  )}
                  <p className="break-words whitespace-pre-wrap" data-no-translate>
                    {sample.body}
                  </p>
                </div>
                {p.samples.length > 1 && (
                  <Button type="button" size="sm" variant="ghost" className="mt-1" onClick={() => setWhich((which + 1) % p.samples.length)}>
                    See it for someone else
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PeoplePicker({ chosen, onChange }: { chosen: MessagePerson[]; onChange: (people: MessagePerson[]) => void }) {
  const [words, setWords] = useState("");
  const settled = useSettled(words.trim(), 300);
  const { rows, busy } = useMessagePeople(settled);
  const shown = rows.filter((r) => !chosen.some((c) => c.id === r.id));
  return (
    <div className="space-y-2">
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((c) => (
            <Badge key={c.id} variant="secondary" className="gap-1 pr-1">
              <span data-no-translate>{c.name}</span>
              <button type="button" aria-label={`Remove ${c.name}`} className="rounded-full p-0.5 hover:bg-background" onClick={() => onChange(chosen.filter((x) => x.id !== c.id))}>
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search students and teachers by name or number" aria-label="Search students and teachers by name or number" />
        {busy && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {settled.length > 1 && (
        <div className="max-h-56 overflow-y-auto rounded-lg border">
          {shown.length === 0 && !busy && <p className="p-3 text-sm text-muted-foreground">Nobody found.</p>}
          {shown.map((r) => (
            <button key={r.id} type="button" className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/50" onClick={() => onChange([...chosen, r])}>
              <span className="min-w-0 flex-1 truncate" data-no-translate>
                {r.name}
              </span>
              <span className="text-xs text-muted-foreground" data-no-translate>
                {r.detail}
              </span>
              <Badge variant="outline">{r.kind === "teacher" ? "Teacher" : "Student"}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
