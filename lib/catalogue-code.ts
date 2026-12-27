/**
 * Short codes for the catalogue, made from the name (spec section 17.1):
 * "Robotics" is ROBO, "General Science" GSCI, "Religious and Moral Education"
 * RME. A made code is never one already in use: a number is added. The server
 * makes the same ones (cpback CatalogueCodes), so both change together.
 */
const SMALL_WORDS = new Set("A AN AND AS AT BY FOR FROM IN OF ON OR THE TO WITH DA DAS DE DES DO DOS DU E EM ET LA LE LES".split(" "));

export function catalogueCode(name: string, inUse: Iterable<string>): string {
  const taken = new Set([...inUse].map((c) => c.toUpperCase()));
  const all = name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const main = all.filter((w) => !SMALL_WORDS.has(w));
  const words = main.length ? main : all;
  const base = !words.length ? "CODE" : words.length === 1 ? words[0]!.slice(0, 4) : words.length === 2 ? words[0]![0]! + words[1]!.slice(0, 3) : words.slice(0, 5).map((w) => w[0]).join("");
  if (base.length > 1 && !taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** The rows of a file, with a code for each that left it out: one no entry or other row has. */
export function withCodes<R extends { code: string; name: string }>(rows: R[], inUse: string[]): R[] {
  const taken = [...inUse, ...rows.map((r) => (r.code ?? "").trim())];
  return rows.map((r) => {
    if (r.code?.trim() || !r.name?.trim()) return r;
    const code = catalogueCode(r.name, taken);
    taken.push(code);
    return { ...r, code };
  });
}
