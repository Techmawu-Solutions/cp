"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil, Play, Plus, Sparkles, Trash2, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { MathInput, MathTextarea } from "@/components/assessment/math-field";
import { MathToolbar } from "@/components/assessment/math-toolbar";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { hasMath, MathText } from "@/components/common/math-text";
import { PageHeader } from "@/components/common/page-header";
import { PicturePicker } from "@/components/common/picture-picker";
import { ZoomableImage } from "@/components/common/zoomable-image";
import { DeckForm } from "@/components/flashcards/deck-form";
import { NotInDemo } from "@/components/flashcards/decks";
import { SuggestCards } from "@/components/flashcards/suggest-cards";
import { Field } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useApiDeck, useDeckActions, type ApiDeck } from "@/lib/api/flashcards";
import { usesApi } from "@/lib/api/mode";
import { addCards, cardsToSave, MAX_CARDS, moveRow, rowProblem, toPicture, type CardPicture, type CardRow } from "@/lib/flashcards";
import { uid } from "@/lib/helpers";
import { useCurrentUser } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import type { ID } from "@/lib/types";
import { useRun } from "@/lib/use-run";
import { cn } from "@/lib/utils";

/** One deck: its cards to write, or to read through (spec section 30.4). */
export function DeckPage({ id, portal }: { id: ID; portal: "teacher" | "student" }) {
  return usesApi("school") ? <ApiDeckPage id={id} portal={portal} /> : <NotInDemo />;
}

function ApiDeckPage({ id, portal }: { id: ID; portal: "teacher" | "student" }) {
  const deck = useApiDeck(id);
  const state = loadState(true, deck);
  if (!deck.data) return <PageLoading state={state} />;
  return <Deck key={id} deck={deck.data} portal={portal} />;
}

function Deck({ deck, portal }: { deck: ApiDeck; portal: "teacher" | "student" }) {
  const me = useCurrentUser();
  const open = useSessionEditable();
  const actions = useDeckActions();
  const router = useRouter();
  const [busy, run] = useRun();
  const [dialog, setDialog] = useState<"details" | "delete" | null>(null);
  const staff = portal === "teacher";
  const home = `/${portal}/flashcards`;
  const canEdit = open && deck.can_edit;
  const canDelete = canEdit && (!staff || !!me?.can("content.delete"));

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Flashcards", href: home }, { label: deck.course.subject }]}
        title={<span data-no-translate>{deck.title}</span>}
        description={
          <span data-no-translate>
            {staff ? deck.course.title : deck.course.subject}
            {deck.section && ` · ${deck.section.title}`}
            {deck.description && <span className="mt-1 block">{deck.description}</span>}
          </span>
        }
        actions={
          <>
            {staff && <Badge variant={deck.status === "published" ? "secondary" : "outline"}>{deck.status === "published" ? "Shown to students" : "Draft"}</Badge>}
            {!staff && open && deck.counts.cards > 0 && (
              <Link href={`${home}/study?deck=${deck.id}`} className={buttonVariants()}>
                <Play /> Study this deck
              </Link>
            )}
            {canEdit && (
              <Button variant="outline" onClick={() => setDialog("details")}>
                <Pencil /> Deck details
              </Button>
            )}
            {canDelete && (
              <Button variant="outline" onClick={() => setDialog("delete")}>
                <Trash2 /> Delete
              </Button>
            )}
          </>
        }
      />
      <SessionBanner />
      {!staff && <CardsToNote deck={deck} open={open} />}
      {canEdit ? <CardEditor deck={deck} /> : <CardList deck={deck} />}
      {dialog === "details" && (
        <DeckForm
          deck={deck}
          staff={staff}
          courses={[]}
          busy={busy}
          onClose={() => setDialog(null)}
          onSave={(_, fields) =>
            void run(async () => {
              await actions.update(deck.id, fields);
              setDialog(null);
              toast.success("Deck saved");
            })
          }
        />
      )}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => setDialog(o ? "delete" : null)}
        title="Delete this deck?"
        description={staff ? "Its cards and your students' progress on them are deleted too. This can't be undone." : "Its cards and your progress on them are deleted too. This can't be undone."}
        confirmLabel="Delete deck"
        destructive
        onConfirm={() =>
          void run(async () => {
            await actions.remove(deck.id);
            toast.success("Deck deleted");
            router.replace(home);
          })
        }
      />
    </>
  );
}

