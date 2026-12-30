import { apiUrlFor } from "@/lib/api/mode";

/**
 * The first request (GET me/start) sent by a small script in the page itself,
 * so its answer is on the way while the app's code still downloads. useMe
 * (lib/api/identity.ts) picks the answer up; if there is none, it asks itself.
 */

type Early = { katonStart?: Promise<Response>; katonVacation?: Record<string, Promise<Response> | undefined> };

/** Pages anyone can read without an account don't wait for it. */
const PUBLIC_PAGES = "^/(privacy|terms|check)(/|$)";

/**
 * On the public Vacation Classes pages: the countries, then the classes of the
 * one the page will most likely open on (the same order of wishes as
 * useServerVacationCountry). A wrong guess costs nothing: the page asks itself.
 */
const VACATION = [
  `if(/^\\/vacation(\\/|$)/.test(location.pathname)){`,
  `var kept=window.katonVacation={};kept["countries"]=g("vacation/countries");`,
  // A copy is read: the page reads the answer itself.
  `kept["countries"].then(function(r){return r.ok?r.clone().json():null}).then(function(b){if(!b)return;`,
  `var codes=b.data.map(function(c){return c.code.toUpperCase()});`,
  `var stored=null;try{stored=localStorage.getItem("vacation-country")}catch(e){}`,
  `var wishes=[new URLSearchParams(location.search).get("country"),stored,b.meta&&b.meta.detected_country,codes.length===1?codes[0]:null];`,
  `for(var i=0;i<wishes.length;i++){var code=wishes[i]&&wishes[i].toUpperCase();`,
  `if(code&&codes.indexOf(code)>-1){kept["catalogue "+code]=g("vacation/catalogue?country="+encodeURIComponent(code));return}}`,
  `}).catch(function(){})}`,
].join("");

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
  return `(function(){try{if(new RegExp(${json(PUBLIC_PAGES)}).test(location.pathname))return;var u=${json(hosts)}[location.hostname.toLowerCase()]||${json(apiUrlFor(undefined, main, byHost))};var g=function(q){var p=fetch(u+"/api/v1/"+q,{credentials:"include",headers:{Accept:"application/json"}});p.catch(function(){});return p};window.katonStart=g("me/start");${VACATION}}catch(e){}})()`;
}

/** The early answer, once: later reads of the account ask the server again. */
export function takeEarlyStart(): Promise<Response> | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Early;
  const answer = w.katonStart ?? null;
  delete w.katonStart;
  return answer;
}

/** An early answer about Vacation Classes, once; null when it wasn't asked for or didn't work, and then the page asks itself. */
export async function takeEarlyVacation<T>(what: string): Promise<T | null> {
  if (typeof window === "undefined") return null;
  const kept = (window as unknown as Early).katonVacation;
  const asked = kept?.[what];
  if (!asked) return null;
  delete kept![what];
  try {
    const res = await asked;
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
