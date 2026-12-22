import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { PAPER_TEMPLATE, parseQuestionPaper } from "@/lib/question-paper";
import { questionPaperDocx, readDocx } from "@/lib/docx-paper";
import { ommlToLatex, parseXml } from "@/lib/omml-latex";

let n = 0;
const id = () => `q${++n}`;
const M = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const omml = (inner: string) => ommlToLatex(parseXml(`<m:oMath ${M}>${inner}</m:oMath>`)).replace(/\s+/g, " ").trim();
const r = (t: string) => `<m:r><m:t>${t}</m:t></m:r>`;

describe("question papers typed as text (Word, text file, paste)", () => {
  test("every question in the template reads as the type it shows, with no problems", () => {
    const { questions, notes } = parseQuestionPaper(PAPER_TEMPLATE, id);
    assert.deepEqual(notes, []);
    assert.deepEqual(
      questions.map((q) => q.question?.type),
      ["mcq", "multi_select", "true_false", "fill_blank", "mcq", "mcq", "numeric", "matching", "ordering", "short_answer", "essay"],
    );
    for (const q of questions) assert.deepEqual(q.errors, [], `question ${q.row}`);
    const [mcq, multi, , fill, inline, fraction, , match] = questions.map((q) => q.question!);
    assert.equal(mcq!.answer, "1");
    assert.deepEqual(multi!.answers, ["0", "2"]);
    assert.equal(fill!.answer, "CPU | processor");
    // Several options on one line, each an equation.
    assert.deepEqual(inline!.options, ["$x = 3$", "$x = 4$", "$x = 7$", "$x = 8$"]);
    // "[2 marks]" at the end of a question sets its marks and leaves the text.
    assert.equal(fraction!.marks, 2);
    assert.equal(fraction!.prompt, "Simplify $\\frac{3}{4} + \\frac{1}{8}$.");
    assert.deepEqual(match!.pairs?.[0], { left: "CPU", right: "Carries out instructions" });
    assert.equal(match!.marks, 3);
  });

  test("numbering styles, answers with their text, run-on lines and a preamble", () => {
    const { questions, notes } = parseQuestionPaper(
      ["SECTION A — answer all questions", "", "Q1. What is 3.14 rounded to", "one decimal place?", "(a) 3.1", "(b) 3.2", "Ans: (a) 3.1", "Question 2: Pick the even numbers.", "a) 2  b) 3  c) 4", "Answer: a and c", "3) Explain photosynthesis."].join("\n"),
      id,
      4,
    );
    assert.equal(notes.length, 1);
    const [q1, q2, q3] = questions;
    assert.equal(q1!.question!.prompt, "What is 3.14 rounded to one decimal place?");
    assert.deepEqual(q1!.question!.options, ["3.1", "3.2"]);
    assert.equal(q1!.question!.answer, "0");
    assert.equal(q1!.question!.marks, 4);
    assert.deepEqual(q2!.question!.answers, ["0", "2"]);
    assert.equal(q3!.question!.type, "essay");
    assert.equal(q3!.question!.marks, 10);
    assert.equal(q3!.warnings?.length, 1);
  });

  test("the guide's words in French, Portuguese and Spanish read too", () => {
    const { questions } = parseQuestionPaper("1. Quelle est la capitale ?\nA. Accra\nB. Lomé\nRéponse : A\nPoints : 3\n\n2. Quanto é $2+2$? [4 pontos]\nResposta: 4\n\n3. Ordene\nTipo: ordering\nA. uno\nB. dos", id);
    assert.deepEqual(questions.map((q) => [q.question!.type, q.question!.marks]), [["mcq", 3], ["numeric", 4], ["ordering", 2]]);
    assert.equal(questions[0]!.question!.answer, "0");
  });

  test("pictures from a Word document attach to the question and its options", () => {
    const { questions } = parseQuestionPaper("1. Which shape is this? [[picture:1]]\nA. [[picture:2]]\nB. Square\nAnswer: A", id, 2, { "1": "data:image/png;base64,AA", "2": "data:image/png;base64,BB" });
    const q = questions[0]!;
    assert.deepEqual(q.errors, []);
    assert.equal(q.question!.prompt, "Which shape is this?");
    assert.equal(q.question!.image, "data:image/png;base64,AA");
    assert.deepEqual(q.question!.optionImages, ["data:image/png;base64,BB", null]);
  });
});

