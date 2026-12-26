"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { groupLinksFor, type BatchGroupLink } from "@/lib/group-links";
import { uid } from "@/lib/helpers";
import { countsOf, plan, smsParts, SMS_MAX, type DemoBulkMessage, type Draft, type MessageDetail, type MessageOptions, type MessagePerson, type MessagePreview, type MessageRow, type PlanPerson, type RecipientFilter } from "@/lib/message-center";
import { useSchoolData, type SchoolData } from "@/lib/queries";
import { useCurrentUser, useScope } from "@/lib/session";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import type { ID, VacationRegistration } from "@/lib/types";
import { moneyOf } from "@/lib/vacation";

/** The Message Center's records (spec section 41.5): the server's, or the demo's, where nothing is really sent. */

const LIVE = usesApi("school");
export const MESSAGES_PER_PAGE = 20;
const RECIPIENTS_PER_PAGE = 50;

const body = (d: Draft) => ({ channels: d.channels, to: d.to, by: d.by, ids: d.by === "all" ? [] : d.ids, payment: d.payment, subject: d.channels.includes("email") ? d.subject.trim() || null : null, body: d.body });

/** A draft that can be counted: who and how are chosen, and there are words. */
const countable = (d: Draft) => d.channels.length > 0 && d.to.length > 0 && (d.by === "all" || d.ids.length > 0) && d.body.trim() !== "";

export interface MessageActions {
  send: (draft: Draft, at: string | null, requestKey: string) => Promise<ID>;
  cancel: (id: ID) => Promise<void>;
  retry: (id: ID) => Promise<void>;
  mark: (messageId: ID, recipientId: ID, done: boolean) => Promise<void>;
  saveTemplate: (t: { name: string; subject: string | null; body: string }) => Promise<void>;
  deleteTemplate: (id: ID) => Promise<void>;
}

export const useMessageOptions: () => { state: LoadState; data?: MessageOptions } = LIVE ? useApiOptions : useDemoOptions;
export const useMessagePreview: (draft: Draft) => { data?: MessagePreview; busy: boolean; error: Error | null } = LIVE ? useApiPreview : useDemoPreview;
export const useMessagePeople: (words: string) => { rows: MessagePerson[]; busy: boolean } = LIVE ? useApiPeople : useDemoPeople;
export const useMessageHistory: (page: number) => { state: LoadState; data?: { rows: MessageRow[]; total: number } } = LIVE ? useApiHistory : useDemoHistory;
export const useMessageDetail: (id: ID | null, filter: RecipientFilter) => { state: LoadState; data?: MessageDetail } = LIVE ? useApiDetail : useDemoDetail;
export const useMessageActions: () => MessageActions = LIVE ? useApiActions : useDemoActions;

// ---------------------------------------------------------------- server

const key = (schoolId: ID | null, sessionId: ID | null, ...rest: string[]) => schoolKey(schoolId, "message-center", sessionId, ...rest);

function useApiOptions() {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: key(schoolId, sessionId, "options"),
    queryFn: async (): Promise<MessageOptions> => (await unwrap(api.GET("/v1/message-center", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return { state: loadState(true, q), data: q.data };
}

function useApiPreview(draft: Draft) {
  const { schoolId, sessionId } = useScope();
  const ask = body(draft);
  const q = useQuery({
    queryKey: key(schoolId, sessionId, "preview", JSON.stringify(ask)),
    queryFn: async (): Promise<MessagePreview> => (await unwrap(api.POST("/v1/message-center/preview", { headers: scope(schoolId!, sessionId), body: ask as typeof ask & { request_key: string } }))).data,
    enabled: !!schoolId && !!sessionId && countable(draft),
    retry: false,
    staleTime: 30_000,
    gcTime: 60_000,
    placeholderData: keepPreviousData,
  });
  return countable(draft) ? { data: q.data, busy: q.isFetching, error: q.error } : { busy: false, error: null };
}

function useApiPeople(words: string) {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: key(schoolId, sessionId, "people", words),
    queryFn: async (): Promise<MessagePerson[]> => (await unwrap(api.GET("/v1/message-center/people", { headers: scope(schoolId!, sessionId), params: { query: { search: words } } }))).data,
    enabled: !!schoolId && !!sessionId && words.length > 1,
    retry: retryUnlessRefused,
    placeholderData: keepPreviousData,
  });
  return { rows: words.length > 1 ? (q.data ?? []) : [], busy: q.isFetching };
}

/** Texts and emails leave in the background: look again for a while after a page is opened. */
const POLL = 15_000;

function useApiHistory(page: number) {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: key(schoolId, sessionId, "history", String(page)),
    queryFn: async (): Promise<{ rows: MessageRow[]; total: number }> => (await unwrap(api.GET("/v1/message-center/messages", { headers: scope(schoolId!, sessionId), params: { query: { page } } }))).data,
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
    refetchInterval: POLL,
    placeholderData: keepPreviousData,
  });
  return { state: loadState(true, q), data: q.data };
}

