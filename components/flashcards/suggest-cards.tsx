"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { MathText } from "@/components/common/math-text";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiCourse } from "@/lib/api/courses";
import { useDeckActions, type ApiDeck } from "@/lib/api/flashcards";
import { useApiLearnCourse } from "@/lib/api/learn";
import { useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import type { ID } from "@/lib/types";
import { useRun } from "@/lib/use-run";

type Suggestion = { front: string; back: string; hint: string | null };

/** The most lessons one request reads. */
const MAX_LESSONS = 20;
/** Only these hold words to make cards from. */
const READABLE = ["text", "scorm"];

/**
 * Cards an AI model suggests from the lessons ticked (spec section 30.4).
 * The person keeps the good ones, which go into the editor to be corrected
 * and saved like any others.
 */
export function SuggestCards({ deck, onAdd, onClose }: { deck: ApiDeck; onAdd: (cards: Suggestion[]) => void; onClose: () => void }) {
  const { schoolId, sessionId } = useScope();
  // A student sees the lessons open to them; the teacher sees every lesson in the course.
  const course = useApiCourse(deck.own ? null : schoolId, sessionId, deck.course.id);
  const learn = useApiLearnCourse(deck.own ? schoolId : null, sessionId, deck.course.id);
  const state = loadState(true, deck.own ? learn : course);
  const sections = (deck.own ? learn.data?.sections : course.data?.sections) ?? [];
  const lessons = sections.map((s) => ({ id: s.id, title: s.title, items: (s.items ?? []).filter((i) => READABLE.includes(i.type)) })).filter((s) => s.items.length);

  const actions = useDeckActions();
  const [busy, run] = useRun();
  const [chosen, setChosen] = useState<ReadonlySet<ID>>(new Set());
  const [count, setCount] = useState("10");
  const [found, setFound] = useState<Suggestion[] | null>(null);
  const [kept, setKept] = useState<ReadonlySet<number>>(new Set());
  const flip = <T,>(set: ReadonlySet<T>, value: T) => {
    const next = new Set(set);
    if (!next.delete(value)) next.add(value);
    return next;
  };
  const ask = () =>
    void run(async () => {
      const cards = await actions.suggest(deck.id, [...chosen], Number(count));
      setFound(cards);
      setKept(new Set(cards.map((_, i) => i)));
    });

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Suggest cards with AI</DialogTitle>
          <DialogDescription>{found ? "AI can be wrong. Read each card, and untick the ones you don't want. You can still change them before you save." : "Tick the lessons to make cards from. Nothing is saved until you check the cards."}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {found ? (
            <ul className="space-y-2">
              {found.map((c, i) => (
                <li key={i}>
                  <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                    <Checkbox checked={kept.has(i)} onCheckedChange={() => setKept((k) => flip(k, i))} className="mt-0.5" />
                    <span className="min-w-0 space-y-1 break-words whitespace-pre-wrap" data-no-translate>
                      <span className="block font-medium">
                        <MathText text={c.front} />
                      </span>
                      <span className="block text-muted-foreground">
                        <MathText text={c.back} />
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : state.pending || state.error ? (
            <PageLoading state={state} />
          ) : lessons.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">This subject has no text lessons to make cards from yet.</p>
          ) : (
            <>
              {lessons.map((s) => (
                <fieldset key={s.id} className="space-y-2">
                  <legend className="mb-1 text-sm font-medium" data-no-translate>
                    {s.title}
                  </legend>
                  {s.items.map((i) => (
                    <label key={i.id} className="flex items-center gap-3 text-sm">
                      <Checkbox checked={chosen.has(i.id)} disabled={busy || (!chosen.has(i.id) && chosen.size >= MAX_LESSONS)} onCheckedChange={() => setChosen((c) => flip(c, i.id))} />
                      <span data-no-translate>{i.title}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
              <Field label="How many cards" htmlFor="suggest-count">
                <AppSelect id="suggest-count" className="w-28" value={count} onChange={setCount} disabled={busy} options={["5", "10", "15"].map((n) => ({ value: n, label: n }))} />
              </Field>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={found ? () => setFound(null) : onClose} disabled={busy}>
            {found ? "Back" : "Cancel"}
          </Button>
          {found ? (
            <Button onClick={() => onAdd(found.filter((_, i) => kept.has(i)))} disabled={kept.size === 0}>
              {kept.size === 1 ? "Add 1 card" : `Add ${kept.size} cards`}
            </Button>
          ) : (
            <Button onClick={ask} disabled={busy || chosen.size === 0}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? "Writing cards…" : "Suggest cards"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
