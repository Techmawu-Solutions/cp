"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { CATEGORY_LABEL, SCHOOL_CATEGORIES, sortCategories } from "@/lib/school-meta";
import type { SchoolType } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The categories a school runs. Many run more than one, such as Basic and JHS (spec section 5). When locked, only this school's categories are shown. */
export function CategoryPicker({ value, onChange, disabled }: { value: SchoolType[]; onChange: (categories: SchoolType[]) => void; disabled?: boolean }) {
  const shown = disabled ? sortCategories(value) : SCHOOL_CATEGORIES;
  return (
    <div role="group" aria-label="Categories" className="grid gap-2 sm:grid-cols-2">
      {shown.map((c) => {
        const on = value.includes(c);
        return (
          <label key={c} className={cn("flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm", disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer", on && "border-primary bg-accent/50")}>
            <Checkbox checked={on} disabled={disabled} onCheckedChange={(checked) => onChange(sortCategories(checked ? [...value, c] : value.filter((x) => x !== c)))} />
            {CATEGORY_LABEL[c]}
          </label>
        );
      })}
    </div>
  );
}
