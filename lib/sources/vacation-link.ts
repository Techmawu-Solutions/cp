"use client";

import { useQueryClient } from "@tanstack/react-query";
import { joinVacationAccount } from "@/lib/actions";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { useMe } from "@/lib/api/identity";
import { API_MODE } from "@/lib/api/mode";
import { rememberMe } from "@/lib/api/profile";
import { errorText } from "@/lib/errors";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import { couldLinkVacation, ownExamNumber } from "@/lib/vacation-link";

export type LinkProblem = { field?: "identifier" | "password"; message: string };

/** A student joining their own Vacation Classes account with the one from their school (spec section 10.1.1). */
export interface VacationLinkSource {
  /** "ask" until they have answered once; "available" after that; null when there can't be one. */
  state: "ask" | "available" | null;
  /** Their index or exam number, to copy and give to a school. */
  examNumber: { name: string; value: string } | null;
  /** The problem to show, or null once joined. */
  join: (identifier: string, password: string) => Promise<LinkProblem | null>;
  notNow: () => Promise<void>;
}

export const useVacationLink: () => VacationLinkSource = API_MODE ? useApiSource : useDemoSource;

function useDemoSource(): VacationLinkSource {
  const user = useCurrentUser()?.user;
  const students = useStore((s) => s.students);
  const schools = useStore((s) => s.schools);
  return {
    state: !user || !couldLinkVacation(user, students, schools) ? null : user.vacationLinkAsked ? "available" : "ask",
    examNumber: user ? ownExamNumber(user, students, schools) : null,
    join: async (identifier, password) => joinVacationAccount(user!.id, identifier, password),
    notNow: async () => useStore.getState().update("users", user!.id, { vacationLinkAsked: true }),
  };
}

function useApiSource(): VacationLinkSource {
  const { data: me } = useMe();
  const client = useQueryClient();
  return {
    state: me?.vacation_link ?? null,
    examNumber: me?.exam_number ?? null,
    join: async (identifier, password) => {
      try {
        rememberMe(client, (await unwrap(api.POST("/v1/me/vacation-account", { body: { identifier, password } }))).data);
        // Vacation Classes is now one of this account's places.
        void client.invalidateQueries();
        return null;
      } catch (e) {
        const [field, message] = e instanceof ApiError ? (Object.entries(e.fieldErrors())[0] ?? []) : [];
        return message ? { field: field === "password" ? "password" : "identifier", message } : { message: errorText(e, "The accounts couldn't be joined. Try again.") };
      }
    },
    notNow: async () => rememberMe(client, (await unwrap(api.POST("/v1/me/vacation-account/not-now"))).data),
  };
}