function useApiDetail(id: ID | null, filter: RecipientFilter) {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: key(schoolId, sessionId, "message", id ?? "", JSON.stringify(filter)),
    queryFn: async (): Promise<MessageDetail> =>
      (await unwrap(api.GET("/v1/message-center/messages/{message}", { headers: scope(schoolId!, sessionId), params: { path: { message: id! }, query: { channel: filter.channel ?? undefined, status: filter.status ?? undefined, page: filter.page } } }))).data,
    enabled: !!schoolId && !!sessionId && !!id,
    retry: retryUnlessRefused,
    refetchInterval: POLL,
    placeholderData: (prev) => (prev?.message.id === id ? prev : undefined),
  });
  return { state: loadState(!!id, q), data: q.data };
}

function useApiActions(): MessageActions {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const headers = scope(schoolId ?? "", sessionId);
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId, sessionId) });
  return {
    send: async (draft, at, requestKey) => {
      const { data } = await unwrap(api.POST("/v1/message-center/messages", { headers, body: { ...body(draft), scheduled_at: at, request_key: requestKey } }));
      void refresh();
      return data.id;
    },
    cancel: async (message) => {
      await unwrap(api.POST("/v1/message-center/messages/{message}/cancel", { headers, params: { path: { message } } }));
      await refresh();
    },
    retry: async (message) => {
      await unwrap(api.POST("/v1/message-center/messages/{message}/retry", { headers, params: { path: { message } } }));
      await refresh();
    },
    mark: async (_message, recipient, done) => {
      await unwrap(api.PUT("/v1/message-center/recipients/{recipient}", { headers, params: { path: { recipient } }, body: { done } }));
      await refresh();
    },
    saveTemplate: async (t) => {
      await unwrap(api.POST("/v1/message-center/templates", { headers, body: t }));
      await refresh();
    },
    deleteTemplate: async (template) => {
      await unwrap(api.DELETE("/v1/message-center/templates/{template}", { headers, params: { path: { template } } }));
      await refresh();
    },
  };
}

// ---------------------------------------------------------------- demo

const FIELDS = ["first_name", "name", "guardian_name", "class", "school", "session"];
const fullName = (p: { firstName: string; middleName?: string; lastName: string }) => [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" ");

function useDemoOptions() {
  const d = useSchoolData();
  const templates = useStore((s) => s.messageTemplates);
  const vacation = d.school?.kind === "vacation";
  const named = (xs: { id: ID; name: string }[]) => xs.map(({ id, name }) => ({ id, name }));
  return {
    state: READY,
    data: {
      vacation,
      sms_ready: true,
      fields: vacation ? [...FIELDS, "amount", "group_links"] : FIELDS,
      programmes: named(d.programmes),
      classes: named(d.classes),
      subjects: named(d.subjects),
      templates: templates.filter((t) => t.schoolId === d.schoolId).sort((a, b) => a.name.localeCompare(b.name)),
    },
  };
}

