"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { questionFields, toQuestion } from "@/lib/api/assessments";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { uid } from "@/lib/helpers";
import { useSchoolData } from "@/lib/queries";
import { type BankDetails, type BankFilter, fingerprint, type PickCounts, pickQuestions } from "@/lib/question-bank";
import { markQuestion } from "@/lib/questions";
import { useCurrentUser, useMyTeacher, useScope } from "@/lib/session";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import type { BankQuestion, Difficulty, ID, Question } from "@/lib/types";

/*
 * The question bank (spec section 37.3), from the demo store or the server.
 * A teacher sees their own questions and those shared in the subjects they
 * teach; school staff see the whole school's.
 */

export interface BankRow {
  id: ID;
  /** This session's subject; null when the viewer doesn't work with it now. */
  subjectId: ID | null;
  subjectName: string;
  level: string;
  topic: string;
  difficulty: Difficulty;
  shared: boolean;
  ownerName: string | null;
  mine: boolean;
  canChange: boolean;
  /** Assessments it was copied into. */
  used: number;
  /** Marked answers so far, and the share of the marks students earned. */
  answers: number;
  percent: number | null;
  question: Question;
}

export interface BankSubject {
  id: ID;
  name: string;
  questions: number;
  topics: string[];
}

export interface BankSummary {
  state: LoadState;
  total: number;
  subjects: BankSubject[];
  levels: string[];
}

export interface BankList {
  state: LoadState;
  rows: BankRow[];
  total: number;
}

export interface BankPick {
  filter: BankFilter & { subjectId: ID };
  counts: PickCounts;
  /** Bank questions already in the paper. */
  already: ID[];
  /** Leave out what these courses' classes have already had. */
  freshFor: ID[];
}

export interface BankChanges {
  /** Adds questions; one the person already has isn't added again. `ids` has a bank question for each one given. `linkThem` ties the assessment questions they came from to them. */
  add: (subjectId: ID, details: BankDetails, questions: Question[], linkThem?: boolean) => Promise<{ ids: ID[]; added: number; skipped: number }>;
  update: (row: BankRow, subjectId: ID | null, details: BankDetails, question: Question) => Promise<void>;
  /** The same change to several questions. */
  change: (ids: ID[], change: Partial<BankDetails>) => Promise<void>;
  remove: (ids: ID[]) => Promise<void>;
  pick: (p: BankPick) => Promise<BankRow[]>;
}

export const BANK_PAGE = 25;

const onServer = usesApi("school");

export const useBankSummary: (wanted?: boolean) => BankSummary = onServer ? useApiSummary : useDemoSummary;
export const useBankList: (filter: BankFilter, page: number, wanted?: boolean) => BankList = onServer ? useApiList : useDemoList;
export const useBankChanges: () => BankChanges = onServer ? useApiChanges : useDemoChanges;

// ---------------------------------------------------------------------------
// The demo store
// ---------------------------------------------------------------------------

