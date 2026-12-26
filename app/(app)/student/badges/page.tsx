"use client";

import { Medal } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { BADGE_LEVELS, type BadgeLevel } from "@/lib/badges";
import { fmtDate } from "@/lib/helpers";
import { useMyBadges } from "@/lib/sources/badges";
import { cn } from "@/lib/utils";

const LEVEL: Record<BadgeLevel, { name: string; medal: string }> = {
  gold: { name: "Gold", medal: "bg-yellow-400 text-yellow-950" },
  silver: { name: "Silver", medal: "bg-slate-300 text-slate-900" },
  bronze: { name: "Bronze", medal: "bg-amber-700 text-white" },
};
const TYPE: Record<string, string> = { quiz: "Quiz", test: "Test", examination: "Examination" };

function MedalIcon({ level, className }: { level: BadgeLevel; className?: string }) {
  return (
    <span className={cn("inline-flex size-12 shrink-0 items-center justify-center rounded-full", LEVEL[level].medal, className)} aria-hidden>
      <Medal className="size-1/2" />
    </span>
  );
}

/** The badges a student has earned (spec section 38.6), newest first. */
export default function StudentBadgesPage() {
  const { badges, state } = useMyBadges();
  return (
    <>
      <PageHeader title="Badges" description="You earn a badge for each quiz, test or examination you pass." />
      {state.pending || state.error ? (
        <PageLoading state={state} />
      ) : (
        <>
          <ul className="mb-4 grid gap-4 sm:grid-cols-3">
            {BADGE_LEVELS.map(({ level, from }) => (
              <li key={level}>
                <Card>
                  <CardContent className="flex items-center gap-3">
                    <MedalIcon level={level} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{LEVEL[level].name}</p>
                      <p className="text-xs text-muted-foreground">{`${from}% or more`}</p>
                    </div>
                    <p className="text-2xl font-semibold tabular-nums">{badges.filter((b) => b.level === level).length}</p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          {badges.length === 0 ? (
            <EmptyState title="No badges yet" description="Score 50% or more in a quiz, test or examination to earn your first one." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {badges.map((b) => (
                <li key={b.assessmentId}>
                  <Card className="h-full">
                    <CardContent className="flex items-start gap-3">
                      <MedalIcon level={b.level} />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold break-words" data-no-translate>
                          {b.title}
                        </p>
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: b.subjectColor }} aria-hidden />
                          <span data-no-translate>{b.subjectName}</span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          <span>{LEVEL[b.level].name}</span>
                          {" · "}
                          <span>{TYPE[b.type]}</span>
                          {` · ${b.percent}% · ${fmtDate(b.earnedOn)}`}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