/** The demo's people for a draft, as cpback's MessageAudience finds them. */
function demoPeople(d: SchoolData, regs: VacationRegistration[], session: { name: string; batch?: { groupLinks?: BatchGroupLink[] } } | undefined, draft: Draft): PlanPerson[] {
  const vacation = d.school?.kind === "vacation";
  const users = new Map(d.users.map((u) => [u.id, u]));
  // A returning student's own school keeps their account.
  const userOf = (id: ID) => users.get(id) ?? useStore.getState().users.find((u) => u.id === id);
  const classIds = draft.by === "classes" ? draft.ids : draft.by === "programmes" ? d.classes.filter((c) => draft.ids.includes(c.programmeId)).map((c) => c.id) : null;
  const common = { school: d.school?.name ?? "", session: session?.name ?? "", amount: "", group_links: "" };
  const reg = new Map(regs.filter((r) => r.sessionId === d.sessionId && (r.status === "paid" || r.status === "awaiting_payment")).map((r) => [r.studentId, r]));
  const out: PlanPerson[] = [];
  const contact = (userId: ID) => {
    const u = userOf(userId);
    return u && u.status !== "disabled" ? { phone: u.phone ?? null, email: u.emailNotifications === false ? null : (u.email ?? null) } : { phone: null, email: null };
  };
  for (const st of d.allStudents) {
    const r = reg.get(st.id);
    if (vacation ? !r || (draft.payment === "paid" && r.status !== "paid") || (draft.payment === "unpaid" && r.status !== "awaiting_payment") : st.status !== "active") continue;
    const classId = vacation ? r?.classId : d.classOf.get(st.id);
    if (classIds && !(classId && classIds.includes(classId)) && !(draft.by === "programmes" && r?.programmeId && draft.ids.includes(r.programmeId))) continue;
    if (draft.by === "subjects" && !(vacation ? r!.subjectIds.some((x) => draft.ids.includes(x)) : d.enrollments.some((e) => e.studentId === st.id && draft.ids.includes(e.subjectId)))) continue;
    if (draft.by === "people" && !draft.ids.includes(st.id)) continue;
    const cls = classId ? d.byId.class.get(classId) : undefined;
    const vars = {
      ...common,
      first_name: st.firstName,
      name: fullName(st),
      guardian_name: st.guardianName ?? "",
      class: cls?.name ?? "",
      ...(r ? { amount: moneyOf(d.school)(r.amount), group_links: r.status === "paid" ? groupLinksFor(session?.batch?.groupLinks ?? [], r.classId, r.programmeId ?? cls?.programmeId).map((l) => `${l.name}: ${l.url}`).join("\n") : "" } : {}),
    };
    if (draft.to.includes("students")) out.push({ party: `student:${st.id}`, name: fullName(st), ...contact(st.userId), vars });
    if (draft.to.includes("guardians")) out.push({ party: `guardian:${st.id}`, name: st.guardianName || fullName(st), phone: st.guardianPhone || null, email: null, vars });
  }
  if (draft.to.includes("teachers") || draft.by === "people") {
    for (const t of d.teachers) {
      if (t.status !== "active") continue;
      const teaching = d.teachingAssignments.filter((a) => a.teacherId === t.id);
      if (classIds && !teaching.some((a) => classIds.includes(a.classId))) continue;
      if (draft.by === "subjects" && !teaching.some((a) => draft.ids.includes(a.subjectId))) continue;
      if (draft.by === "people" && !draft.ids.includes(t.id)) continue;
      const name = userOf(t.userId)?.name ?? fullName(t);
      const own = contact(t.userId);
      out.push({ party: `teacher:${t.id}`, name, phone: t.phone || own.phone, email: own.email, vars: { ...common, first_name: t.firstName, name, guardian_name: "", class: "" } });
    }
  }
  return out;
}

function useDemoPlan() {
  const d = useSchoolData();
  const regs = useStore((s) => s.vacationRegistrations);
  const session = useStore((s) => s.academicSessions).find((x) => x.id === d.sessionId);
  return useMemo(() => (draft: Draft) => plan(demoPeople(d, regs, session, draft), draft), [d, regs, session]);
}

function useDemoPreview(draft: Draft) {
  const make = useDemoPlan();
  const data = useMemo((): MessagePreview | undefined => {
    if (!countable(draft)) return undefined;
    const p = make(draft);
    const missing = (c: "sms" | "whatsapp" | "email") => ({ count: p.missing[c]?.length ?? 0, names: (p.missing[c] ?? []).slice(0, 20) });
    const sms = p.items.sms ?? [];
    return {
      people: p.people,
      sms: { recipients: sms.length, parts: sms.reduce((n, i) => n + smsParts(i.body), 0), too_long: sms.filter((i) => [...i.body].length > SMS_MAX).length },
      whatsapp: { recipients: p.items.whatsapp?.length ?? 0 },
      email: { recipients: p.items.email?.length ?? 0 },
      missing: { sms: missing("sms"), whatsapp: missing("whatsapp"), email: missing("email") },
      samples: (draft.channels.map((c) => p.items[c] ?? []).filter((x) => x.length > 0).at(-1) ?? []).slice(0, 3),
    };
  }, [make, draft]);
  return { data, busy: false, error: null };
}

function useDemoPeople(words: string) {
  const d = useSchoolData();
  const regs = useStore((s) => s.vacationRegistrations);
  return {
    busy: false,
    rows: useMemo((): MessagePerson[] => {
      const terms = words.toLowerCase().split(/\s+/).filter(Boolean);
      if (words.length < 2) return [];
      const match = (...xs: (string | undefined)[]) => terms.every((t) => xs.some((x) => x?.toLowerCase().includes(t)));
      const registered = new Set(regs.filter((r) => r.sessionId === d.sessionId && (r.status === "paid" || r.status === "awaiting_payment")).map((r) => r.studentId));
      const students = d.allStudents.filter((s) => (d.school?.kind === "vacation" ? registered.has(s.id) : s.status === "active") && match(s.firstName, s.middleName, s.lastName, s.studentNumber)).slice(0, 15);
      const teachers = d.teachers.filter((t) => t.status === "active" && match(t.firstName, t.middleName, t.lastName, t.staffNumber)).slice(0, 5);
      return [...students.map((s) => ({ id: s.id, kind: "student" as const, name: fullName(s), detail: s.studentNumber })), ...teachers.map((t) => ({ id: t.id, kind: "teacher" as const, name: fullName(t), detail: t.staffNumber }))];
    }, [d, regs, words]),
  };
}