/** Everything the viewer may use, newest first, and their subjects this session. */
function useDemoBank() {
  const d = useSchoolData();
  const me = useCurrentUser();
  const teacher = useMyTeacher();
  const bank = useStore((s) => s.questionBank);
  const users = useStore((s) => s.users);
  return useMemo(() => {
    const isTeacher = me?.portal === "teacher";
    const taught = new Set(d.courses.filter((c) => c.teacherId === teacher?.id).map((c) => c.subjectId));
    const subjects = d.subjects.filter((s) => !isTeacher || taught.has(s.id));
    const byCode = new Map(subjects.map((s) => [s.code.toUpperCase(), s]));
    const seen = bank.filter((q) => q.schoolId === d.schoolId && (!isTeacher || q.ownerUserId === me?.user.id || (q.shared && byCode.has(q.subjectCode)))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const row = (q: BankQuestion): BankRow => {
      const subject = byCode.get(q.subjectCode);
      let used = 0;
      let answers = 0;
      let earned = 0;
      let possible = 0;
      for (const a of d.assessments) {
        const copy = a.questions.find((x) => x.bankId === q.id);
        if (!copy) continue;
        used++;
        for (const s of d.submissions) {
          if (s.assessmentId !== a.id || !(copy.id in s.answers)) continue;
          const marks = markQuestion(copy, s.answers[copy.id]);
          if (marks == null || !copy.marks) continue;
          answers++;
          earned += marks;
          possible += copy.marks;
        }
      }
      const mine = q.ownerUserId === me?.user.id;
      return {
        id: q.id,
        subjectId: subject?.id ?? null,
        subjectName: subject?.name ?? q.subjectName,
        level: q.level ?? "",
        topic: q.topic ?? "",
        difficulty: q.difficulty,
        shared: q.shared,
        ownerName: users.find((u) => u.id === q.ownerUserId)?.name ?? null,
        mine,
        canChange: !isTeacher || mine,
        used,
        answers,
        percent: possible ? Math.round((earned / possible) * 100) : null,
        question: { ...q.question, id: q.id, bankId: q.id },
      };
    };
    return { d, me, subjects, seen, row };
  }, [d, me, teacher, bank, users]);
}

type DemoBank = ReturnType<typeof useDemoBank>;

function demoFiltered({ subjects, seen, me }: DemoBank, f: BankFilter): BankQuestion[] {
  const code = f.subjectId ? subjects.find((s) => s.id === f.subjectId)?.code.toUpperCase() : undefined;
  const q = f.q?.trim().toLowerCase();
  return seen.filter(
    (x) =>
      (!f.subjectId || x.subjectCode === code) &&
      (!f.topic || x.topic === f.topic) &&
      (!f.level || x.level === f.level) &&
      (!f.difficulty || x.difficulty === f.difficulty) &&
      (!f.type || x.question.type === f.type) &&
      (!f.mine || x.ownerUserId === me?.user.id) &&
      (!q || x.question.prompt.toLowerCase().includes(q) || (x.topic ?? "").toLowerCase().includes(q)),
  );
}

function useDemoSummary(): BankSummary {
  const bank = useDemoBank();
  return {
    state: READY,
    total: bank.seen.length,
    subjects: bank.subjects.map((s) => {
      const own = bank.seen.filter((q) => q.subjectCode === s.code.toUpperCase());
      return { id: s.id, name: s.name, questions: own.length, topics: [...new Set(own.flatMap((q) => (q.topic ? [q.topic] : [])))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) };
    }),
    levels: [...new Set(bank.d.classes.map((c) => c.level))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  };
}

function useDemoList(filter: BankFilter, page: number): BankList {
  const bank = useDemoBank();
  const found = demoFiltered(bank, filter);
  return { state: READY, total: found.length, rows: found.slice((page - 1) * BANK_PAGE, page * BANK_PAGE).map(bank.row) };
}

function useDemoChanges(): BankChanges {
  const bank = useDemoBank();
  const { d, me, subjects } = bank;
  const st = useStore.getState;
  const detailsOf = (x: BankDetails) => ({ topic: x.topic.replace(/\s+/g, " ").trim() || undefined, level: x.level || undefined, difficulty: x.difficulty, shared: x.shared });
  const subjectOf = (id: ID) => {
    const s = subjects.find((x) => x.id === id);
    if (!s) throw new Refused("Choose one of your subjects.");
    return { subjectCode: s.code.toUpperCase(), subjectName: s.name };
  };
  return {
    async add(subjectId, details, questions, linkThem) {
      const subject = subjectOf(subjectId);
      const own = new Map(st().questionBank.filter((q) => q.schoolId === d.schoolId && q.ownerUserId === me?.user.id && q.subjectCode === subject.subjectCode).map((q) => [fingerprint(q.question), q.id]));
      let added = 0;
      const ids = questions.map((q) => {
        const print = fingerprint(q);
        const have = own.get(print);
        if (have) return have;
        const id = uid("bq");
        own.set(print, id);
        added++;
        st().insert("questionBank", { id, schoolId: d.schoolId!, ownerUserId: me!.user.id, ...subject, ...detailsOf(details), question: { ...q, id, bankId: undefined }, createdAt: new Date().toISOString() });
        return id;
      });
      if (linkThem) {
        const bankOf = new Map(questions.map((q, i) => [q.id, ids[i]!]));
        for (const a of d.assessments) if (a.questions.some((q) => bankOf.has(q.id))) st().update("assessments", a.id, { questions: a.questions.map((q) => (bankOf.has(q.id) ? { ...q, bankId: bankOf.get(q.id) } : q)) });
      }
      return { ids, added, skipped: ids.length - added };
    },
    async update(row, subjectId, details, question) {
      st().update("questionBank", row.id, { ...(subjectId ? subjectOf(subjectId) : {}), ...detailsOf(details), question: { ...question, id: row.id, bankId: undefined } });
    },
    async change(ids, change) {
      const patch = { ...change, ...("topic" in change ? { topic: change.topic?.replace(/\s+/g, " ").trim() || undefined } : {}), ...("level" in change ? { level: change.level || undefined } : {}) };
      for (const id of ids) st().update("questionBank", id, patch);
    },
    async remove(ids) {
      for (const id of ids) st().remove("questionBank", id);
    },
    async pick({ filter, counts, already, freshFor }) {
      const had = new Set(d.assessments.filter((a) => freshFor.includes(a.courseId)).flatMap((a) => a.questions.flatMap((q) => (q.bankId ? [q.bankId] : []))));
      const rows = demoFiltered(bank, filter).filter((q) => !already.includes(q.id) && !had.has(q.id));
      const inPaper = st().questionBank.filter((q) => already.includes(q.id)).map((q) => q.question);
      return pickQuestions(rows, counts, inPaper).map(bank.row);
    },
  };
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

type ApiRow = components["schemas"]["BankQuestionResource"];

const toRow = (r: ApiRow): BankRow => ({
  id: r.id,
  subjectId: r.subject_id,
  subjectName: r.subject_name,
  level: r.level ?? "",
  topic: r.topic ?? "",
  difficulty: r.difficulty,
  shared: r.shared,
  ownerName: r.owner_name,
  mine: r.mine,
  canChange: r.can_change,
  used: r.used_count,
  answers: r.answers_count,
  percent: r.percent,
  question: toQuestion({ ...r.question, id: r.id, bank_question_id: r.id }),
});

const bankKey = (schoolId: ID | null, ...rest: (string | null)[]) => schoolKey(schoolId, "question-bank", ...rest);

function useApiSummary(wanted = true): BankSummary {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: bankKey(schoolId, sessionId, "summary"),
    queryFn: async () => (await unwrap(api.GET("/v1/question-bank/summary", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: wanted && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return { state: loadState(wanted && !!sessionId, q), total: q.data?.total ?? 0, subjects: q.data?.subjects ?? [], levels: q.data?.levels ?? [] };
}

function useApiList(filter: BankFilter, page: number, wanted = true): BankList {
  const { schoolId, sessionId } = useScope();
  const f = { subject_id: filter.subjectId, topic: filter.topic, level: filter.level, difficulty: filter.difficulty, type: filter.type, mine: filter.mine ? ("1" as const) : undefined, q: filter.q?.trim() || undefined };
  const q = useQuery({
    queryKey: [...bankKey(schoolId, sessionId, "list"), f, page],
    queryFn: async () => unwrap(api.GET("/v1/question-bank", { params: { query: { ...f, page, per_page: BANK_PAGE } }, headers: scope(schoolId!, sessionId) })),
    enabled: wanted && !!schoolId && !!sessionId,
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
  });
  return { state: loadState(wanted && !!sessionId, q), rows: (q.data?.data ?? []).map(toRow), total: q.data?.meta.total ?? 0 };
}

function useApiChanges(): BankChanges {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const headers = () => scope(schoolId!, sessionId);
  const again = () => client.invalidateQueries({ queryKey: bankKey(schoolId) });
  const detailsOf = (x: BankDetails) => ({ topic: x.topic.trim() || null, level: x.level || null, difficulty: x.difficulty, shared: x.shared });
  return {
    async add(subjectId, details, questions, linkThem) {
      const saved = (await unwrap(api.POST("/v1/question-bank", { headers: headers(), body: { subject_id: subjectId, ...detailsOf(details), questions: questions.map(questionFields), ...(linkThem ? { from: questions.map((q) => q.id) } : {}) } }))).data;
      await Promise.all([again(), ...(linkThem ? [client.invalidateQueries({ queryKey: schoolKey(schoolId, "assessments") })] : [])]);
      return saved;
    },
    async update(row, subjectId, details, question) {
      await unwrap(api.PUT("/v1/question-bank/{bankQuestion}", { params: { path: { bankQuestion: row.id } }, headers: headers(), body: { subject_id: subjectId, ...detailsOf(details), question: questionFields(question) } }));
      await again();
    },
    async change(ids, change) {
      await unwrap(api.PATCH("/v1/question-bank", { headers: headers(), body: { ids, ...change } }));
      await again();
    },
    async remove(ids) {
      await unwrap(api.POST("/v1/question-bank/delete", { headers: headers(), body: { ids } }));
      await again();
    },
    async pick({ filter, counts, already, freshFor }) {
      const body = { subject_id: filter.subjectId, topic: filter.topic ?? null, level: filter.level ?? null, type: filter.type ?? null, mine: !!filter.mine, ...counts, without: already, fresh_for: freshFor };
      return (await unwrap(api.POST("/v1/question-bank/pick", { headers: headers(), body }))).data.map(toRow);
    },
  };
}
