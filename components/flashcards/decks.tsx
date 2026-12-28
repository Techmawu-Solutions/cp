"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, Flame, Layers, Lock, Play, Plus, Sparkle, WalletCards } from "lucide-react";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { DeckForm } from "@/components/flashcards/deck-form";
import { MasteryBar } from "@/components/flashcards/mastery";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useApiCourses } from "@/lib/api/courses";
import { useApiDecks, useApiStreak, useApiStudy, useDeckActions, type ApiDeck } from "@/lib/api/flashcards";
import { useApiLearnCourses } from "@/lib/api/learn";
import { usesApi } from "@/lib/api/mode";
import { masteryOf } from "@/lib/flashcards";
import { useCurrentUser, useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import type { ID } from "@/lib/types";
import { useRun } from "@/lib/use-run";

const TITLE = "Flashcards";

/** Flashcards run on the server only. */
export function NotInDemo() {
  return (
    <>
      <PageHeader title={TITLE} />
      <EmptyState icon={WalletCards} title="Flashcards aren't part of the demo" description="They work in schools that use the live platform." />
    </>
  );
}

/** Decks in course order, each course's together. */
function byCourse(decks: ApiDeck[]): ApiDeck[][] {
  const groups = new Map<ID, ApiDeck[]>();
  decks.forEach((d) => groups.set(d.course.id, [...(groups.get(d.course.id) ?? []), d]));
  return [...groups.values()].sort((a, b) => a[0]!.course.title.localeCompare(b[0]!.course.title));
}

function Groups({ decks, withClass, children }: { decks: ApiDeck[]; withClass: boolean; children: (d: ApiDeck) => React.ReactNode }) {
  return (
    <div className="space-y-6">
      {byCourse(decks).map((group) => (
        <section key={group[0]!.course.id}>
          <h2 className="mb-2 flex items-center gap-2 font-semibold" data-no-translate>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: group[0]!.course.color }} />
            {group[0]!.course.subject}
            {withClass && <span className="text-sm font-normal text-muted-foreground">· {group[0]!.course.class}</span>}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.map((d) => children(d))}</div>
        </section>
      ))}
    </div>
  );
}

const cardsText = (n: number) => (n === 1 ? "1 card" : `${n} cards`);