/** The student's cards set aside, to bring back, and the ones they keep forgetting. */
function CardsToNote({ deck, open }: { deck: ApiDeck; open: boolean }) {
  const actions = useDeckActions();
  const [busy, run] = useRun();
  const aside = deck.cards?.filter((c) => c.set_aside) ?? [];
  const forgotten = deck.cards?.filter((c) => c.often_forgotten && !c.set_aside) ?? [];
  const words = (c: (typeof aside)[number]) => (c.front || c.back ? <MathText text={c.front || c.back} /> : null);
  if (!aside.length && !forgotten.length) return null;
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      {aside.length > 0 && (
        <Card className="gap-3 p-4">
          <div>
            <h2 className="font-semibold">Cards you set aside</h2>
            <p className="text-sm text-muted-foreground">You aren&apos;t asked about these for now.</p>
          </div>
          <ul className="divide-y">
            {aside.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words" data-no-translate>
                    {words(c)}
                  </p>
                  <p className="text-xs text-muted-foreground">{c.set_aside === "tomorrow" ? "Until tomorrow" : "Until you bring it back"}</p>
                </div>
                {open && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await actions.bringBack(c.id);
                        toast.success("The card is back");
                      })
                    }
                  >
                    Bring back
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {forgotten.length > 0 && (
        <Card className="gap-3 p-4">
          <div>
            <h2 className="font-semibold">Cards you keep forgetting</h2>
            <p className="text-sm text-muted-foreground">Read these again, or ask your teacher to explain them.</p>
          </div>
          <ul className="divide-y">
            {forgotten.map((c) => (
              <li key={c.id} className="line-clamp-2 py-2 text-sm break-words" data-no-translate>
                {words(c)}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function CardList({ deck }: { deck: ApiDeck }) {
  if (!deck.cards?.length) return <EmptyState icon={WalletCards} title="No cards in this deck yet" />;
  return (
    <ol className="space-y-3">
      {deck.cards.map((c) => (
        <li key={c.id}>
          <Card className="grid gap-3 p-4 whitespace-pre-wrap sm:grid-cols-2" data-no-translate>
            {[
              { text: c.front, image: c.front_image, className: "font-medium" },
              { text: c.back, image: c.back_image, className: "text-muted-foreground" },
            ].map((side, i) => (
              <div key={i} className={cn("min-w-0 space-y-2 break-words", side.className)}>
                {side.image?.url && <ZoomableImage src={side.image.url} className="block w-fit max-w-xs" />}
                {side.text && (
                  <p>
                    <MathText text={side.text} />
                  </p>
                )}
              </div>
            ))}
          </Card>
        </li>
      ))}
    </ol>
  );
}

const newRow = (): CardRow => ({ key: uid("card"), id: null, front: "", back: "", hint: "", frontPicture: null, backPicture: null });
const toRows = (deck: ApiDeck): CardRow[] => (deck.cards?.length ? deck.cards.map((c) => ({ key: c.id, id: c.id, front: c.front, back: c.back, hint: c.hint ?? "", frontPicture: toPicture(c.front_image), backPicture: toPicture(c.back_image) })) : [newRow()]);

/** Every card in the deck, saved together. */
function CardEditor({ deck }: { deck: ApiDeck }) {
  const actions = useDeckActions();
  const [busy, run] = useRun();
  const [rows, setRows] = useState(() => toRows(deck));
  const [saved, setSaved] = useState(() => JSON.stringify(cardsToSave(toRows(deck))));
  const [tried, setTried] = useState(false);
  const cards = cardsToSave(rows);
  const dirty = JSON.stringify(cards) !== saved;
  const full = rows.length >= MAX_CARDS;
  const [suggesting, setSuggesting] = useState(false);

  // Unsaved changes: warn before the tab closes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (key: string, patch: Partial<CardRow>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const save = () => {
    setTried(true);
    if (rows.some(rowProblem)) return toast.error("Every card needs something on both sides");
    void run(async () => {
      const next = toRows(await actions.saveCards(deck.id, cards));
      setRows(next);
      setSaved(JSON.stringify(cardsToSave(next)));
      setTried(false);
      toast.success("Cards saved");
    });
  };

  return (
    <div className="space-y-4">
      <ol className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key}>
            <CardFields
              row={r}
              number={i + 1}
              last={i === rows.length - 1}
              problem={tried ? rowProblem(r) : null}
              busy={busy}
              onChange={(patch) => change(r.key, patch)}
              onMove={(by) => setRows((all) => moveRow(all, i, by))}
              onDelete={() => setRows((all) => all.filter((x) => x.key !== r.key))}
            />
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">Press Equation to write a formula, or type LaTeX between dollar signs, for example $E = mc^2$.</p>
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2 border-t bg-background px-1 py-3">
        <Button variant="outline" disabled={busy || full} onClick={() => setRows((all) => [...all, newRow()])}>
          <Plus /> Add card
        </Button>
        {deck.can_suggest && (
          <Button variant="outline" disabled={busy || full} onClick={() => setSuggesting(true)}>
            <Sparkles /> Suggest cards with AI
          </Button>
        )}
        <Button onClick={save} disabled={busy || !dirty}>
          Save cards
        </Button>
        {full ? <span className="text-sm text-muted-foreground">{`A deck holds up to ${MAX_CARDS} cards.`}</span> : dirty && <span className="text-sm text-muted-foreground">You have changes that aren&apos;t saved.</span>}
      </div>
      {suggesting && (
        <SuggestCards
          deck={deck}
          onClose={() => setSuggesting(false)}
          onAdd={(found) => {
            setRows((all) => addCards(all, found, () => uid("card")));
            setSuggesting(false);
          }}
        />
      )}
    </div>
  );
}

/** One card's question, answer and hint, with the equation editor for whichever was typed in last. */
function CardFields({
  row: r,
  number,
  last,
  problem,
  busy,
  onChange,
  onMove,
  onDelete,
}: {
  row: CardRow;
  number: number;
  last: boolean;
  problem: string | null;
  busy: boolean;
  onChange: (patch: Partial<CardRow>) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const front = useRef<HTMLTextAreaElement>(null);
  const lastField = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const typedIn = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    lastField.current = e.currentTarget;
  };
  const math = [r.front, r.back, r.hint].filter((t) => hasMath(t));
  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-medium text-muted-foreground">{`Card ${number}`}</p>
        {!busy && <MathToolbar target={() => lastField.current ?? front.current} />}
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={busy || number === 1} onClick={() => onMove(-1)}>
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={busy || last} onClick={() => onMove(1)}>
            <ArrowDown />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Delete card" disabled={busy} onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Question" htmlFor={`front-${r.key}`}>
          <MathTextarea ref={front} id={`front-${r.key}`} rows={2} maxLength={2000} disabled={busy} value={r.front} onFocus={typedIn} onChange={(e) => onChange({ front: e.target.value })} />
          <PictureField side="question" value={r.frontPicture} busy={busy} onChange={(frontPicture) => onChange({ frontPicture })} />
        </Field>
        <Field label="Answer" htmlFor={`back-${r.key}`}>
          <MathTextarea id={`back-${r.key}`} rows={2} maxLength={2000} disabled={busy} value={r.back} onFocus={typedIn} onChange={(e) => onChange({ back: e.target.value })} />
          <PictureField side="answer" value={r.backPicture} busy={busy} onChange={(backPicture) => onChange({ backPicture })} />
        </Field>
      </div>
      <Field label="Hint (optional)" htmlFor={`hint-${r.key}`}>
        <MathInput id={`hint-${r.key}`} maxLength={300} disabled={busy} value={r.hint} onFocus={typedIn} onChange={(e) => onChange({ hint: e.target.value })} />
      </Field>
      {math.length > 0 && (
        <div className="space-y-1 rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-wrap" data-no-translate>
          {math.map((t, n) => (
            <p key={n}>
              <MathText text={t} />
            </p>
          ))}
        </div>
      )}
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </Card>
  );
}

function PictureField({ side, value, busy, onChange }: { side: "question" | "answer"; value: CardPicture | null; busy: boolean; onChange: (p: CardPicture | null) => void }) {
  const pick = (src: string) => onChange({ src, fileId: null });
  if (busy && !value) return null;
  if (!value) return <PicturePicker label={side === "question" ? "Add a picture to the question" : "Add a picture to the answer"} text="Picture" onPick={pick} />;
  return (
    <div className="flex flex-wrap items-end gap-2">
      {value.src ? <ZoomableImage src={value.src} className="max-w-[12rem] [&_img]:max-h-40" /> : <p className="text-xs text-muted-foreground">This picture is still being checked.</p>}
      {!busy && (
        <div className="flex gap-1">
          <PicturePicker label="Replace picture" text="Replace" onPick={pick} />
          <Button type="button" variant="ghost" size="xs" className="text-destructive" onClick={() => onChange(null)}>
            Remove
          </Button>
        </div>
      )}
    </div>
  );
}
