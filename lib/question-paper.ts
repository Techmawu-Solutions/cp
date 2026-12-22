import { countBlanks } from "@/lib/questions";
import { fieldsToQuestion, parseQuestionType, splitOutsideMath, type ImportedQuestion } from "@/lib/question-import";

/**
 * Question papers typed as text (spec section 27.6): a .txt file, a Word
 * document (read by lib/docx-paper.ts) or questions pasted in, laid out the
 * way a paper is written —
 *
 *   1. Which of these is system software?
 *   A. Microsoft Word
 *   B. Windows 11
 *   Answer: B
 *   Marks: 2
 *
 * Questions are numbered "1.", "1)", "Q1." or "Question 1:"; options are
 * lettered "A." to "H." (also "a)", "(b)", and several on one line); then
 * optional lines Answer, Marks, Type and Tolerance. The type is worked out
 * when there is no Type line: options make a choice question (several letters
 * in the answer make it multiple select), "term = match" options a matching
 * question, true/false a true/false one, ______ a fill-in-the-blank, a number
 * a numeric one, any other answer a short answer, and no answer an essay.
 * Pictures from a Word document come in as [[picture:n]] markers.
 */

export const PAPER_TEMPLATE = `1. Which of the following is system software?
A. Microsoft Word
B. Windows 11
C. Google Chrome
D. Excel
Answer: B

2. Which of these are input devices?
A. Keyboard
B. Monitor
C. Scanner
D. Printer
Answer: A, C

3. Antivirus software is a utility program.
Answer: True

4. The brain of the computer is the ______.
Answer: CPU | processor

5. Solve for $x$: $2x + 3 = 11$
A. $x = 3$    B. $x = 4$    C. $x = 7$    D. $x = 8$
Answer: B

6. Simplify $\\frac{3}{4} + \\frac{1}{8}$. [2 marks]
A. $\\frac{4}{12}$
B. $\\frac{7}{8}$
C. $\\frac{1}{2}$
Answer: B

7. How many bits are in 4 bytes?
Answer: 32

8. Match each component to what it does.
A. CPU = Carries out instructions
B. RAM = Holds data in use
C. Hard disk = Stores files permanently
Marks: 3

9. Put the information processing cycle in order.
Type: ordering
A. Input
B. Processing
C. Storage
D. Output

10. Name one example of presentation software.
Type: short answer
Answer: PowerPoint

11. Explain how computers are used in Ghanaian schools.
Type: essay
Marks: 10
`;

const PICTURE = /\[\[picture:(\d+)\]\]/g;
// "1." or "1)" or "Q1." or "Question 1:", then a space, so "3.14 is pi" stays text.
const QUESTION = /^\s*(?:(?:q|question)\s*(\d{1,3})\s*[.):-]?|(\d{1,3})\s*[.)])(?:\s+|$)(.*)$/i;
const OPTION = /^\s*\(?([a-h])[.)](?:\s+|$)(.*)$/i;
// The words the guide shows, in English and as the guide is translated (French, Portuguese, Spanish).
const KEY = /^\s*(correct\s+answer|answer|ans|key|réponse|reponse|resposta|respuesta|marks?|points?|score|pontos|puntos|question\s+type|type|tipo|tolerance|tolérance|tolerância|tolerancia|difficulty|explanation|feedback)\s*[:：-]\s*(.*)$/i;
const MARKS_IN_TEXT = /\s*[[(]\s*(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?|pontos|puntos)\s*[\])]\s*$/i;

export interface PaperResult {
  questions: ImportedQuestion[];
  /** Things about the whole paper worth telling the teacher, e.g. text before question 1 left out. */
  notes: string[];
}

/** Splits "A. 2   B. 4   C. 6" into its options, only where the letters run on in order. */
function splitInlineOptions(line: string): string[] {
  const first = OPTION.exec(line);
  if (!first) return [line];
  const out: string[] = [];
  let rest = line.trim();
  let letter = first[1]!.toLowerCase().charCodeAt(0);
  for (;;) {
    const next = String.fromCharCode(letter + 1);
    const re = new RegExp(`\\s\\(?(${next})[.)]\\s`, "i");
    // Only split outside maths, so "$f(b) = 2$" isn't cut.
    const pieces = splitOutsideMath(rest.replace(re, "\u0000"), "\u0000", 2);
    if (pieces.length < 2) break;
    out.push(pieces[0]!.trim());
    rest = `${next}. ${pieces[1]!.trimStart()}`;
    letter++;
  }
  out.push(rest);
  return out;
}

const letters = (answer: string) =>
  answer
    .toUpperCase()
    .replace(/\bAND\b/g, ",")
    .split(/[\s,;/&|]+/)
    .map((t) => t.replace(/^\(?([A-H])[.)]?$/, "$1"))
    .filter((t) => /^[A-H]$/.test(t));

const TRUE_FALSE = /^(true|false|t|f|yes|no)\.?$/i;
const NUMBER = /^-?\d+(?:[.,]\d+)?$/;

interface Block {
  number: number;
  prompt: string[];
  options: string[];
  keys: Record<string, string>;
}

const keyName = (k: string) => {
  const s = k.toLowerCase().replace(/\s+/g, " ");
  if (/answer|^ans$|^key$|^r[ée]ponse$|^resposta$|^respuesta$/.test(s)) return "answer";
  if (/^marks?$|^points?$|^score$|^pontos$|^puntos$/.test(s)) return "marks";
  if (/type|^tipo$/.test(s)) return "type";
  if (/^tol/.test(s)) return "tolerance";
  return s;
};

