"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ClipboardList, Lightbulb, RotateCcw, SendHorizontal, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { askTutor, clearTutorChat } from "@/lib/actions";
import { useStudentData } from "@/lib/student";
import { useStore } from "@/lib/store";
import { useTenant } from "@/lib/session";
import { buildTutorContext } from "@/lib/tutor/context";
import { TUTOR_CONNECTED } from "@/lib/tutor";
import { scormLessonText } from "@/lib/tutor/scorm";
import type { Course, TutorMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

const STARTERS = [
  { icon: BookOpen, label: "Explain a topic", text: "Explain " },
  { icon: Lightbulb, label: "Help with my work", text: "Help me with question 1 of " },
  { icon: ClipboardList, label: "Quiz me", text: "Quiz me" },
];

/** Katon AI Tutor (spec section 30.3): one chat per subject the student is registered in. */
export function TutorChat({ initialCourseId }: { initialCourseId?: string }) {
  const s = useStudentData();
  const { school } = useTenant();
  const editable = useSessionEditable();
  const { d, student } = s;
  const [picked, setPicked] = useState<string | undefined>(initialCourseId);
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
      <Conversation key={course.id} course={course} editable={editable} />
    </div>
  );
}

function Conversation({ course, editable }: { course: Course; editable: boolean }) {
  const s = useStudentData();
  const { d, student } = s;
  const subject = d.byId.subject.get(course.subjectId);
  const chats = useStore((x) => x.tutorChats);
  const allMessages = useStore((x) => x.tutorMessages);
  const modules = useStore((x) => x.modules);
  const chat = chats.find((c) => c.studentId === student?.id && c.courseId === course.id);
  const messages = useMemo(() => (chat ? allMessages.filter((m) => m.chatId === chat.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []), [allMessages, chat]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  const level = student ? d.byId.class.get(d.classOf.get(student.id) ?? "")?.level : undefined;
  const send = async (text: string) => {
    if (!student || !text.trim() || busy) return;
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
    });
    // The stand-in answers at once; a short pause reads more naturally.
    if (!TUTOR_CONNECTED) await new Promise((r) => setTimeout(r, 450));
    const res = await askTutor({ schoolId: student.schoolId, sessionId: course.sessionId, studentId: student.id, context, message: text });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      setDraft(text);
    }
    box.current?.focus();
  };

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
        {chat && editable && (
          <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
            <RotateCcw /> <span className="hidden sm:inline">Start over</span>
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.length === 0 && (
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
        {messages.map((m) => (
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
        {editable ? (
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
          {TUTOR_CONNECTED ? "Katon AI Tutor can make mistakes. Check important points with your teacher." : "Prototype: the tutor answers on this device from your lessons. No AI model is connected yet."}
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

function Bubble({ m }: { m: TutorMessage }) {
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

/** The tutor's lesson markup: paragraphs, "- " bullets and **bold**. Built as elements, never as HTML. */
function TutorText({ text }: { text: string }) {
  const bold = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>));
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const list = /^- /.test(line);
    const last = blocks.at(-1);
    if (last && last.list === list && last.lines.length) last.lines.push(list ? line.slice(2) : line);
    else blocks.push({ list, lines: [list ? line.slice(2) : line] });
  }
  return (
    <div className="space-y-2 break-words">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {b.lines.map((l, j) => (
                <li key={j}>{bold(l)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{b.lines.map((l, j) => (j ? [<br key={`b${j}`} />, ...bold(l)] : bold(l)))}</p>
          ),
        )}
    </div>
  );
}
