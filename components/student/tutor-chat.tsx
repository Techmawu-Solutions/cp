"use client";

import { RichText } from "@/components/common/rich-text";
import { replyParts } from "@/lib/tutor/markdown";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ClipboardList, Lightbulb, RotateCcw, SendHorizontal, Sparkles, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { askTutor, clearTutorChat, saveTutorIntake } from "@/lib/actions";
import { useStudentData } from "@/lib/student";
import { useStore } from "@/lib/store";
import { useTenant } from "@/lib/session";
import { buildLearner, buildTutorContext, type TutorIntake } from "@/lib/tutor/context";
import { TUTOR_CONNECTED } from "@/lib/tutor";
import { firstQuestion } from "@/lib/tutor/first-question";
import { translateText } from "@/lib/i18n/dom-translator";
import { scormLessonText } from "@/lib/tutor/scorm";
import type { Course, TutorMessage } from "@/lib/types";
import type { TutorConfidence, TutorGoal, TutorStyle } from "@/lib/tutor/types";
import { cn } from "@/lib/utils";

export const STARTERS = [
  { icon: BookOpen, label: "Explain a topic", text: "Explain " },
  { icon: Lightbulb, label: "Help with my work", text: "Help me with question 1 of " },
  { icon: ClipboardList, label: "Quiz me", text: "Quiz me" },
];

/**
 * Asks `question` once, as soon as the chat is ready for it (spec section 30.3): after the first questions about
 * the student, and not again when it is the last thing they asked. The address loses its `ask`, so going back
 * to it or loading it again doesn't ask once more.
 */
export function useAskFirst({ question, ready, asked, send, done }: { question?: string; ready: boolean; asked?: string; send: (text: string) => void; done: () => void }) {
  const act = useEffectEvent(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("ask");
    window.history.replaceState(null, "", url);
    done();
    const text = translateText(question!);
    if (text !== asked) send(text);
  });
  const due = !!question && ready;
  useEffect(() => {
    if (!due) return;
    const timer = setTimeout(() => act(), 0);
    return () => clearTimeout(timer);
  }, [due]);
}

/** Katon AI Tutor (spec section 30.3): one chat per subject the student is registered in. */
export function TutorChat({ initialCourseId, ask }: { initialCourseId?: string; ask?: boolean }) {
  const s = useStudentData();
  const { school } = useTenant();
  const editable = useSessionEditable();
  const { d, student } = s;
  const [picked, setPicked] = useState<string | undefined>(initialCourseId);
  const [asking, setAsking] = useState(!!ask);
  const course: Course | undefined = s.courses.find((c) => c.id === picked) ?? s.courses[0];
  const subjectOf = (c: Course) => d.byId.subject.get(c.subjectId);

  if (!school?.aiTutor) return <EmptyState icon={Sparkles} title="Katon AI Tutor isn't available at your school yet" description="Your school can ask the platform administrator to turn it on." />;
  if (!student || !course) return <EmptyState icon={Sparkles} title="You're not registered for any subjects yet" description="Katon AI Tutor helps with the subjects your school registers you for." />;

  return (
    <div className="grid gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="md:hidden">
        <AppSelect value={course.id} onChange={setPicked} aria-label="Subject" options={s.courses.map((c) => ({ value: c.id, label: subjectOf(c)?.name ?? c.title }))} />
      </div>
      <nav aria-label="Subjects" className="hidden space-y-1 md:block">
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Your subjects</p>
        {s.courses.map((c) => {
          const subject = subjectOf(c);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setPicked(c.id)}
              aria-current={c.id === course.id ? "true" : undefined}
              className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-muted", c.id === course.id && "bg-muted font-medium")}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: subject?.color }} />
              <span className="truncate">{subject?.name ?? c.title}</span>
            </button>
          );
        })}
      </nav>
      <Conversation
        key={course.id}
        course={course}
        editable={editable}
        question={asking && course.id === initialCourseId ? firstQuestion(subjectOf(course)?.name ?? course.title, s.progressOf(course.id).next?.title) : undefined}
        onAsked={() => setAsking(false)}
      />
    </div>
  );
}

