"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { useApiCourse } from "@/lib/api/courses";
import type { ApiDeck, DeckFields } from "@/lib/api/flashcards";
import { FORGOTTEN_AFTER, LONGEST_GAP_DAYS, NEW_PER_DAY, settingsOf, type DeckSettings } from "@/lib/flashcards";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

const NO_SECTION = "none";

/** Names a new deck, or changes one. Students' own decks have no section and are never shown to anyone else. */
export function DeckForm({
  deck,
  courses,
  staff,
  busy,
  onSave,
  onClose,
}: {
  /** The deck to change, or none for a new one. */
  deck?: ApiDeck;
  /** The courses a new deck can go in. */
  courses: { id: ID; label: string }[];
  staff: boolean;
  busy: boolean;
  onSave: (courseId: ID, fields: DeckFields) => void;
  onClose: () => void;
}) {
  const [courseId, setCourseId] = useState(deck?.course.id ?? (courses.length === 1 ? courses[0]!.id : ""));
  const [title, setTitle] = useState(deck?.title ?? "");
  const [description, setDescription] = useState(deck?.description ?? "");
  const [sectionId, setSectionId] = useState(deck?.section?.id ?? NO_SECTION);
  const [published, setPublished] = useState(deck ? deck.status === "published" : false);
  const [settings, setSettings] = useState(() => settingsOf(deck?.settings));
  const [tried, setTried] = useState(false);
  const titleError = tried && title.trim().length < 2 ? "Give the deck a name" : undefined;
  const courseError = tried && !courseId ? "Choose a subject" : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (title.trim().length < 2 || !courseId) return;
    onSave(courseId, { title, description, sectionId: sectionId === NO_SECTION ? null : sectionId, published: staff ? published : true, settings });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{deck ? "Deck details" : "New deck"}</DialogTitle>
            <DialogDescription>{staff ? "A deck is a set of cards for one of your classes." : "Only you can see the decks you make."}</DialogDescription>
          </DialogHeader>
          {!deck && (
            <Field label="Subject" htmlFor="deck-course" error={courseError} required>
              <AppSelect
                id="deck-course"
                value={courseId}
                onChange={(v) => {
                  setCourseId(v);
                  setSectionId(NO_SECTION);
                }}
                options={courses.map((c) => ({ value: c.id, label: c.label }))}
                placeholder="Choose a subject"
              />
            </Field>
          )}
          <Field label="Name" htmlFor="deck-title" error={titleError} required>
            <Input id="deck-title" value={title} maxLength={190} onChange={(e) => setTitle(e.target.value)} placeholder="Key words: Photosynthesis" />
          </Field>
          <Field label="Description" htmlFor="deck-description">
            <Textarea id="deck-description" value={description} maxLength={500} rows={2} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {staff && courseId && <SectionField key={courseId} courseId={courseId} value={sectionId} onChange={setSectionId} />}
          {staff && (
            <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <Switch checked={published} onCheckedChange={setPublished} className="mt-0.5" />
              <span>
                <span className="block font-medium">Show to students</span>
                <span className="text-muted-foreground">Leave this off until the cards are ready.</span>
              </span>
            </label>
          )}
          <StudySettings value={settings} staff={staff} onChange={setSettings} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {deck ? "Save" : "Create deck"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const GAPS: Record<DeckSettings["longest_gap_days"], string> = { 30: "1 month", 60: "2 months", 90: "3 months", 180: "6 months", 365: "1 year" };

/** How the deck is studied. Closed at first: the usual choices suit most decks. */
function StudySettings({ value, staff, onChange }: { value: DeckSettings; staff: boolean; onChange: (v: DeckSettings) => void }) {
  return (
    <Collapsible className="rounded-lg border">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 p-3 text-left text-sm font-medium">
        <span className="flex-1">Study settings</span>
        <ChevronDown className="size-4 transition-transform group-data-[panel-open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 border-t p-3">
        {staff && <p className="text-sm text-muted-foreground">These apply to every student who studies the deck.</p>}
        <Field label="New cards a day" htmlFor="deck-new" hint="How many cards not seen before this deck gives in one day.">
          <AppSelect
            id="deck-new"
            value={String(value.new_per_day)}
            onChange={(v) => onChange(settingsOf({ ...value, new_per_day: Number(v) }))}
            options={NEW_PER_DAY.map((n) => ({ value: String(n), label: `${n} cards` }))}
          />
        </Field>
        <Field label="Longest wait between reviews" htmlFor="deck-gap" hint="Choose a shorter one before an examination, so every card comes back in time.">
          <AppSelect
            id="deck-gap"
            value={String(value.longest_gap_days)}
            onChange={(v) => onChange(settingsOf({ ...value, longest_gap_days: Number(v) }))}
            options={LONGEST_GAP_DAYS.map((n) => ({ value: String(n), label: GAPS[n] }))}
          />
        </Field>
        <Field label="Mark a card as often forgotten" htmlFor="deck-forgotten">
          <AppSelect
            id="deck-forgotten"
            value={String(value.forgotten_after)}
            onChange={(v) => onChange(settingsOf({ ...value, forgotten_after: Number(v) }))}
            options={FORGOTTEN_AFTER.map((n) => ({ value: String(n), label: `After forgetting it ${n} times` }))}
          />
        </Field>
      </CollapsibleContent>
    </Collapsible>
  );
}

function SectionField({ courseId, value, onChange }: { courseId: ID; value: string; onChange: (v: string) => void }) {
  const { schoolId, sessionId } = useScope();
  const sections = useApiCourse(schoolId, sessionId, courseId).data?.sections ?? [];
  if (!sections.length) return null;
  return (
    <Field label="Section" htmlFor="deck-section" hint="Where in the course these cards belong.">
      <AppSelect id="deck-section" value={value} onChange={onChange} options={[{ value: NO_SECTION, label: "The whole course" }, ...sections.map((s) => ({ value: s.id, label: s.title }))]} />
    </Field>
  );
}
