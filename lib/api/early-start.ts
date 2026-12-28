import { apiUrlFor } from "@/lib/api/mode";

/**
 * The first request (GET me/start) sent by a small script in the page itself,
 * so its answer is on the way while the app's code still downloads. useMe
 * (lib/api/identity.ts) picks the answer up; if there is none, it asks itself.
 */

type Early = { katonStart?: Promise<Response> };

/** Pages anyone can read without an account don't wait for it. */
const PUBLIC_PAGES = "^/(privacy|terms|check)(/|$)";

/** The script, for the root layout. It picks the server for the address in use, as API_URL does. */
export function earlyStartScript(main: string | undefined, byHost: string | undefined): string {
  const hosts = Object.fromEntries(
    (byHost ?? "")
      .split(",")
      .map((pair) => pair.split("=")[0]!.trim().toLowerCase())
      .filter(Boolean)
      .map((host) => [host, apiUrlFor(host, main, byHost)]),
  );
  // "<" is escaped so that no address could ever close the script.
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  return `(function(){try{if(new RegExp(${json(PUBLIC_PAGES)}).test(location.pathname))return;var u=${json(hosts)}[location.hostname.toLowerCase()]||${json(apiUrlFor(undefined, main, byHost))};var p=fetch(u+"/api/v1/me/start",{credentials:"include",headers:{Accept:"application/json"}});p.catch(function(){});window.katonStart=p}catch(e){}})()`;
}

/** The early answer, once: later reads of the account ask the server again. */
export function takeEarlyStart(): Promise<Response> | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Early;
  const answer = w.katonStart ?? null;
  delete w.katonStart;
  return answer;
}
