import type { TutorContext, TutorEngine, TutorLearner, TutorLesson, TutorQuestion, TutorRef, TutorReply, TutorReplyKind, TutorRequest, TutorWork } from "@/lib/tutor/types";

/**
 * The stand-in tutor (spec section 30.3): answers on the device from the
 * student's own lessons and work, with no AI model. It finds the lesson that
 * matches the question by shared words, and follows the same rules a model
 * will: hints only on open work (whose answers it is never given), full
 * answers on revealed work, and nothing outside the subject.
 *
 * Its replies are generated content, like lesson text, so they are in English
 * (lib/tutor is skipped by the translation extractor); the model will reply
 * in the student's language.
 */
export const standInEngine: TutorEngine = {
  id: "stand-in",
  async reply(request) {
    return standInReply(request);
  },
};

const STOP = new Set(
  "a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our please so some than that the their them then there these they this those to was we were what when where which who why will with would you your about tell explain help understand question answer mean means meaning know does lesson topic".split(" "),
);

/** Content words, lightly stemmed: "networks" and "network" match. */
export function words(text: string): string[] {
  return (text.toLowerCase().replace(/\*\*/g, "").match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** A title's words with its numbers kept, so "Quiz 1" and "Quiz 2" are told apart. */
const titleTokens = (text: string) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => /^\d+$/.test(w) || (w.length > 2 && !STOP.has(w))).map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));

const overlap = (a: Set<string>, text: string) => new Set(words(text).filter((w) => a.has(w))).size;

/** A lesson's text as short pieces: bullets, sentences and headings. */
function pieces(lesson: TutorLesson): { text: string; heading?: string }[] {
  const out: { text: string; heading?: string }[] = [];
  let heading: string | undefined;
  for (const raw of lesson.text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{1,3} /.test(line)) {
      heading = line.replace(/^#+ /, "").replace(/\*\*/g, "");
      continue;
    }
    const body = line.replace(/^[-*] /, "");
    for (const s of /^[-*] /.test(line) ? [body] : body.split(/(?<=[.!?])\s+/)) if (s.trim()) out.push({ text: s.trim(), heading });
  }
  return out;
}

