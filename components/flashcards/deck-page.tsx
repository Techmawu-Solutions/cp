"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil, Play, Plus, Trash2, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { hasMath, MathText } from "@/components/common/math-text";
import { PageHeader } from "@/components/common/page-header";
import { DeckForm } from "@/components/flashcards/deck-form";
import { NotInDemo } from "@/components/flashcards/decks";
import { Field } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApiDeck, useDeckActions, type ApiDeck } from "@/lib/api/flashcards";
import { usesApi } from "@/lib/api/mode";
import { cardsToSave, MAX_CARDS, moveRow, rowProblem, type CardRow } from "@/lib/flashcards";
import { uid } from "@/lib/helpers";
import { useCurrentUser } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import type { ID } from "@/lib/types";
import { useRun } from "@/lib/use-run";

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

function CardList({ deck }: { deck: ApiDeck }) {
  if (!deck.cards?.length) return <EmptyState icon={WalletCards} title="No cards in this deck yet" />;
  return (
    <ol className="space-y-3">
      {deck.cards.map((c) => (
        <li key={c.id}>
          <Card className="grid gap-3 p-4 whitespace-pre-wrap sm:grid-cols-2" data-no-translate>
            <p className="min-w-0 font-medium break-words">
              <MathText text={c.front} />
            </p>
            <p className="min-w-0 break-words text-muted-foreground">
              <MathText text={c.back} />
            </p>
          </Card>
        </li>
      ))}
    </ol>
  );
}

const newRow = (): CardRow => ({ key: uid("card"), id: null, front: "", back: "", hint: "" });
const toRows = (deck: ApiDeck): CardRow[] => (deck.cards?.length ? deck.cards.map((c) => ({ key: c.id, id: c.id, front: c.front, back: c.back, hint: c.hint ?? "" })) : [newRow()]);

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
    if (rows.some(rowProblem)) return toast.error("Every card needs a question and an answer");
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
        {rows.map((r, i) => {
          const problem = tried ? rowProblem(r) : null;
          const math = [r.front, r.back].filter((t) => hasMath(t));
          return (
            <li key={r.key}>
              <Card className="gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-muted-foreground">{`Card ${i + 1}`}</p>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={busy || i === 0} onClick={() => setRows((all) => moveRow(all, i, -1))}>
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={busy || i === rows.length - 1} onClick={() => setRows((all) => moveRow(all, i, 1))}>
                      <ArrowDown />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Delete card" disabled={busy} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Question" htmlFor={`front-${r.key}`}>
                    <Textarea id={`front-${r.key}`} rows={2} maxLength={2000} disabled={busy} value={r.front} onChange={(e) => change(r.key, { front: e.target.value })} />
                  </Field>
                  <Field label="Answer" htmlFor={`back-${r.key}`}>
                    <Textarea id={`back-${r.key}`} rows={2} maxLength={2000} disabled={busy} value={r.back} onChange={(e) => change(r.key, { back: e.target.value })} />
                  </Field>
                </div>
                <Field label="Hint (optional)" htmlFor={`hint-${r.key}`}>
                  <Input id={`hint-${r.key}`} maxLength={300} disabled={busy} value={r.hint} onChange={(e) => change(r.key, { hint: e.target.value })} />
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
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted-foreground">Write formulas between dollar signs, for example $E = mc^2$.</p>
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2 border-t bg-background px-1 py-3">
        <Button variant="outline" disabled={busy || full} onClick={() => setRows((all) => [...all, newRow()])}>
          <Plus /> Add card
        </Button>
        <Button onClick={save} disabled={busy || !dirty}>
          Save cards
        </Button>
        {full ? <span className="text-sm text-muted-foreground">{`A deck holds up to ${MAX_CARDS} cards.`}</span> : dirty && <span className="text-sm text-muted-foreground">You have changes that aren&apos;t saved.</span>}
      </div>
    </div>
  );
}
