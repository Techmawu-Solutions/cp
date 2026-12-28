"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleCheck, CircleSlash, Lightbulb, RotateCcw } from "lucide-react";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { MathText } from "@/components/common/math-text";
import { ZoomableImage } from "@/components/common/zoomable-image";
import { PageHeader } from "@/components/common/page-header";
import { NotInDemo } from "@/components/flashcards/decks";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { useApiStudy, useDeckActions } from "@/lib/api/flashcards";
import { usesApi } from "@/lib/api/mode";
import { afterAnswer, gapText, RATINGS, type Rating } from "@/lib/flashcards";
import { loadState } from "@/lib/sources/load";
import type { ID } from "@/lib/types";
import { useRun } from "@/lib/use-run";
import { cn } from "@/lib/utils";

type StudyData = NonNullable<ReturnType<typeof useApiStudy>["data"]>;

const HOME = "/student/flashcards";

/** Studying cards one at a time, from every deck or just one (spec section 30.4). */
export function Study({ deckId }: { deckId: ID | null }) {
  return usesApi("school") ? <ApiStudy deckId={deckId} /> : <NotInDemo />;
}

function ApiStudy({ deckId }: { deckId: ID | null }) {
  const [go, setGo] = useState(0);
  const editable = useSessionEditable();
  const study = useApiStudy(deckId, go);
  const state = loadState(true, study);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Flashcards", href: HOME }, { label: "Study" }]} title="Study flashcards" />
      <SessionBanner />
      {!editable ? (
        <EmptyState title="This session is closed" description="You can read its cards, but not study them." action={<BackToDecks />} />
      ) : !study.data ? (
        <PageLoading state={state} />
      ) : (
        <Go key={go} study={study.data} onMore={() => setGo((n) => n + 1)} />
      )}
    </>
  );
}

const BackToDecks = () => (
  <Link href={HOME} className={buttonVariants({ variant: "outline" })}>
    Back to flashcards
  </Link>
);

/** One side of a card: its picture, then its words. */
function Side({ text, image, className }: { text: string; image: StudyData["cards"][number]["front_image"]; className: string }) {
  return (
    <div className="space-y-4">
      {image?.url && <ZoomableImage key={image.file_id} src={image.url} />}
      {text && (
        <p className={cn("break-words", className)} data-no-translate>
          <MathText text={text} />
        </p>
      )}
    </div>
  );
}

function Go({ study, onMore }: { study: StudyData; onMore: () => void }) {
  const actions = useDeckActions();
  const [queue, setQueue] = useState(study.cards);
  const [shown, setShown] = useState(false);
  const [hint, setHint] = useState(false);
  const [busy, run] = useRun();
  /** Cards set aside in this go: they no longer count in it. */
  const [aside, setAside] = useState(0);
  const card = queue[0];
  const total = study.cards.length - aside;
  const done = total - queue.length;

  const rate = (rating: Rating) =>
    void run(async () => {
      if (!card) return;
      const reply = await actions.review(card.id, rating);
      setQueue((q) => afterAnswer(q, reply));
      setShown(false);
      setHint(false);
    });

  const leaveOut = (until: "tomorrow" | "later") =>
    void run(async () => {
      if (!card) return;
      await actions.setAside(card.id, until);
      setQueue((q) => q.slice(1));
      setAside((n) => n + 1);
      setShown(false);
      setHint(false);
      toast.success(until === "tomorrow" ? "Set aside until tomorrow" : "Set aside until you bring it back");
    });

  // Space shows the answer; 1 to 4 choose how well it was known.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !card || busy) return;
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (at?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
      if (e.key === " " && !shown && !at?.closest("button, a")) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) rate(RATINGS[Number(e.key) - 1]!.rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (study.cards.length === 0) return <EmptyState icon={CircleCheck} title="Nothing to study just now" description="You're up to date. Cards come back when it's time to see them again." action={<BackToDecks />} />;
  if (!card) {
    const more = study.due + study.new > study.cards.length;
    return (
      <EmptyState
        icon={CircleCheck}
        title={more && total > 0 ? "Well done" : "That's all for today"}
        description={total === 0 ? "You set these cards aside." : total === 1 ? "You studied 1 card." : `You studied ${total} cards.`}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {more && <Button onClick={onMore}>Keep studying</Button>}
            <BackToDecks />
          </div>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="space-y-1.5">
        <div className="flex justify-between gap-2 text-sm text-muted-foreground">
          <span className="truncate" data-no-translate>
            {card.deck.subject} · {card.deck.title}
          </span>
          <span className="shrink-0 tabular-nums">{`${done} of ${total} done`}</span>
        </div>
        <Progress value={(done / total) * 100} aria-label="Cards done" />
      </div>
      {card.often_forgotten && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <RotateCcw className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <span>
            <span className="font-medium">You keep forgetting this card.</span> Link it to something you already know, or ask your teacher to explain it.
          </span>
        </p>
      )}
      <Card className="min-h-64 justify-center gap-6 px-6 py-8 text-center whitespace-pre-wrap" aria-live="polite">
        <Side text={card.front} image={card.front_image} className="text-xl font-medium" />
        {hint && !shown && card.hint && (
          <p className="text-sm break-words text-muted-foreground" data-no-translate>
            <MathText text={card.hint} />
          </p>
        )}
        {shown && (
          <div className="border-t pt-6">
            <Side text={card.back} image={card.back_image} className="text-lg" />
          </div>
        )}
      </Card>
      {shown ? (
        <div className="space-y-2">
          <p className="text-center text-sm text-muted-foreground">How well did you know it?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RATINGS.map(({ rating, label }) => (
              <Button key={rating} variant={rating === "good" ? "default" : "outline"} className="h-auto flex-col gap-0.5 py-2" disabled={busy} onClick={() => rate(rating)}>
                <span>{label}</span>
                <span className="text-xs font-normal opacity-80">{gapText(card.next_days[rating])}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {card.hint && !hint && (
            <Button variant="outline" onClick={() => setHint(true)}>
              <Lightbulb /> Show hint
            </Button>
          )}
          <Button onClick={() => setShown(true)}>Show answer</Button>
        </div>
      )}
      <div className="flex justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="text-muted-foreground" disabled={busy} />}>
            <CircleSlash /> Set aside
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-60">
            <DropdownMenuItem onClick={() => leaveOut("tomorrow")}>Until tomorrow</DropdownMenuItem>
            <DropdownMenuItem onClick={() => leaveOut("later")}>Until I bring it back</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