function bestLessons(ctx: TutorContext, query: Set<string>) {
  return ctx.lessons
    .map((l) => {
      const inText = overlap(query, l.text);
      const score = overlap(query, l.title) * 3 + overlap(query, l.section) + inText;
      // A link or file with a matching title but almost no words of its own has little to teach from.
      return { lesson: l, score: inText === 0 && l.text.length < 120 ? score / 3 : score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
}

function bestPieces(lesson: TutorLesson, query: Set<string>, n: number) {
  const all = pieces(lesson);
  const scored = all.map((p, i) => ({ ...p, i, score: overlap(query, p.text) + (p.heading ? overlap(query, p.heading) : 0) }));
  const top = scored.filter((p) => p.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, n);
  // Nothing matched word for word: the lesson's opening lines.
  return (top.length ? top.sort((a, b) => a.i - b.i) : scored.slice(0, n)).map((p) => p);
}

const lessonRef = (l: TutorLesson): TutorRef => ({ kind: "lesson", id: l.id, title: l.title, href: l.href });
const workRef = (w: TutorWork): TutorRef => ({ kind: "work", id: w.id, title: w.title, href: w.href });
const reply = (text: string, kind: TutorReplyKind, refs: TutorRef[] = []): TutorReply => ({ text, kind, refs, engine: "stand-in" });
const short = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const plain = (s: string) => s.replace(/_{3,}/g, "____").replace(/\s+/g, " ").trim();

/** The work the student is asking about, by its title or a question's words; and the question, when one is named. */
function findWork(ctx: TutorContext, message: string, query: Set<string>): { work: TutorWork; question?: TutorQuestion } | undefined {
  const asksAboutWork = /\b(assignment|quiz|test|exam|examination|project|homework|question\s*\d+|q\s*\d+|number\s*\d+)\b/i.test(message);
  const number = Number(/\b(?:question|q|number|no\.?)\s*(\d+)\b/i.exec(message)?.[1]) || undefined;
  const said = new Set(titleTokens(message));
  let best: { work: TutorWork; question?: TutorQuestion; score: number } | undefined;
  for (const w of ctx.work) {
    const titleWords = new Set(titleTokens(w.title));
    const matched = [...titleWords].filter((x) => said.has(x)).length;
    const titleHit = titleWords.size ? matched / titleWords.size : 0;
    let question = number ? w.questions.find((q) => q.number === number) : undefined;
    let qScore = 0;
    for (const q of w.questions) {
      const s = overlap(query, q.prompt);
      const need = Math.min(3, Math.max(2, Math.ceil(new Set(words(q.prompt)).size * 0.5)));
      if (s >= need && s > qScore) {
        qScore = s;
        if (!number) question = q;
      }
    }
    const score = (titleHit >= 0.6 ? 10 * titleHit + matched : 0) + qScore * 2 + (question && number && titleHit >= 0.6 ? 5 : 0);
    if ((titleHit >= 0.6 || qScore > 0) && (!best || score > best.score)) best = { work: w, question, score };
  }
  if (best) return best;
  // "Help me with my assignment" with only one piece of open work: that one.
  const open = ctx.work.filter((w) => w.state === "open");
  if (asksAboutWork && open.length === 1) return { work: open[0]!, question: number ? open[0]!.questions.find((q) => q.number === number) : undefined };
  return undefined;
}

const STRATEGY: Record<string, string> = {
  mcq: "Rule out the options you're sure are wrong first, then compare what's left with what the lesson says.",
  multi_select: "More than one option can be right. Check each option on its own against the lesson.",
  true_false: "Find the exact idea in the lesson. A single word such as \"always\" or \"never\" can make a statement false.",
  numeric: "Write down what you're given and what you're asked to find, pick the formula that links them, and check your units at the end.",
  fill_blank: "Read the whole sentence first, then ask which word from the lesson makes it true.",
  drag_words: "Read the whole passage first, then place the words you're surest about.",
  matching: "Start with the pair you're surest about, then match the rest by ruling out.",
  ordering: "Find the first and the last step first; the middle ones are easier after that.",
  short_answer: "Answer exactly what is asked, in a sentence or two, using the lesson's key words.",
  long_answer: "Plan before you write: one point per paragraph, each backed by an example from the lesson.",
  essay: "Plan before you write: an introduction, one point per paragraph with an example from the lesson, and a conclusion.",
  file: "Check exactly what you need to hand in, then plan the work in small steps.",
};

/** A SCORM activity: its questions live inside the package, so the tutor teaches from its pages. */
function packageReply(ctx: TutorContext, work: TutorWork): TutorReply {
  const lesson = ctx.lessons.find((l) => l.id === work.lessonId);
  const lines = [
    `**${work.title}** is an interactive activity. Your score comes from what you do inside it, so ${work.state === "open" ? "I won't answer its questions for you, but I can help with what it teaches." : "work through it again to see what you missed."}`,
  ];
  if (lesson) {
    const headings = [...new Set(lesson.text.split("\n").filter((l) => /^## /.test(l)).map((l) => l.slice(3).trim()))].slice(0, 6);
    if (headings.length) lines.push("", "It covers:", "", ...headings.map((h) => `- ${h}`));
    lines.push("", "Ask me about any of these, for example: \"Explain " + (headings[1] ?? headings[0] ?? lesson.title) + "\".");
  }
  return reply(lines.join("\n"), work.state === "open" ? "hint" : "answer", [lesson ? lessonRef(lesson) : workRef(work)]);
}

function hintReply(ctx: TutorContext, work: TutorWork, question: TutorQuestion | undefined): TutorReply {
  // The question alone, never its options: matching on them could quote the line that gives the answer away.
  const query = new Set(words(question ? question.prompt : work.title));
  const [top] = bestLessons(ctx, query);
  const lines = [`**${work.title}** is still open, so I won't give you the answer, but I can help you work it out yourself.`, ""];
  // They said the subject is hard for them: one step at a time.
  if (ctx.learner?.confidence === "hard") lines.push("Let's take it one small step at a time.", "");
  if (question) {
    lines.push(`Question ${question.number}: "${short(plain(question.prompt))}"`, "");
    lines.push(`- ${STRATEGY[question.type] ?? STRATEGY.file}`);
    if (top) {
      const [piece] = bestPieces(top.lesson, query, 1);
      lines.push(`- Look again at **${top.lesson.title}**${piece ? `, where it says: "${short(piece.text, 180)}"` : "."}`);
      lines.push("", piece?.heading ? `Ask yourself: what does the part "${piece.heading}" tell you, and how does that fit the question?` : "Ask yourself: which part of the lesson matches this question, and what does it tell you?");
    } else lines.push("- Go back over this subject's lessons for the key words in the question.");
    lines.push("", "Tell me what you think the answer is and why, and I'll tell you if your thinking is on track.");
  } else {
    lines.push(`It has ${work.questions.length || "no"} ${work.questions.length === 1 ? "question" : "questions"}. Which one are you stuck on? Tell me its number, or paste the question, and I'll point you to the right lesson.`);
  }
  return reply(lines.join("\n"), "hint", [top ? lessonRef(top.lesson) : undefined, workRef(work)].filter((r): r is TutorRef => !!r));
}

function answerReply(ctx: TutorContext, work: TutorWork, question: TutorQuestion | undefined): TutorReply {
  const lines = [`**${work.title}** is ${work.feedback !== undefined || work.questions.some((q) => q.studentAnswer !== undefined) ? "marked" : "closed"}, so we can go through the answers.`, ""];
  const refs: TutorRef[] = [workRef(work)];
  const explainQ = (q: TutorQuestion) => {
    lines.push(`Question ${q.number}: "${short(plain(q.prompt))}"`);
    lines.push(q.correct ? `- Correct answer: **${q.correct}**` : "- Your teacher marks this one by reading it, so there's no single right answer. Check their feedback.");
    if (q.studentAnswer !== undefined) lines.push(`- Your answer: ${short(q.studentAnswer, 120)}${q.gotItRight === true ? " (right)" : q.gotItRight === false ? " (not quite)" : ""}`);
    const [top] = bestLessons(ctx, new Set(words(`${q.prompt} ${q.correct ?? ""}`)));
    if (top) {
      const [piece] = bestPieces(top.lesson, new Set(words(`${q.prompt} ${q.correct ?? ""}`)), 1);
      if (piece) lines.push(`- Why: **${top.lesson.title}** says "${short(piece.text, 180)}"`);
      if (!refs.some((r) => r.id === top.lesson.id)) refs.push(lessonRef(top.lesson));
    }
    lines.push("");
  };
  if (question) explainQ(question);
  else {
    const missed = work.questions.filter((q) => q.gotItRight === false);
    const list = (missed.length ? missed : work.questions).slice(0, 3);
    if (!list.length) lines.push("It had no questions to go through.", "");
    else if (missed.length) lines.push(`You missed ${missed.length} ${missed.length === 1 ? "question" : "questions"}. Here ${missed.length === 1 ? "it is" : list.length < missed.length ? `are the first ${list.length}` : "they are"}:`, "");
    list.forEach(explainQ);
  }
  if (work.feedback) lines.push(`Your teacher's feedback: "${short(work.feedback, 200)}"`, "");
  lines.push("Ask me about any question by its number.");
  return reply(lines.join("\n").trim(), "answer", refs);
}

function explainReply(ctx: TutorContext, query: Set<string>): TutorReply | undefined {
  const ranked = bestLessons(ctx, query);
  if (!ranked.length) return undefined;
  const top = ranked[0]!.lesson;
  // The way the student asked to have things explained (spec section 30.3.1).
  const style = ctx.learner?.style;
  const chosen = bestPieces(top, query, style === "short" ? 2 : 3);
  const lines = [
    style === "steps" ? `Let's go through **${top.title}** step by step:` : `Here's what your lesson **${top.title}** says:`,
    "",
    ...chosen.map((p, i) => (style === "steps" ? `- **Step ${i + 1}.** ${p.text}` : `- ${p.text}`)),
    "",
  ];
  const heading = chosen.find((p) => p.heading)?.heading;
  if (style === "examples") lines.push("Now think of an example from everyday life: where have you seen this at home, at school or in town? Tell me, and I'll check it fits.");
  else lines.push(heading ? `Check yourself: ${heading.endsWith("?") ? `how would you answer "${heading}"` : `how would you explain "${heading}"`} to a classmate, in your own words?` : "Check yourself: can you put this in your own words, with an example from everyday life?");
  const refs = [lessonRef(top)];
  const second = ranked[1];
  if (second && style !== "short" && second.score >= ranked[0]!.score / 2) {
    lines.push("", `**${second.lesson.title}** covers this too.`);
    refs.push(lessonRef(second.lesson));
  }
  return reply(lines.join("\n"), "explain", refs);
}

/** A practice question: from revealed work when there is some, otherwise from a lesson. */
function quizReply(ctx: TutorContext, history: TutorRequest["history"]): TutorReply {
  const asked = history.filter((t) => t.kind === "quiz").map((t) => t.text).join("\n");
  const fromWork = ctx.work.flatMap((w) => (w.state === "revealed" ? w.questions.filter((q) => q.correct && !asked.includes(plain(q.prompt))).map((q) => ({ w, q })) : []));
  // Questions they got wrong come first, so practice starts where it helps most.
  const missed = fromWork.filter((x) => x.q.gotItRight === false);
  if (fromWork.length) {
    const { w, q } = missed[0] ?? fromWork[history.length % fromWork.length]!;
    const lines = [missed.length ? `Let's try one you got wrong before (from **${w.title}**):` : `Practice question (from **${w.title}**):`, "", plain(q.prompt)];
    if (q.options?.length && (q.type === "mcq" || q.type === "multi_select")) lines.push("", ...q.options.map((o, i) => `- ${String.fromCharCode(65 + i)}. ${o}`));
    if (q.type === "true_false") lines.push("", "True or false?");
    lines.push("", "Type your answer and I'll check it.");
    return reply(lines.join("\n"), "quiz", [workRef(w)]);
  }
  const all = ctx.lessons.flatMap((l) => pieces(l).filter((p) => p.heading).map((p) => ({ l, heading: p.heading! })));
  const fresh = [...new Map(all.map((x) => [`${x.l.id}:${x.heading}`, x])).values()].filter((x) => !asked.includes(x.heading));
  if (!fresh.length) {
    const titles = ctx.lessons.filter((l) => !asked.includes(l.title));
    const l = titles[history.length % Math.max(1, titles.length)] ?? ctx.lessons[0];
    if (!l) return reply(`There are no lessons in ${ctx.subject} yet to quiz you on. Check back once your teacher adds some.`, "help");
    return reply(`Practice question (from **${l.title}**):\n\nWhat are the main points of "${l.title}"? Write two or three.\n\nType your answer and I'll show you what the lesson says.`, "quiz", [lessonRef(l)]);
  }
  const pick = fresh[history.length % fresh.length]!;
  return reply(`Practice question (from **${pick.l.title}**):\n\nIn your own words, answer: "${pick.heading.endsWith("?") ? pick.heading : `What does the lesson say about ${pick.heading}?`}"\n\nType your answer and I'll show you what the lesson says.`, "quiz", [lessonRef(pick.l)]);
}

/** The student answered the last practice question. */
function quizFeedback(ctx: TutorContext, quizText: string, answer: string): TutorReply {
  for (const w of ctx.work)
    for (const q of w.questions) {
      if (!q.correct || !quizText.includes(plain(q.prompt))) continue;
      const given = answer.trim().toLowerCase();
      const letter = /^[a-z]$/.test(given) && q.options ? q.options[given.charCodeAt(0) - 97]?.toLowerCase() : undefined;
      const right = q.correct
        .toLowerCase()
        .split(/ or |, /)
        .some((c) => c.trim() && (c.trim() === given || c.trim() === letter || (q.type === "numeric" && parseFloat(c) === parseFloat(given))));
      return reply(
        right ? `Right! The answer is **${q.correct}**. Want another one? Say "quiz me".` : `Not quite. The answer is **${q.correct}**. Look back at the lesson on this, then say "quiz me" to try another.`,
        "answer",
        [workRef(w)],
      );
    }
  // A question from a lesson: show what the lesson says, so the student can compare.
  const lesson = ctx.lessons.find((l) => quizText.includes(l.title));
  const asked = /answer: "(.+?)"/.exec(quizText)?.[1];
  const heading = asked?.replace(/^What does the lesson say about (.+)\?$/, "$1");
  const piecesOf = lesson ? pieces(lesson).filter((p) => !heading || p.heading === heading) : [];
  const lines = lesson ? [`Here's what **${lesson.title}** says:`, "", ...(piecesOf.length ? piecesOf : pieces(lesson)).slice(0, 3).map((p) => `- ${p.text}`), "", "How close were you? Say \"quiz me\" for another question."] : ["Thanks! Say \"quiz me\" for another question."];
  return reply(lines.join("\n"), "explain", lesson ? [lessonRef(lesson)] : []);
}

const GOAL_NEXT: Record<NonNullable<TutorLearner["goal"]>, string> = {
  lessons: "Ask me to explain anything in your lessons",
  work: "Tell me which piece of work and which question you're on, and I'll give you hints",
  exams: "Say \"quiz me\" and I'll start with the questions you got wrong",
  ahead: "Ask me about any lesson, including ones your class hasn't reached yet",
};
const STYLE_SAID: Record<NonNullable<TutorLearner["style"]>, string> = {
  steps: "I'll explain things step by step, as you asked.",
  examples: "I'll ask you for everyday examples as we go, as you asked.",
  short: "I'll keep my explanations short, as you asked.",
};
const days = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / 86_400_000);
const whenDue = (iso: string) => {
  const n = days(iso);
  return n < 0 ? `${-n} ${n === -1 ? "day" : "days"} overdue` : n === 0 ? "due today" : n === 1 ? "due tomorrow" : `due in ${n} days`;
};

/**
 * The opening once the student has told the tutor about themselves (spec section 30.3.1):
 * where they stand in the subject, and a first step that fits what they want.
 */
function introReply(ctx: TutorContext, l: TutorLearner): TutorReply {
  const refs: TutorRef[] = [];
  const lines = [`Hi ${ctx.studentFirstName}! Here's where you are in **${ctx.subject}**:`, ""];
  if (l.lessonsTotal) lines.push(`- You've finished ${l.lessonsDone} of ${l.lessonsTotal} lessons.`);
  if (l.average !== undefined) lines.push(`- Your marked work averages **${l.average}%** (${l.marked} ${l.marked === 1 ? "piece" : "pieces"}).`);
  if (l.missed.length) {
    const titles = [...new Set(l.missed.map((m) => m.workTitle))];
    lines.push(`- You got ${l.missed.length} ${l.missed.length === 1 ? "question" : "questions"} wrong in ${titles.slice(0, 2).join(" and ")}${titles.length > 2 ? " and more" : ""}. We can go over ${l.missed.length === 1 ? "it" : "them"}.`);
  }
  for (const d of l.dueSoon.slice(0, 2)) {
    lines.push(`- **${d.title}** is ${whenDue(d.dueDate)}${d.submitted ? " (handed in, not marked yet)" : ""}.`);
    const w = ctx.work.find((x) => x.id === d.workId);
    if (w) refs.push(workRef(w));
  }
  if (l.struggles) lines.push(`- You said you find this hard: "${short(l.struggles, 120)}". Ask me about it any time.`);
  else if (l.confidence === "hard") lines.push("- You said you find this subject hard. That's fine: we'll go one step at a time.");
  lines.push("");
  const next = ctx.lessons.find((x) => x.id === l.nextLessonId);
  if (l.goal === "lessons" && next) {
    lines.push(`${GOAL_NEXT.lessons}, or start with your next lesson, **${next.title}**.`);
    refs.unshift(lessonRef(next));
  } else if (l.goal === "exams" && !l.missed.length) lines.push("Say \"quiz me\" for practice questions from your lessons and marked work.");
  else if (l.goal) lines.push(`${GOAL_NEXT[l.goal]}.`);
  else lines.push("What would you like to do first?");
  if (l.style) lines.push("", STYLE_SAID[l.style]);
  return reply(lines.join("\n"), "help", refs);
}

function helpReply(ctx: TutorContext, history: TutorRequest["history"] = []): TutorReply {
  // The first message of a chat, once the student has told the tutor about themselves.
  if (ctx.learner && (ctx.learner.goal || ctx.learner.style) && !history.length) return introReply(ctx, ctx.learner);
  return reply(
    [
      `Hi ${ctx.studentFirstName}! I'm Katon AI Tutor for **${ctx.subject}**. I can:`,
      "",
      "- explain a topic from your lessons",
      "- give you hints on your work (not the answers while it's still open)",
      "- go through work that is closed or marked, answers included",
      "- quiz you to check what you know",
      "",
      "What would you like to do?",
    ].join("\n"),
    "help",
  );
}

export function standInReply({ context: ctx, history, message }: TutorRequest): TutorReply {
  const text = message.trim();
  const lower = text.toLowerCase();
  if (!text || /^(hi|hello|hey|good (morning|afternoon|evening))\b[\s!.,]*$/i.test(text) || /\b(what can you do|how do(es)? (this|it) work)\b/i.test(lower) || /^help\??$/i.test(text)) return helpReply(ctx, history);
  if (/\b(quiz me|test me|ask me|practi[cs]e question|another one|one more)\b/i.test(lower)) return quizReply(ctx, history);
  const last = [...history].reverse().find((t) => t.role === "tutor");
  if (last?.kind === "quiz" && text.split(/\s+/).length <= 40 && !text.endsWith("?")) return quizFeedback(ctx, last.text, text);

  const query = new Set(words(text));
  // "Explain…", "What is…": a lesson question, unless it names a piece of work or a question number.
  const namesWork = /\b(assignment|quiz|test|exam|examination|project|homework|question\s*\d+|q\s*\d+)\b/i.test(text) || ctx.work.some((w) => titleTokens(w.title).length > 1 && titleTokens(w.title).every((x) => new Set(titleTokens(text)).has(x)));
  if (/^(explain|what|define|describe|how|why|tell me about|teach me)\b/i.test(text) && !namesWork) {
    const explained = explainReply(ctx, query);
    if (explained) return explained;
  }
  const found = findWork(ctx, text, query);
  if (found?.work.type === "scorm") return packageReply(ctx, found.work);
  if (found) return found.work.state === "open" ? hintReply(ctx, found.work, found.question) : answerReply(ctx, found.work, found.question);
  if (/\b(assignment|quiz|test|exam|homework|project)\b/i.test(lower) && ctx.work.some((w) => w.state === "open")) {
    const open = ctx.work.filter((w) => w.state === "open");
    return reply(
      [`Which piece of work do you mean? In ${ctx.subject} you have:`, "", ...open.slice(0, 5).map((w) => `- **${w.title}**`), "", "Tell me its name and the question number."].join("\n"),
      "help",
      open.slice(0, 5).map(workRef),
    );
  }
  const explained = query.size ? explainReply(ctx, query) : undefined;
  if (explained) return explained;
  const topics = ctx.lessons.slice(0, 4);
  return reply(
    [
      `I'm your ${ctx.subject} tutor, so I can only help with what's in your ${ctx.subject} lessons, and I couldn't find that there.`,
      "",
      topics.length ? "Try asking about one of the lessons below." : "Your teacher hasn't added lessons yet.",
    ].join("\n"),
    "off_topic",
    topics.map(lessonRef),
  );
}