function DeckTitle({ deck, href }: { deck: ApiDeck; href: string }) {
  return (
    <div className="min-w-0">
      <Link href={href} className="font-semibold hover:underline" data-no-translate>
        {deck.title}
      </Link>
      {deck.section && (
        <p className="truncate text-xs text-muted-foreground" data-no-translate>
          {deck.section.title}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Teachers
// ---------------------------------------------------------------------------

export function TeacherDecks() {
  return usesApi("school") ? <ApiTeacherDecks /> : <NotInDemo />;
}

function ApiTeacherDecks() {
  const { schoolId, sessionId } = useScope();
  const me = useCurrentUser();
  const editable = useSessionEditable();
  const decks = useApiDecks();
  const courses = useApiCourses(schoolId, sessionId);
  const actions = useDeckActions();
  const router = useRouter();
  const [busy, run] = useRun();
  const [adding, setAdding] = useState(false);
  const [course, setCourse] = useState("all");
  const state = loadState(!!sessionId, decks, courses);
  if (state.pending || state.error) return <PageLoading state={state} />;

  const options = (courses.data ?? []).map((c) => ({ id: c.id, label: `${c.subject.name} · ${c.class.name}` }));
  const canAdd = editable && !!me?.can("content.create") && options.length > 0;
  const all = decks.data ?? [];
  const shown = all.filter((d) => course === "all" || d.course.id === course);

  return (
    <>
      <PageHeader
        title={TITLE}
        description="Cards for your classes to remember definitions, formulas and vocabulary."
        actions={
          canAdd && (
            <Button onClick={() => setAdding(true)}>
              <Plus /> New deck
            </Button>
          )
        }
      />
      <SessionBanner />
      {all.length > 0 && options.length > 1 && (
        <AppSelect className="mb-4 w-full max-w-xs" value={course} onChange={setCourse} aria-label="Class" options={[{ value: "all", label: "All classes" }, ...options.map((o) => ({ value: o.id, label: o.label }))]} />
      )}
      {shown.length === 0 ? (
        <EmptyState
          icon={WalletCards}
          title="No flashcards yet"
          description={options.length ? "Make a deck, add its cards, then show it to students." : "Your school administrator assigns subjects to teachers."}
        />
      ) : (
        <Groups decks={shown} withClass>
          {(d) => (
            <Card key={d.id} className="h-full gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <DeckTitle deck={d} href={`/teacher/flashcards/${d.id}`} />
                <Badge variant={d.status === "published" ? "secondary" : "outline"}>{d.status === "published" ? "Shown to students" : "Draft"}</Badge>
              </div>
              <p className="mt-auto flex flex-wrap gap-x-2 text-sm text-muted-foreground">
                <span>{cardsText(d.counts.cards)}</span>
                <span>{d.counts.studied === 1 ? "1 student has studied it" : `${d.counts.studied} students have studied it`}</span>
              </p>
            </Card>
          )}
        </Groups>
      )}
      {adding && (
        <DeckForm
          staff
          courses={options}
          busy={busy}
          onClose={() => setAdding(false)}
          onSave={(courseId, fields) => void run(async () => router.push(`/teacher/flashcards/${(await actions.create(courseId, fields)).id}`))}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------

export function StudentDecks() {
  return usesApi("school") ? <ApiStudentDecks /> : <NotInDemo />;
}

function ApiStudentDecks() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const decks = useApiDecks();
  const streak = useApiStreak().data;
  const courses = useApiLearnCourses(schoolId, sessionId);
  // Only for its counts: the study page reads its own.
  const today = useApiStudy(null, -1);
  const actions = useDeckActions();
  const router = useRouter();
  const [busy, run] = useRun();
  const [adding, setAdding] = useState(false);
  const state = loadState(!!sessionId, decks, courses, today);
  if (state.pending || state.error) return <PageLoading state={state} />;

  const all = decks.data ?? [];
  const options = (courses.data ?? []).map((c) => ({ id: c.id, label: c.subject.name }));
  const ready = today.data?.cards.length ?? 0;

  return (
    <>
      <PageHeader
        title={TITLE}
        description="Study a few cards each day. Cards you know come back later; cards you forget come back sooner."
        actions={
          editable && (
            <>
              {ready > 0 && (
                <Link href="/student/flashcards/study" className={buttonVariants()}>
                  <Play /> Study now
                </Link>
              )}
              {options.length > 0 && (
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <Plus /> New deck
                </Button>
              )}
            </>
          )
        }
      />
      <SessionBanner />
      {all.length === 0 ? (
        <EmptyState icon={WalletCards} title="No flashcards yet" description={options.length ? "Your teachers' decks will appear here. You can also make your own." : "You're not registered for any subjects yet."} />
      ) : (
        <>
          {editable && (
            <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="To review today" value={today.data?.due ?? 0} icon={Layers} tone="amber" />
              <StatCard label="New cards today" value={today.data?.new ?? 0} icon={Sparkle} />
              <StatCard label="Answered today" value={today.data?.reviewed_today ?? 0} icon={CalendarCheck} tone="green" />
              <StatCard label="Days studied in a row" value={streak?.days ?? 0} icon={Flame} tone="rose" />
            </div>
          )}
          <Groups decks={all} withClass={false}>
            {(d) => (
              <Card key={d.id} className="h-full gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <DeckTitle deck={d} href={`/student/flashcards/${d.id}`} />
                  {d.own && (
                    <Badge variant="outline" className="gap-1">
                      <Lock className="size-3" /> Only you
                    </Badge>
                  )}
                </div>
                <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
                  <span>{cardsText(d.counts.cards)}</span>
                  <span>{`${d.counts.known} known well`}</span>
                  {d.counts.forgotten > 0 && <span className="text-amber-700 dark:text-amber-300">{`${d.counts.forgotten} often forgotten`}</span>}
                  {d.counts.set_aside > 0 && <span>{`${d.counts.set_aside} set aside`}</span>}
                </p>
                {d.counts.cards > 0 && <MasteryBar mastery={masteryOf([d.counts])} />}
                {editable && d.counts.cards > 0 && (
                  <div className="mt-auto">
                    <Link href={`/student/flashcards/study?deck=${d.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Study this deck
                    </Link>
                  </div>
                )}
              </Card>
            )}
          </Groups>
        </>
      )}
      {adding && (
        <DeckForm
          staff={false}
          courses={options}
          busy={busy}
          onClose={() => setAdding(false)}
          onSave={(courseId, fields) => void run(async () => router.push(`/student/flashcards/${(await actions.create(courseId, fields)).id}`))}
        />
      )}
    </>
  );
}
