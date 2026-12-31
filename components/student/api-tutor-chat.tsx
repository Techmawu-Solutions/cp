"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, SendHorizontal, Sparkles, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { Bubble, IntakeCard, STARTERS, useAskFirst } from "@/components/student/tutor-chat";
import { useApiLearnCourses } from "@/lib/api/learn";
import { useApiTutorChat, useAskTutor, useClearTutorChat, useSaveTutorIntake, type ApiTutorChat } from "@/lib/api/tutor";
import { loadState } from "@/lib/sources/load";
import { useScope, useTenant } from "@/lib/session";
import { firstQuestion } from "@/lib/tutor/first-question";
import type { TutorIntake } from "@/lib/tutor/context";
import type { TutorLearner } from "@/lib/tutor/types";
import { cn } from "@/lib/utils";
import { errorText } from "@/lib/errors";

/** Katon AI Tutor on the server (spec section 30.3). The browser never sends the tutor's knowledge. */
export function ApiTutorChat({ initialCourseId, ask }: { initialCourseId?: string; ask?: boolean }) {
  const { schoolId, school, sessionId } = useScope();
  const { school: tenant } = useTenant();
  const courses = useApiLearnCourses(schoolId, sessionId);
  const [picked, setPicked] = useState<string | undefined>(initialCourseId);
  const [asking, setAsking] = useState(!!ask);
  const rows = courses.data ?? [];
  const course = rows.find((c) => c.id === picked) ?? rows[0];
  const state = loadState(true, courses);

  if (!(school ?? tenant)?.aiTutor) return <EmptyState icon={Sparkles} title="Katon AI Tutor isn't available at your school yet" description="Your school can ask the platform administrator to turn it on." />;
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!course) return <EmptyState icon={Sparkles} title="You're not registered for any subjects yet" description="Katon AI Tutor helps with the subjects your school registers you for." />;

  return (
    <div className="grid gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="md:hidden">
        <AppSelect value={course.id} onChange={setPicked} aria-label="Subject" options={rows.map((c) => ({ value: c.id, label: c.subject.name }))} />
      </div>
      <nav aria-label="Subjects" className="hidden space-y-1 md:block">
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Your subjects</p>
        {rows.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setPicked(c.id)}
            aria-current={c.id === course.id ? "true" : undefined}
            className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-muted", c.id === course.id && "bg-muted font-medium")}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.subject.color }} />
            <span className="truncate">{c.subject.name}</span>
          </button>
        ))}
      </nav>
      <ApiConversation
        key={course.id}
        courseId={course.id}
        subject={course.subject.name}
        question={asking && course.id === initialCourseId ? firstQuestion(course.subject.name, course.progress.next?.title) : undefined}
        onAsked={() => setAsking(false)}
      />
    </div>
  );
}

function learnerOf(data: ApiTutorChat): TutorLearner {
  const l = data.learner;
  return {
    style: (l.style as TutorLearner["style"]) ?? undefined,
    goal: (l.goal as TutorLearner["goal"]) ?? undefined,
    confidence: (l.confidence as TutorLearner["confidence"]) ?? undefined,
    struggles: l.struggles ?? undefined,
    lessonsDone: l.lessonsDone,
    lessonsTotal: l.lessonsTotal,
    nextLessonId: l.nextLessonId ?? undefined,
    average: l.average ?? undefined,
    marked: l.marked,
    missed: l.missed,
    dueSoon: l.dueSoon,
  };
}

