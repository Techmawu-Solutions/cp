"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/common/user-avatar";

export type PublicTeacher = { id: string; name: string; photoUrl?: string; color: string; specialization?: string | null; subjects: string[] };

/** "Meet your teachers" on the public Vacation Classes page (spec section 49.1.5). No contact details. */
export function VacationTeachers({ teachers }: { teachers: PublicTeacher[] }) {
  if (teachers.length === 0) return null;
  return (
    <section id="teachers" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-14">
      <h2 className="text-2xl font-bold">Meet your teachers</h2>
      <p className="mt-1 text-muted-foreground">Experienced teachers from schools across the country lead the live classes.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {teachers.map((t) => (
          <Card key={t.id} className="flex-row items-start gap-4 p-4">
            <UserAvatar name={t.name} src={t.photoUrl} color={t.color} size="xl" className="size-16 text-xl" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words" data-no-translate>
                {t.name}
              </p>
              {t.specialization && (
                <p className="text-sm break-words text-muted-foreground" data-no-translate>
                  {t.specialization}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {t.subjects.map((s) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
