"use client";

import { CheckCircle2, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * A bundle on the Vacation Classes registration (spec section 49.1.4). It is
 * tinted, with a solid band and a bundle icon, so bundles stand apart from
 * class cards and subject rows; the chosen one is marked Selected.
 */
export function BundleCard({
  name,
  featured,
  subjects,
  price,
  extra,
  overlap,
  selected,
  disabled,
  onSelect,
}: {
  name: string;
  featured: boolean;
  subjects: string[];
  price: string;
  /** "+ compulsory …: GHS …" when compulsory subjects come on top. */
  extra?: string | null;
  /** How many of its subjects the student has already paid for. */
  overlap: number;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xl border-2 text-left shadow-sm transition-colors disabled:opacity-50",
        selected ? "border-primary bg-primary/15 ring-2 ring-primary/40" : "border-primary/30 bg-primary/[0.07] hover:border-primary hover:bg-primary/10",
      )}
    >
      <span className={cn("h-1.5 w-full", featured ? "bg-amber-500" : "bg-primary")} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Package className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">{name}</p>
            <p className="text-xs text-muted-foreground">
              <span>Bundle</span> · {subjects.length} <span>subjects</span>
            </p>
          </div>
          {featured && <Badge className="bg-amber-500 text-white">Popular</Badge>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {subjects.map((s) => (
            <span key={s} className="rounded-full border bg-background px-2 py-0.5 text-xs">
              {s}
            </span>
          ))}
        </div>
        <div className="mt-auto">
          <p className="text-2xl font-bold text-primary tabular-nums">{price}</p>
          {extra && <p className="text-xs text-muted-foreground">{extra}</p>}
          {overlap > 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">You already paid for {overlap} of these subjects</p>}
        </div>
        <p className={cn("flex items-center gap-1.5 text-sm font-medium", selected ? "text-primary" : "text-primary/80")}>
          {selected ? (
            <>
              <CheckCircle2 className="size-4" /> Selected
            </>
          ) : (
            "Choose this bundle"
          )}
        </p>
      </div>
    </button>
  );
}