function ApiConversation({ courseId, subject, question, onAsked }: { courseId: string; subject: string; question?: string; onAsked: () => void }) {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const chat = useApiTutorChat(schoolId, sessionId, courseId);
  const saveIntake = useSaveTutorIntake(schoolId, sessionId);
  const ask = useAskTutor(schoolId, sessionId);
  const clear = useClearTutorChat(schoolId, sessionId);
  const [draft, setDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [aboutMe, setAboutMe] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const data = chat.data;
  const messages = data?.messages ?? [];
  const busy = ask.isPending;
  const asking = ask.variables?.message;
  const intake: TutorIntake = { style: data?.profile?.style, goal: data?.profile?.goal, confidence: data?.chat?.confidence ?? undefined, struggles: data?.chat?.struggles ?? undefined };
  const askIntake = !!data && editable && (aboutMe || !data.profile || !data.chat?.confidence);
  const state = loadState(true, chat);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  const send = async (text: string, opening = false) => {
    if ((!text.trim() && !opening) || busy) return;
    setDraft("");
    try {
      await ask.mutateAsync({ courseId, message: text, opening });
    } catch (e) {
      toast.error(errorText(e, "The tutor couldn't answer just now. Try again."));
      setDraft(text);
    }
    box.current?.focus();
  };
  useAskFirst({ question, ready: !!data && editable && !askIntake && !busy, asked: messages.findLast((m) => m.role === "student")?.text, send: (text) => void send(text), done: onAsked });

  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!data) return null;

  return (
    <Card className="flex min-h-[32rem] flex-col gap-0 py-0 md:h-[calc(100dvh-13rem)]">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{`Katon AI Tutor · ${subject}`}</p>
          <p className="truncate text-xs text-muted-foreground">Hints on work that is still open; full answers once it&apos;s closed or marked.</p>
        </div>
        {data.profile && data.chat?.confidence && editable && !aboutMe && (
          <Button variant="ghost" size="sm" onClick={() => setAboutMe(true)}>
            <UserRound /> <span className="hidden sm:inline">About me</span>
          </Button>
        )}
        {data.chat && editable && messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
            <RotateCcw /> <span className="hidden sm:inline">Start over</span>
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {askIntake && (
          <IntakeCard
            subject={subject}
            level={data.level ?? undefined}
            initial={intake}
            askAboutLearning={!data.profile || aboutMe}
            editing={aboutMe}
            learner={learnerOf(data)}
            onCancel={aboutMe ? () => setAboutMe(false) : undefined}
            onSave={async (v) => {
              try {
                await saveIntake.mutateAsync({ courseId, ...v });
                setAboutMe(false);
                if (question) return;
                if (messages.length === 0) void send("", true);
                else toast.success("Saved. The tutor will use this from your next message.");
              } catch (e) {
                toast.error(errorText(e, "That didn't work. Try again."));
              }
            }}
          />
        )}
        {!askIntake && messages.length === 0 && !busy && (
          <div className="mx-auto max-w-md py-6 text-center">
            <p className="font-medium">{`Ask anything about ${subject}`}</p>
            <p className="mt-1 text-sm text-muted-foreground">I use your lessons and your work in this subject. I won&apos;t give answers to work that&apos;s still open, but I&apos;ll help you get there.</p>
            {editable && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {STARTERS.map((x) => (
                  <Button
                    key={x.label}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (x.text === "Quiz me") return void send(x.text);
                      setDraft(x.text);
                      box.current?.focus();
                    }}
                  >
                    <x.icon /> {x.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
        {!aboutMe &&
          messages.map((m) => (
            <Bubble key={m.id} m={{ role: m.role, text: m.text, refs: m.refs }} />
          ))}
        {/* Theirs at once; the server's copy comes back with the answer. */}
        {busy && asking && messages.at(-1)?.text !== asking && <Bubble m={{ role: "student", text: asking }} />}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse text-primary" /> Katon AI Tutor is thinking…
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="border-t p-3">
        {askIntake ? (
          <p className="text-sm text-muted-foreground">{aboutMe ? "Change your answers above, then save." : "Answer the questions above to start."}</p>
        ) : editable ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <Textarea
              ref={box}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Ask a question, or say which question you're stuck on"
              aria-label="Message to Katon AI Tutor"
              className="max-h-40 min-h-10 resize-none"
            />
            <Button type="submit" size="icon" disabled={!draft.trim() || busy} aria-label="Send">
              <SendHorizontal />
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">This session is closed. Its tutor chats can be read but not continued.</p>
        )}
        {data.ai_connected && <p className="mt-2 text-[11px] text-muted-foreground">Katon AI Tutor can make mistakes. Check important points with your teacher.</p>}
      </div>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Start over?"
        description={`This deletes your chat with Katon AI Tutor about ${subject}.`}
        confirmLabel="Start over"
        destructive
        onConfirm={() => {
          void clear.mutateAsync(courseId).catch((e) => toast.error(errorText(e, "That didn't work. Try again.")));
          setConfirmClear(false);
        }}
      />
    </Card>
  );
}
