/**
 * "Not now" on the contacts prompt (spec section 22.3.1) lasts until the next
 * sign-in, or until the browser tab is closed: the prompt then comes back.
 */
const KEY = "contacts-prompt-later";

type Keep = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Keep | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // Storage is blocked: the prompt simply comes back sooner.
  }
};

export const contactsPutOff = (userId: string, store: Keep | null = tab()): boolean => store?.getItem(KEY) === userId;
export const putOffContacts = (userId: string, store: Keep | null = tab()): void => store?.setItem(KEY, userId);
export const askContactsAgain = (store: Keep | null = tab()): void => store?.removeItem(KEY);

/** A timed assessment is never interrupted. */
export const contactsMayInterrupt = (pathname: string): boolean => !/^\/student\/assessments\/[^/]+/.test(pathname);
