/** The dates of a Vacation Classes batch (spec section 49.1.7): what is wrong with them, and what they mean for registration. Days are YYYY-MM-DD. */

export interface BatchDates {
  name: string;
  startDate: string;
  endDate: string;
  opens: string;
  closes: string;
}

/** What stops these dates from being saved, or null. The server refuses the same. `others` are the workspace's other batches. */
export function batchProblem(d: BatchDates, others: { name: string; startDate: string; endDate: string }[]): string | null {
  if (!d.name.trim()) return "Give the batch a name.";
  if (!d.startDate || !d.endDate) return "Set the start and end dates.";
  if (d.endDate < d.startDate) return "The batch must end after it starts.";
  if (d.opens && d.closes && d.closes < d.opens) return "Registration must close after it opens.";
  if (d.closes && d.closes > d.endDate) return "Registration should close before the batch ends.";
  const clash = others.find((b) => b.startDate <= d.endDate && d.startDate <= b.endDate);
  return clash ? `These dates overlap ${clash.name}.` : null;
}

/** Whether these dates let students register at `now`. The closing day itself still counts. */
export function registrationOn(d: Pick<BatchDates, "opens" | "closes">, now: number): "open" | "later" | "over" {
  if (now < Date.parse(`${d.opens}T00:00:00`)) return "later";
  return now > Date.parse(`${d.closes}T23:59:59`) ? "over" : "open";
}
