"use client";

import { askForPasswordHelp } from "@/lib/actions";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { API_MODE } from "@/lib/api/mode";

/** A student without a usable email asks their school for a new password (spec section 10.1). Answers with a problem to show, or null once passed on. */
export const usePasswordHelp: () => (username: string, school: string) => Promise<string | null> = API_MODE ? useApiSource : useDemoSource;

function useDemoSource() {
  return async (username: string, school: string) => {
    askForPasswordHelp(username, school);
    return null;
  };
}

function useApiSource() {
  return async (username: string, school: string) => {
    try {
      await unwrap(api.POST("/v1/auth/password-help", { body: { username, school: school || null } }));
      return null;
    } catch (e) {
      return e instanceof ApiError ? (e.fieldErrors().username ?? e.message) : "Something went wrong. Try again.";
    }
  };
}
