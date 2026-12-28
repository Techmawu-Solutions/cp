"use client";

import { activateAccount, checkSignInSlip } from "@/lib/actions";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { useRememberMe } from "@/lib/api/identity";
import { API_MODE } from "@/lib/api/mode";
import { destinationAfterSignIn } from "@/lib/session";

type Answer<T> = ({ ok: true } & T) | { ok: false; error: string };

/** First sign-in with a sign-in slip (spec section 10.1). */
export interface ActivationSource {
  check: (username: string, code: string) => Promise<Answer<{ firstName: string; pin: boolean }>>;
  /** Saves the password and signs in; answers with the page to open. */
  finish: (username: string, code: string, password: string) => Promise<Answer<{ next: string }>>;
}

export const useActivationSource: () => ActivationSource = API_MODE ? useApiSource : useDemoSource;

function useDemoSource(): ActivationSource {
  return {
    check: async (username, code) => checkSignInSlip(username, code),
    finish: async (username, code, password) => {
      const res = activateAccount(username, code, password);
      return res.ok ? { ok: true, next: res.parent ? "/parent/dashboard" : "/student/dashboard" } : res;
    },
  };
}

const refused = (e: unknown) => ({ ok: false as const, error: e instanceof ApiError ? (Object.values(e.fieldErrors())[0] ?? e.message) : "Something went wrong. Try again." });

function useApiSource(): ActivationSource {
  const remember = useRememberMe();
  return {
    check: async (username, code) => {
      try {
        const { data } = await unwrap(api.POST("/v1/auth/activation/check", { body: { username, code } }));
        return { ok: true, firstName: data.first_name, pin: data.pin };
      } catch (e) {
        return refused(e);
      }
    },
    finish: async (username, code, password) => {
      try {
        const { data } = await unwrap(api.POST("/v1/auth/activation", { body: { username, code, password, password_confirmation: password } }));
        if (data.status !== "signed_in") return { ok: true, next: "/login" };
        remember(data.me);
        return { ok: true, next: destinationAfterSignIn(null, data.me.portal) };
      } catch (e) {
        return refused(e);
      }
    },
  };
}