/** A message whose time has come counts as sent: the demo has no clock of its own. */
function demoRow(m: DemoBulkMessage): MessageRow {
  const due = m.row.status === "scheduled" && Date.parse(m.row.scheduled_at) <= Date.now();
  const row = due ? { ...m.row, status: "sent" as const, sent_at: m.row.scheduled_at } : m.row;
  return { ...row, counts: row.status === "sent" ? countsOf(m.recipients) : { sms: null, whatsapp: null, email: null } };
}

function useDemoHistory(page: number) {
  const { schoolId, sessionId } = useScope();
  const all = useStore((s) => s.bulkMessages);
  const rows = all.filter((m) => m.schoolId === schoolId && m.sessionId === sessionId).sort((a, b) => b.row.created_at.localeCompare(a.row.created_at));
  return { state: READY, data: { rows: rows.slice((page - 1) * MESSAGES_PER_PAGE, page * MESSAGES_PER_PAGE).map(demoRow), total: rows.length } };
}

function useDemoDetail(id: ID | null, filter: RecipientFilter) {
  const m = useStore((s) => s.bulkMessages).find((x) => x.id === id);
  if (!m) return { state: READY };
  const message = demoRow(m);
  const shown = message.status !== "sent" ? [] : m.recipients.filter((r) => (!filter.channel || r.channel === filter.channel) && (!filter.status || r.status === filter.status || (filter.status === "sent" && r.status === "delivered")));
  return { state: READY, data: { message, recipients: shown.slice((filter.page - 1) * RECIPIENTS_PER_PAGE, filter.page * RECIPIENTS_PER_PAGE), total: shown.length, page: filter.page, per_page: RECIPIENTS_PER_PAGE } };
}

function useDemoActions(): MessageActions {
  const { schoolId, sessionId } = useScope();
  const me = useCurrentUser();
  const make = useDemoPlan();
  const d = useSchoolData();
  const nameOf = (id: ID) => {
    const p = d.byId.student.get(id) ?? d.byId.teacher.get(id);
    return p ? fullName(p) : (d.byId.programme.get(id)?.name ?? d.byId.class.get(id)?.name ?? d.byId.subject.get(id)?.name ?? "");
  };
  const change = (id: ID, f: (m: DemoBulkMessage) => DemoBulkMessage) => useStore.getState().mutate((db) => ({ bulkMessages: db.bulkMessages.map((m) => (m.id === id ? f(m) : m)) }));
  return {
    send: async (draft, at) => {
      const now = new Date().toISOString();
      const id = uid("bmsg");
      const when = at ?? now;
      const planned = make(draft);
      const recipients = draft.channels.flatMap((channel) =>
        (planned.items[channel] ?? []).map((i) => ({ id: uid("bmr"), channel, name: i.name, address: i.address, status: channel === "whatsapp" ? ("waiting" as const) : channel === "sms" ? ("delivered" as const) : ("sent" as const), reason: null, body: channel === "whatsapp" ? i.body : null, at: channel === "whatsapp" ? null : when })),
      );
      const st = useStore.getState();
      st.insert("bulkMessages", {
        id,
        schoolId: schoolId!,
        sessionId: sessionId!,
        recipients,
        row: { id, channels: draft.channels, to: draft.to, by: draft.by, names: draft.by === "all" ? [] : draft.ids.map(nameOf), payment: draft.payment, subject: draft.channels.includes("email") ? draft.subject.trim() : null, body: draft.body.trim(), status: at ? "scheduled" : "sent", failure: null, scheduled_at: when, sent_at: at ? null : now, created_at: now, author: me?.user.name ?? null },
      });
      st.audit({ schoolId, action: at ? "Message scheduled" : "Message sent", target: draft.subject.trim() || draft.body.slice(0, 80), category: "school" });
      return id;
    },
    cancel: async (id) => change(id, (m) => ({ ...m, row: { ...m.row, status: "cancelled" } })),
    retry: async () => {},
    mark: async (messageId, recipientId, done) => change(messageId, (m) => ({ ...m, recipients: m.recipients.map((r) => (r.id === recipientId ? { ...r, status: done ? "sent" : "waiting", at: done ? new Date().toISOString() : null } : r)) })),
    saveTemplate: async (t) => useStore.getState().mutate((db) => ({ messageTemplates: [...db.messageTemplates.filter((x) => !(x.schoolId === schoolId && x.name === t.name)), { id: uid("mtpl"), schoolId: schoolId!, ...t }] })),
    deleteTemplate: async (id) => useStore.getState().remove("messageTemplates", id),
  };
}
