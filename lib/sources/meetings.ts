"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE } from "@/lib/api/mode";
import { retryUnlessRefused, scope } from "@/lib/api/workspace";
import { freeSlots, isStaffRole } from "@/lib/chat";
import { meetingsOf } from "@/lib/communication";
import { useStore } from "@/lib/store";
import type { ChatMeeting, ID, MeetingHours, User } from "@/lib/types";
import { useNow } from "@/lib/use-now";

/**
 * What the meeting dialogs (components/chat/meetings) read (spec section
 * 41.2.2): the free times on offer, the meetings both people already have, the
 * children a meeting can be about, and a member of staff's own meeting hours.
 * The demo works them out in the browser; on the server the planner does.
 */

/** A meeting that takes up time, for spotting clashes. */
export type BusyMeeting = Pick<ChatMeeting, "id" | "status" | "startsAt" | "minutes">;

export interface MeetingPlanner {
  ready: boolean;
  /** The other person's meeting length, when the reader picks from their free times. */
  hours?: { minutes: number };
  days: { day: string; slots: string[] }[];
  busyMine: BusyMeeting[];
  busyTheirs: BusyMeeting[];
  children: { id: ID; name: string }[];
}

/** `exceptId`: the meeting being moved, which doesn't clash with itself. */
export const useMeetingPlanner: (conversationId: ID, schoolId: ID | null, me: User, other: User, exceptId?: ID) => MeetingPlanner = API_MODE ? useApiPlanner : useDemoPlanner;

/** A member of staff's saved meeting hours at a school. */
export const useMyMeetingHours: (me: User, schoolId: ID) => { ready: boolean; saved?: Pick<MeetingHours, "windows" | "minutes"> } = API_MODE ? useApiHours : useDemoHours;

function useDemoPlanner(_conversationId: ID, schoolId: ID | null, me: User, other: User, exceptId?: ID): MeetingPlanner {
  const now = useNow();
  const meetings = useStore((s) => s.chatMeetings);
  const conversations = useStore((s) => s.conversations);
  const allHours = useStore((s) => s.meetingHours);
  const links = useStore((s) => s.guardianLinks);
  const students = useStore((s) => s.students);
  // A parent or student picks from the teacher's hours; a member of staff suggests any time.
  const hours = isStaffRole(me.roleId) ? undefined : allHours.find((h) => h.userId === other.id && h.schoolId === schoolId);
  const busyMine = useMemo(() => meetingsOf({ chatMeetings: meetings, conversations }, [me.id]), [meetings, conversations, me.id]);
  const busyTheirs = useMemo(() => meetingsOf({ chatMeetings: meetings, conversations }, [other.id]), [meetings, conversations, other.id]);
  const days = useMemo(() => (hours ? freeSlots(hours, [...busyMine, ...busyTheirs].filter((m) => m.id !== exceptId), now) : []), [hours, busyMine, busyTheirs, exceptId, now]);
  // A parent's children at the chat's school.
  const parent = me.roleId === "role_guardian" ? me : other.roleId === "role_guardian" ? other : null;
  const children = useMemo(
    () => links.filter((l) => l.guardianUserId === parent?.id && l.schoolId === schoolId).flatMap((l) => students.filter((s) => s.id === l.studentId).map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` }))),
    [links, students, parent, schoolId],
  );
  return { ready: true, hours, days, busyMine, busyTheirs, children };
}

function useDemoHours(me: User, schoolId: ID) {
  const saved = useStore((s) => s.meetingHours.find((h) => h.userId === me.id && h.schoolId === schoolId));
  return { ready: true, saved };
}

// ------------------------------------------------------------------ the server

export const PLANNER = ["chat", "planner"] as const;
export const HOURS = ["chat", "meeting-hours"] as const;

const busy = (list: { id: string; starts_at: string; minutes: number }[]): BusyMeeting[] => list.map((m) => ({ id: m.id, status: "accepted", startsAt: m.starts_at, minutes: m.minutes }));

function useApiPlanner(conversationId: ID, _schoolId: ID | null, _me: User, _other: User, exceptId?: ID): MeetingPlanner {
  const planner = useQuery({
    queryKey: [...PLANNER, conversationId, exceptId ?? ""],
    queryFn: async () => unwrap(api.GET("/v1/chat/conversations/{conversationId}/meeting-planner", { params: { path: { conversationId }, query: exceptId ? { except: exceptId } : {} } })),
    staleTime: 0,
    retry: retryUnlessRefused,
  });
  return useMemo(() => {
    const d = planner.data?.data;
    // Without the planner, any time can still be suggested.
    if (!d) return { ready: planner.isError, days: [], busyMine: [], busyTheirs: [], children: [] };
    return { ready: true, hours: d.hours ?? undefined, days: d.days, busyMine: busy(d.busy.mine), busyTheirs: busy(d.busy.theirs), children: d.children };
  }, [planner.data, planner.isError]);
}

function useApiHours(_me: User, schoolId: ID) {
  const hours = useQuery({
    queryKey: [...HOURS, schoolId],
    queryFn: async () => unwrap(api.GET("/v1/chat/meeting-hours", { headers: scope(schoolId) })),
    staleTime: 0,
    retry: retryUnlessRefused,
  });
  return { ready: hours.isSuccess || hours.isError, saved: hours.data?.data ?? undefined };
}
