"use client";

import { SchoolLogo } from "@/components/common/user-avatar";
import { useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, School } from "@/lib/types";
import { cn } from "@/lib/utils";

type LetterheadSchool = Pick<School, "name" | "logoColor" | "logoUrl" | "address" | "phone" | "email" | "website">;

/**
 * The school's letterhead on printed documents (spec section 5.3): its logo
 * (or initials badge), name and contact details.
 */
export function Letterhead({ school, title, className }: { school: LetterheadSchool; title?: string; className?: string }) {
  const contact = [school.address, school.phone, school.email, school.website].filter(Boolean).join(" · ");
  return (
    <div className={cn("flex items-center gap-3 border-b border-slate-300 pb-3 text-slate-900", className)}>
      <SchoolLogo name={school.name} color={school.logoColor} src={school.logoUrl} size="lg" className="print:size-16" />
      <div className="min-w-0 flex-1">
        <p className="font-serif text-lg leading-tight font-bold break-words" data-no-translate>
          {school.name}
        </p>
        {contact && (
          <p className="text-xs text-slate-600" data-no-translate>
            {contact}
          </p>
        )}
        {title && <p className="mt-1 text-xs font-semibold tracking-wide text-slate-700 uppercase">{title}</p>}
      </div>
    </div>
  );
}

/** The school a document is printed for: the one being worked in, or (in the demo) any school by id. */
export function usePrintSchool(schoolId?: ID | null): LetterheadSchool | null {
  const { school } = useTenant();
  const byId = useStore((s) => (schoolId ? s.schools.find((x) => x.id === schoolId) : undefined));
  if (!schoolId || school?.id === schoolId) return school;
  return byId ?? null;
}

/** At the top of every page printed from the browser, inside a school (hidden on screen). */
export function PrintLetterhead() {
  const school = usePrintSchool();
  if (!school) return null;
  return <Letterhead school={school} className="mb-4 hidden print:flex" />;
}