describe("Word equations to LaTeX", () => {
  test("fractions, powers, roots, brackets, sums and symbols", () => {
    assert.equal(omml(`<m:f><m:num>${r("1")}</m:num><m:den>${r("2")}</m:den></m:f>`), "\\frac{1}{2}");
    assert.equal(omml(`<m:sSup><m:e>${r("x")}</m:e><m:sup>${r("2")}</m:sup></m:sSup>${r("+1")}`), "{x}^{2}+1");
    assert.equal(omml(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r("b")}</m:e></m:rad>`), "\\sqrt{b}");
    assert.equal(omml(`<m:rad><m:deg>${r("3")}</m:deg><m:e>${r("8")}</m:e></m:rad>`), "\\sqrt[3]{8}");
    assert.equal(omml(`<m:d><m:e>${r("x−1")}</m:e></m:d>`), "\\left( x-1 \\right)");
    assert.equal(omml(`<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${r("i=1")}</m:sub><m:sup>${r("n")}</m:sup><m:e>${r("i")}</m:e></m:nary>`), "\\sum_{i=1}^{n} i");
    assert.equal(omml(r("2×3≤π")), "2\\times 3\\le \\pi");
    assert.equal(omml(`<m:func><m:fName>${r("sin")}</m:fName><m:e>${r("θ")}</m:e></m:func>`), "\\sin \\theta");
    assert.equal(omml(r("50%")), "50\\%");
  });
});

describe("Word documents", () => {
  test("the Word template reads back as the same questions, its equations as LaTeX", () => {
    const paper = readDocx(questionPaperDocx());
    assert.equal(paper.equations, 10);
    const { questions } = parseQuestionPaper(paper.text, id);
    assert.equal(questions.length, 11);
    for (const q of questions) assert.deepEqual(q.errors, [], `question ${q.row}`);
    assert.equal(questions[4]!.question!.prompt, "Solve for $x$: $2x+3=11$");
    assert.deepEqual(questions[4]!.question!.options, ["$x=3$", "$x=4$", "$x=7$", "$x=8$"]);
    assert.equal(questions[5]!.question!.prompt, "Simplify $\\frac{3}{4}+\\frac{1}{8}$.");
  });

  test("automatic numbering, tables, pictures and old MathType objects", () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="r" xmlns:a="a" xmlns:v="v"';
    const numbered = (ilvl: number, t: string) => `<w:p><w:pPr><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const doc = `<w:document ${W}><w:body>
      ${numbered(0, "Which is a fruit?")}
      <w:tbl><w:tr><w:tc>${numbered(1, "Mango")}</w:tc><w:tc>${numbered(1, "Yam")}</w:tc></w:tr></w:tbl>
      <w:p><w:r><w:t>Answer: A</w:t></w:r></w:p>
      ${numbered(0, "Which is this?")}
      <w:p><w:r><w:drawing><a:blip r:embed="rId5"/></w:drawing></w:r><w:r><w:object><v:imagedata r:id="rId6"/></w:object></w:r></w:p>
      ${numbered(1, "Cat")}${numbered(1, "Dog")}
      <w:p><w:r><w:t>Answer: B</w:t></w:r></w:p>
    </w:body></w:document>`;
    const numbering = `<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    const rels = `<Relationships><Relationship Id="rId5" Target="media/image1.png"/><Relationship Id="rId6" Target="media/image2.wmf"/></Relationships>`;
    const paper = readDocx(zipSync({ "word/document.xml": strToU8(doc), "word/numbering.xml": strToU8(numbering), "word/_rels/document.xml.rels": strToU8(rels), "word/media/image1.png": new Uint8Array([137, 80, 78, 71]), "word/media/image2.wmf": new Uint8Array([1]) }));
    assert.equal(paper.skippedPictures, 1);
    assert.deepEqual(Object.keys(paper.images), ["1"]);
    const { questions } = parseQuestionPaper(paper.text, id, 2, paper.images);
    assert.deepEqual(questions.map((q) => q.question!.options), [["Mango", "Yam"], ["Cat", "Dog"]]);
    assert.equal(questions[1]!.question!.image, "data:image/png;base64,iVBORw==");
    assert.equal(questions[1]!.question!.answer, "1");
  });
});
