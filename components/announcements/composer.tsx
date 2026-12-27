"use client";

import { useState } from "react";
import { CalendarClock, Loader2, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RichTextEditor } from "@/components/common/rich-text-editor";
import { Field } from "@/components/forms/field";
import { GROUPS, GROUP_LABEL, type Group } from "@/lib/announcements";
import type { OutgoingAnnouncement } from "@/lib/api/announcements";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { useNow } from "@/lib/use-now";

/** How many an audience is now, as the server counted it. */
export interface Reach {
  people: number;
  schools?: number;
  groups: Partial<Record<Group, number>>;
}

export const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** Administrators, teachers, students and parents. */
export function GroupChecks({ value, onChange }: { value: Group[]; onChange: (v: Group[]) => void }) {
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      {GROUPS.map((g) => (
        <label key={g} className="flex items-center gap-2 text-sm">
          <Checkbox checked={value.includes(g)} onCheckedChange={() => onChange(GROUPS.filter((x) => toggle(value, g).includes(x)))} /> {GROUP_LABEL[g]}
        </label>
      ))}
    </div>
  );
}

/** A list to tick, with a search once it is long. */
export function CheckList({ label, items, value, onChange, translate }: { label: string; items: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void; translate?: boolean }) {
  const [words, setWords] = useState("");
  const shown = items.filter((i) => i.name.toLowerCase().includes(words.trim().toLowerCase()));
  return (
    <div role="group" aria-label={label} className="rounded-lg border">
      {items.length > 10 && (
        <div className="relative border-b p-2">
          <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search this list" aria-label="Search this list" />
        </div>
      )}
      <div className="max-h-52 overflow-y-auto">
        {shown.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nothing to choose here.</p>}
        {shown.map((i) => (
          <label key={i.id} className="flex items-center gap-2 border-b px-3 py-2 text-sm last:border-b-0 hover:bg-muted/50">
            <Checkbox checked={value.includes(i.id)} onCheckedChange={() => onChange(toggle(value, i.id))} /> <span data-no-translate={translate ? undefined : true}>{i.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Writing an announcement (spec section 41.4), the same for a school and for
 * the platform: who gets it (`children`), the words, when it goes, and how
 * many people that is before Send can be pressed.
 */
export function AnnouncementComposer({
  children,
  problem: audienceProblem,
  reach,
  onSend,
  onDone,
}: {
  children: React.ReactNode;
  /** What is still missing from who gets it. */
  problem: string | null;
  reach: { data?: Reach; isFetching: boolean; error: Error | null };
  onSend: (a: OutgoingAnnouncement) => Promise<void>;
  onDone: () => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(false);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // One key for one announcement: a double click or a lost reply never sends it twice.
  const [requestKey] = useState(() => crypto.randomUUID());
  const now = useNow();
  const counted = audienceProblem ? undefined : reach.data;
  const people = counted?.people ?? 0;
  const problem =
    audienceProblem ??
    (counted && people === 0
      ? "Nobody you chose can get this announcement."
      : title.trim().length < 3
        ? "Give the announcement a title."
        : body.trim() === ""
          ? "Write the announcement first."
          : later && (!at || Date.parse(at) <= now)
            ? "Choose a time that is still to come."
            : null);

  const send = async () => {
    setBusy(true);
    try {
      await onSend({ title: title.trim(), body: body.trim(), email, at: later ? new Date(at).toISOString() : null, requestKey });
      toast.success(later ? "Announcement scheduled" : "Announcement sent");
      onDone();
    } catch (e) {
      toast.error(errorText(e, "The announcement couldn't be sent. Try again."));
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Who gets it</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">{children}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>The announcement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Title" htmlFor="an-title" required>
              <Input id="an-title" value={title} maxLength={190} onChange={(e) => setTitle(e.target.value)} data-no-translate />
            </Field>
            <Field label="Message" htmlFor="an-body" required>
              <RichTextEditor id="an-body" value={body} onChange={setBody} minHeight="10rem" />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={email} onCheckedChange={(v) => setEmail(v === true)} />
              <span>Also send it by email, to those who have an email address and email alerts on</span>
            </label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>When</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={later ? "outline" : "secondary"} aria-pressed={!later} onClick={() => setLater(false)}>
                <Send /> Now
              </Button>
              <Button type="button" variant={later ? "secondary" : "outline"} aria-pressed={later} onClick={() => setLater(true)}>
                <CalendarClock /> Later
              </Button>
            </div>
            {later && (
              <Field label="Date and time" htmlFor="an-at" hint="In your device's time, up to 60 days ahead. Who gets it is worked out at that time, so people who join before then are included.">
                <Input id="an-at" type="datetime-local" className="max-w-64" value={at} onChange={(e) => setAt(e.target.value)} />
              </Field>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="lg" disabled={!!problem || !counted || reach.isFetching || busy} onClick={() => setAsking(true)}>
            {busy ? <Loader2 className="animate-spin" /> : later ? <CalendarClock /> : <Send />}
            {later ? "Schedule announcement" : "Send announcement"}
          </Button>
          <Button type="button" size="lg" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
        </div>
      </fieldset>

      <Card className="lg:sticky lg:top-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            How many people {reach.isFetching && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
          </CardTitle>
        </CardHeader>
        <CardContent aria-live="polite">
          {audienceProblem ? (
            <p className="text-sm text-muted-foreground">{audienceProblem}</p>
          ) : reach.error ? (
            <p className="text-sm text-destructive">{errorText(reach.error, "The people couldn't be counted. Try again.")}</p>
          ) : !counted ? (
            <p className="text-sm text-muted-foreground">Counting…</p>
          ) : (
            <>
              <p className="text-3xl font-semibold tabular-nums">{people.toLocaleString()}</p>
              {counted.schools !== undefined && <p className="text-sm text-muted-foreground">{counted.schools === 1 ? "in 1 school" : `in ${counted.schools} schools`}</p>}
              <ul className="mt-3 space-y-1.5 text-sm">
                {GROUPS.filter((g) => counted.groups[g] !== undefined).map((g) => (
                  <li key={g} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{GROUP_LABEL[g]}</span>
                    <span className="font-medium tabular-nums">{counted.groups[g]!.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
              {counted.groups.parents === 0 && <p className="mt-3 text-xs text-muted-foreground">Only parents who can sign in are counted.</p>}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={later ? "Schedule this announcement?" : "Send this announcement?"}
        description={
          <span className="block space-y-1">
            {later && at && (
              <span className="block" data-no-translate>
                {fmtDateTime(new Date(at).toISOString())}
              </span>
            )}
            <span className="block">{people === 1 ? "1 person gets it" : `${people} people get it`}</span>
            {!later && <span className="block">Notifications can&apos;t be taken back once they are sent.</span>}
          </span>
        }
        confirmLabel={later ? "Schedule" : "Send"}
        onConfirm={() => void send()}
      />
    </div>
  );
}