function Conversation({ course, editable, question, onAsked }: { course: Course; editable: boolean; question?: string; onAsked: () => void }) {
  const s = useStudentData();
  const { d, student } = s;
  const subject = d.byId.subject.get(course.subjectId);
  const chats = useStore((x) => x.tutorChats);
  const profiles = useStore((x) => x.tutorProfiles);
  const allMessages = useStore((x) => x.tutorMessages);
  const modules = useStore((x) => x.modules);
  const chat = chats.find((c) => c.studentId === student?.id && c.courseId === course.id);
  const messages = useMemo(() => (chat ? allMessages.filter((m) => m.chatId === chat.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []), [allMessages, chat]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [aboutMe, setAboutMe] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const profile = profiles.find((p) => p.studentId === student?.id);
  // Before tutoring starts in a subject, the tutor asks a few questions (spec section 30.3.1).
  const intake: TutorIntake = { style: profile?.style, goal: profile?.goal, confidence: chat?.confidence, struggles: chat?.struggles };
  const askIntake = editable && (aboutMe || !profile || !chat?.confidence);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  const level = student ? d.byId.class.get(d.classOf.get(student.id) ?? "")?.level : undefined;
  const send = async (text: string, opening = false, told: TutorIntake = intake) => {
    if (!student || (!text.trim() && !opening) || busy) return;
    setBusy(true);
    setDraft("");
    const items = s.itemsOf(course.id);
    // SCORM lessons: the words on the package's pages (spec section 30.3).
    const packageText = Object.fromEntries(await Promise.all(items.filter((i) => i.type === "scorm").map(async (i) => [i.id, await scormLessonText(i)] as const)));
    const context = buildTutorContext({
      studentFirstName: student.firstName,
      level,
      subject: subject?.name ?? course.title,
      course,
      modules: modules.filter((m) => m.courseId === course.id),
      items,
      assessments: s.assessments.filter((a) => a.courseId === course.id),
      submissionFor: s.submissionFor,
      packageText,
      intake: told,
      doneItemIds: s.done,
    });
    // The stand-in answers at once; a short pause reads more naturally.
    if (!TUTOR_CONNECTED) await new Promise((r) => setTimeout(r, 450));
    const res = await askTutor({ schoolId: student.schoolId, sessionId: course.sessionId, studentId: student.id, context, message: text, opening });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      setDraft(text);
    }
    box.current?.focus();
  };
  useAskFirst({ question, ready: editable && !askIntake && !!student && !busy, asked: messages.findLast((m) => m.role === "student")?.text, send: (text) => void send(text), done: onAsked });

  return (
    <Card className="flex min-h-[32rem] flex-col gap-0 py-0 md:h-[calc(100dvh-13rem)]">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{`Katon AI Tutor · ${subject?.name ?? course.title}`}</p>
          <p className="truncate text-xs text-muted-foreground">Hints on work that is still open; full answers once it&apos;s closed or marked.</p>
        </div>
        {profile && chat?.confidence && editable && !aboutMe && (
          <Button variant="ghost" size="sm" onClick={() => setAboutMe(true)}>
            <UserRound /> <span className="hidden sm:inline">About me</span>
          </Button>
        )}
        {chat && editable && messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
            <RotateCcw /> <span className="hidden sm:inline">Start over</span>
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {askIntake && student && (
          <IntakeCard
            subject={subject?.name ?? course.title}
            level={level}
            initial={intake}
            askAboutLearning={!profile || aboutMe}
            editing={aboutMe}
            learner={buildLearner({ items: s.itemsOf(course.id), assessments: s.assessments.filter((a) => a.courseId === course.id), submissionFor: s.submissionFor, doneItemIds: s.done })}
            onCancel={aboutMe ? () => setAboutMe(false) : undefined}
            onSave={(v) => {
              saveTutorIntake({ schoolId: student.schoolId, sessionId: course.sessionId, studentId: student.id, courseId: course.id, ...v });
              setAboutMe(false);
              // A new chat starts with the tutor, from what it now knows.
              if (question) return;
              if (messages.length === 0) void send("", true, v);
              else toast.success("Saved. The tutor will use this from your next message.");
            }}
          />
        )}
        {!askIntake && messages.length === 0 && !busy && (
          <div className="mx-auto max-w-md py-6 text-center">
            <p className="font-medium">{`Ask anything about ${subject?.name ?? course.title}`}</p>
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
        {!aboutMe && messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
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
        <p className="mt-2 text-[11px] text-muted-foreground">
          {TUTOR_CONNECTED ? "Katon AI Tutor can make mistakes. Check important points with your teacher." : "Prototype: the tutor answers on this device from your lessons."}
        </p>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Start over?"
        description={`This deletes your chat with Katon AI Tutor about ${subject?.name ?? course.title}.`}
        confirmLabel="Start over"
        destructive
        onConfirm={() => {
          if (chat) clearTutorChat(chat.id);
          setConfirmClear(false);
        }}
      />
    </Card>
  );
}

const STYLES: { value: TutorStyle; label: string }[] = [
  { value: "steps", label: "Step by step" },
  { value: "examples", label: "With everyday examples" },
  { value: "short", label: "Short and to the point" },
];
const GOALS: { value: TutorGoal; label: string }[] = [
  { value: "lessons", label: "Understanding my lessons" },
  { value: "work", label: "My assignments and homework" },
  { value: "exams", label: "Getting ready for exams" },
  { value: "ahead", label: "Going further than my class" },
];
const CONFIDENCE: { value: TutorConfidence; label: string }[] = [
  { value: "hard", label: "I find it hard" },
  { value: "okay", label: "It's okay" },
  { value: "confident", label: "I'm confident" },
];

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | undefined; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <RadioGroup value={value ?? ""} onValueChange={(v) => onChange(String(v) as T)} className="grid gap-2 sm:grid-cols-2" aria-label={label}>
        {options.map((o) => (
          <label key={o.value} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm", value === o.value && "border-primary bg-accent/50")}>
            <RadioGroupItem value={o.value} />
            {o.label}
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

/**
 * Before tutoring starts (spec section 30.3.1): a few quick questions, and what else the
 * tutor will use, so the student sees everything it knows about them.
 */
export function IntakeCard({
  subject,
  level,
  initial,
  askAboutLearning,
  editing,
  learner,
  onSave,
  onCancel,
}: {
  subject: string;
  level?: string;
  initial: TutorIntake;
  askAboutLearning: boolean;
  editing: boolean;
  learner: ReturnType<typeof buildLearner>;
  onSave: (v: { style: TutorStyle; goal: TutorGoal; confidence: TutorConfidence; struggles?: string }) => void;
  onCancel?: () => void;
}) {
  const [style, setStyle] = useState(initial.style);
  const [goal, setGoal] = useState(initial.goal);
  const [confidence, setConfidence] = useState(initial.confidence);
  const [struggles, setStruggles] = useState(initial.struggles ?? "");
  const ready = !!style && !!goal && !!confidence;
  const known = [
    level && `Your class: ${level}`,
    learner.lessonsTotal ? `Lessons finished in ${subject}: ${learner.lessonsDone} of ${learner.lessonsTotal}` : undefined,
    learner.average !== undefined ? `Your marked work in ${subject}: ${learner.average}% on average, from ${learner.marked}` : `Your marked work in ${subject}: none yet`,
    learner.missed.length ? `Questions you got wrong in marked work: ${learner.missed.length}` : undefined,
    learner.dueSoon.length ? `Work due in the next two weeks: ${learner.dueSoon.length}` : undefined,
  ].filter((x): x is string => !!x);
  return (
    <form
      className="mx-auto max-w-xl space-y-5 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (style && goal && confidence) onSave({ style, goal, confidence, struggles });
      }}
    >
      <div>
        <p className="font-medium">{editing ? "What you told me" : "Before we start"}</p>
        <p className="mt-1 text-sm text-muted-foreground">{editing ? "Change anything, and I'll use it from your next message." : "A few quick questions, so I can help you the way you learn best."}</p>
      </div>
      {askAboutLearning && (
        <>
          <Choice label="How do you like things explained?" value={style} options={STYLES} onChange={setStyle} />
          <Choice label="What do you want help with most?" value={goal} options={GOALS} onChange={setGoal} />
        </>
      )}
      <Choice label={`How do you feel about ${subject}?`} value={confidence} options={CONFIDENCE} onChange={setConfidence} />
      <div className="space-y-2">
        <label htmlFor="tutor-struggles" className="text-sm font-medium">
          {`Anything in ${subject} you find hard? (optional)`}
        </label>
        <Textarea id="tutor-struggles" value={struggles} onChange={(e) => setStruggles(e.target.value)} maxLength={300} rows={2} placeholder="For example: a topic, a kind of question, or a word you don't understand" />
      </div>
      <div className="rounded-lg bg-muted/60 p-3 text-sm">
        <p className="font-medium">I&apos;ll also use</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
          {known.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">I don&apos;t see your full name, your contact details or your marks in other subjects. Only you can see this chat.</p>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={!ready}>
          {editing ? "Save" : <><Sparkles /> Start</>}
        </Button>
      </div>
    </form>
  );
}

export function Bubble({ m }: { m: Pick<TutorMessage, "role" | "text" | "refs"> }) {
  if (m.role === "student")
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm whitespace-pre-wrap text-primary-foreground">{m.text}</p>
      </div>
    );
  return (
    <div className="flex gap-2">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Sparkles className="size-3.5" />
      </span>
      <div className="max-w-[85%] min-w-0 space-y-2">
        <div className="rounded-2xl rounded-tl-sm bg-muted px-3.5 py-2.5 text-sm">
          <TutorText text={m.text} />
        </div>
        {!!m.refs?.length && (
          <div className="flex flex-wrap gap-1.5">
            {m.refs.map((r) => (
              <Link key={`${r.kind}:${r.id}`} href={r.href} className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
                {r.kind === "lesson" ? <BookOpen className="size-3.5 shrink-0" /> : <ClipboardList className="size-3.5 shrink-0" />}
                <span className="truncate">{r.title}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** The tutor's Markdown, laid out like a lesson: lists, headings, bold, maths and code samples. Built as elements, never as HTML. */
function TutorText({ text }: { text: string }) {
  return (
    <div className="space-y-2 break-words">
      {replyParts(text).map((p, i) =>
        p.code ? (
          <pre key={i} className="overflow-x-auto rounded-lg border bg-background p-2.5 font-mono text-xs" data-no-translate>
            {p.text}
          </pre>
        ) : (
          <RichText key={i} text={p.text} className="tutor-text" />
        ),
      )}
    </div>
  );
}
