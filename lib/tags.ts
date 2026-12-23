/** "ICT, Mathematics" → ["ICT", "Mathematics"]: empty pieces and repeats (any case) dropped. */
export function splitTags(value: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of value.split(",")) {
    const tag = piece.trim().replace(/\s+/g, " ");
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}
