"use client";

import Link from "next/link";
import { Flame, WalletCards } from "lucide-react";
import { useSessionEditable } from "@/components/academic/session-banner";
import { LinkButton } from "@/components/common/link-button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiDecks, useApiStreak } from "@/lib/api/flashcards";
import { masteryBySubject, masteryOf, type Mastery } from "@/lib/flashcards";
import { cn } from "@/lib/utils";

/** Cards known well, then cards still being learned; what's left hasn't been studied yet. */
export function MasteryBar({ mastery, className }: { mastery: Mastery; className?: string }) {
  const share = (n: number) => `${mastery.cards ? (n / mastery.cards) * 100 : 0}%`;
  return (
    <div aria-hidden className={cn("flex h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div className="bg-emerald-500" style={{ width: share(mastery.known) }} />
      <div className="bg-amber-400" style={{ width: share(mastery.learning) }} />
    </div>
  );
}

function Key({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-2.5 shrink-0 rounded-full", color)} />
      {children}
    </span>
  );
}

/** The student dashboard's card (spec section 30.4). Not there until the student has cards to study. */
export function MasteryCard({ className }: { className?: string }) {
  const editable = useSessionEditable();
  const streak = useApiStreak().data;
  const subjects = masteryBySubject(useApiDecks().data ?? []);
  if (!subjects.length) return null;
  const all = masteryOf(subjects.map((s) => ({ ...s, new: s.cards - s.known - s.learning })));
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <WalletCards className="size-4" /> Flashcard mastery
        </CardTitle>
        <CardDescription>A card is known well once you remember it for three weeks.</CardDescription>
        <CardAction>
          <Link href="/student/flashcards" className="text-xs text-primary hover:underline">
            All flashcards
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <MasteryBar mastery={all} className="h-3 flex-1" />
          <span className="text-2xl font-semibold tabular-nums">{all.percent}%</span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Key color="bg-emerald-500">{`${all.known} known well`}</Key>
          <Key color="bg-amber-400">{`${all.learning} still learning`}</Key>
          <Key color="bg-muted-foreground/30">{`${all.cards - all.known - all.learning} not studied yet`}</Key>
        </div>
        {editable && !!streak?.days && (
          <p className="flex items-center gap-2 text-sm">
            <Flame className="size-4 shrink-0 text-rose-600 dark:text-rose-300" />
            <span>
              <span className="font-medium">{streak.days === 1 ? "Studied 1 day in a row" : `Studied ${streak.days} days in a row`}</span>
              {!streak.studied_today && (all.due > 0 || all.known + all.learning < all.cards) && <span className="text-muted-foreground"> Study today to keep it going.</span>}
            </span>
          </p>
        )}
        {editable && all.due > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-accent/40 p-3">
            <p className="min-w-0 flex-1 text-sm font-medium">{all.due === 1 ? "1 card to review today" : `${all.due} cards to review today`}</p>
            <LinkButton href="/student/flashcards/study" size="sm">
              Study now
            </LinkButton>
          </div>
        )}
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {subjects.map((s) => (
            <li key={s.id}>
              <div className="mb-1.5 flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="truncate font-medium" data-no-translate>
                  {s.subject}
                </span>
                <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground tabular-nums">{`${s.known} of ${s.cards}`}</span>
              </div>
              <MasteryBar mastery={s} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
