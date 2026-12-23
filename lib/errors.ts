/**
 * What people see when something fails. The server already words its errors
 * for people (cpback ApiErrors); this keeps the rest out of sight too: the
 * browser's own network and parsing errors, and bugs in the code ("Cannot
 * read properties of undefined"). Errors this app throws on purpose, worded
 * for people (the demo's checks, import problems), still show as written.
 */

export const CONNECTION_PROBLEM = "Can't reach Katon360 Classroom. Check your connection and try again.";
export const SOMETHING_WENT_WRONG = "Something went wrong. Try again.";

/** The browser's wording when a request never got an answer. */
const NETWORK = /failed to fetch|networkerror|network error|load failed|network request failed|the internet connection appears to be offline|err_(internet|network|connection)/i;

/** Wording only a developer understands. */
const TECHNICAL =
  /SQLSTATE|exception|stack trace|\bundefined\b|\bnull\b|is not a function|is not defined|is not iterable|cannot read prop|cannot set prop|unexpected token|unexpected end of|JSON\.parse|in JSON at position|is not valid JSON|syntax ?error|maximum call stack|out of memory|\bat [\w.$<>]+ \(|\.(?:tsx?|jsx?|php)\b|chunk(load)?error|loading chunk|hydrat|minified react error|webpack|turbopack|\bcors\b|\berr_[a-z_]+\b|no query results|::|\\[A-Z]/i;

/** Whether a message is fit to show as written. */
export function isReadable(message: string | null | undefined): message is string {
  const m = (message ?? "").trim();
  return m.length > 0 && m.length <= 400 && !NETWORK.test(m) && !TECHNICAL.test(m);
}

/**
 * The sentence to show for a failure. `fallback` names what didn't work
 * ("That couldn't be saved"); a lost connection says so instead.
 */
export function errorText(e: unknown, fallback: string = SOMETHING_WENT_WRONG): string {
  const message = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  if (NETWORK.test(message)) return CONNECTION_PROBLEM;
  // A bug in the code, whatever it says.
  if (e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) return fallback;
  return isReadable(message) ? message.trim() : fallback;
}