/** Reads a question paper's text into questions; `images` holds the pictures behind [[picture:n]]. */
export function parseQuestionPaper(text: string, makeId: () => string, defaultMarks = 2, images: Record<string, string> = {}): PaperResult {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const notes: string[] = [];
  let preamble = false;
  let current: Block | null = null;
  let lastKey: string | null = null;

  for (const raw of lines) {
    const line = raw.replace(/\t/g, "    ").trimEnd();
    if (!line.trim()) {
      lastKey = null;
      continue;
    }
    const q = QUESTION.exec(line);
    if (q) {
      const rest = q[3]!.trim();
      current = { number: Number(q[1] ?? q[2]), prompt: rest ? [rest] : [], options: [], keys: {} };
      blocks.push(current);
      lastKey = null;
      continue;
    }
    if (!current) {
      if (line.trim()) preamble = true;
      continue;
    }
    const k = KEY.exec(line);
    if (k) {
      lastKey = keyName(k[1]!);
      current.keys[lastKey] = k[2]!.trim();
      continue;
    }
    const o = OPTION.exec(line);
    // Options are lettered in order: "A." starts them, and each next letter follows.
    if (o && o[1]!.toLowerCase().charCodeAt(0) - 97 === current.options.length) {
      for (const piece of splitInlineOptions(line)) current.options.push(piece.replace(OPTION, "$2").trim());
      lastKey = null;
      continue;
    }
    // A line under Answer carries on the answer; one under Explanation or Difficulty is left out.
    if (lastKey) {
      if (lastKey === "answer") current.keys.answer = `${current.keys.answer ?? ""} ${line.trim()}`.trim();
      continue;
    }
    if (current.options.length > 0) current.options[current.options.length - 1] += ` ${line.trim()}`;
    else current.prompt.push(line.trim());
  }

  if (blocks.length === 0 && text.trim()) notes.push("No numbered questions were found. Number each question: 1., 2., 3. …");
  else if (preamble) notes.push("Text before the first question, such as the paper's title or instructions, was left out.");

  const questions = blocks.map((b): ImportedQuestion => {
    let prompt = b.prompt.join(" ").replace(/\s+/g, " ").trim();
    let marks = b.keys.marks ?? "";
    const inline = MARKS_IN_TEXT.exec(prompt);
    if (inline) {
      prompt = prompt.slice(0, inline.index).trim();
      if (!marks) marks = inline[1]!;
    }
    marks = marks.replace(/\s*(marks?|pts?|points?)\.?$/i, "");
    const answer = (b.keys.answer ?? "").trim();
    const warnings: string[] = [];

    // Pictures: the first in the question text is the question's; one in an option is that option's.
    let image = "";
    prompt = prompt
      .replace(PICTURE, (_, n: string) => {
        if (!image && images[n]) image = images[n]!;
        else if (images[n]) warnings.push("Only the question's first picture is kept");
        return " ";
      })
      .replace(/\s+/g, " ")
      .trim();
    const optionImages: (string | null)[] = [];
    const options = b.options.map((o, i) => {
      optionImages[i] = null;
      return o
        .replace(PICTURE, (_, n: string) => {
          if (!optionImages[i] && images[n]) optionImages[i] = images[n]!;
          return " ";
        })
        .replace(/\s+/g, " ")
        .trim();
    });

    let type = b.keys.type ?? "";
    let answerField = answer;
    if (!type) {
      const pairs = options.length >= 2 && options.every((o) => splitOutsideMath(o, "=", 2).length === 2) && !letters(answer).length;
      if (pairs) type = "matching";
      else if (options.length > 0) type = letters(answer).length > 1 ? "multi_select" : "mcq";
      else if (TRUE_FALSE.test(answer)) type = "true_false";
      else if (countBlanks(prompt) > 0) type = "fill_blank";
      else if (NUMBER.test(answer)) type = "numeric";
      else if (answer) type = "short_answer";
      else {
        type = "essay";
        warnings.push("No options or answer, so it was read as an essay");
      }
    }
    // Choice answers are letters, as the spreadsheet takes them ("B", "A,C"); "B. Windows 11" keeps its letter.
    const kind = parseQuestionType(type);
    if ((kind === "mcq" || kind === "multi_select") && letters(answer).length) answerField = kind === "multi_select" ? letters(answer).join(",") : letters(answer)[0]!;
    if (kind === "true_false") answerField = answer.replace(/\.$/, "");

    const result = fieldsToQuestion(
      { type, prompt, marks, options: kind === "drag_words" ? options.flatMap((o) => splitOutsideMath(o, "|").map((x) => x.trim()).filter(Boolean)) : options, answer: answerField, tolerance: b.keys.tolerance ?? "", image: "" },
      b.number,
      makeId,
      defaultMarks,
    );
    const question = result.question;
    if (question) {
      // Pictures from the document are data URLs, which fieldsToQuestion's web-link check would refuse.
      if (image) question.image = image;
      if (optionImages.some(Boolean) && question.options) question.optionImages = question.options.map((_, i) => optionImages[i] ?? null);
      // A question that is only a picture is fine once it has one.
      if (image) result.errors = result.errors.filter((e) => !/no text or picture/i.test(e));
      if (question.optionImages) result.errors = result.errors.filter((e) => !/at least two options/i.test(e) || question.options!.filter((o, i) => o || question.optionImages![i]).length < 2);
    }
    return { ...result, warnings };
  });

  return { questions, notes };
}
