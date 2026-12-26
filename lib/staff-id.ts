/** Staff IDs the platform generates: school short name, STF, then a number, with hyphens no spaces and in capitals however the short name is written (e.g. KATON-STF-014). */
export function staffIdStem(shortName?: string) {
  return (shortName ?? "STF").replace(/\s+/g, "").toUpperCase() || "STF";
}

export function generatedStaffId(shortName: string | undefined, n: number) {
  return `${staffIdStem(shortName)}-STF-${String(n).padStart(3, "0")}`;
}

/** Next number after the highest generated ID already used, including older slash-separated IDs. */
export function nextStaffSeq(staffNumbers: string[], shortName?: string) {
  const stem = staffIdStem(shortName);
  const rawStem = (shortName ?? "STF").trim().toUpperCase();
  let highest = 0;
  for (const raw of staffNumbers) {
    const n = raw.trim().toUpperCase();
    for (const prefix of [`${stem}-STF-`, `${stem}/STF/`, `${rawStem}/STF/`]) {
      const tail = n.startsWith(prefix) ? n.slice(prefix.length) : "";
      if (/^\d+$/.test(tail)) highest = Math.max(highest, Number(tail));
    }
  }
  return highest + 1;
}
