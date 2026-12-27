"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usesApi } from "@/lib/api/mode";
import { useStore } from "@/lib/store";
import { countryOf } from "@/lib/data/geography";
import { SCHOOL_ADMIN_ROLE, schoolCodeNames, signsInWithSchoolCode } from "@/lib/usernames";
import type { ID } from "@/lib/types";

/** Every name a person can sign in with (spec section 10.1). */
export function SignInNames({ person, ...rest }: { userId: ID; title?: string; className?: string; /** What the server knows of them, for pages that run on it. */ person?: PersonNames }) {
  return usesApi("school") && person ? <NamesCard title={rest.title} className={rest.className} rows={namesOf(person)} /> : <DemoSignInNames {...rest} />;
}

export interface PersonNames {
  username: string;
  email?: string;
  staffNumber?: string;
  /** A student's, where the school's country has them: undefined when there's none to show, null while it isn't issued. */
  schoolUsername?: string | null;
}

const namesOf = (p: PersonNames): NameRowProps[] => [
  { label: "Platform username", value: p.username, hint: "Permanent · used by connected products" },
  ...(p.email ? [{ label: "Email", value: p.email }] : []),
  ...(p.schoolUsername !== undefined ? [{ label: "School username", value: p.schoolUsername ?? undefined, hint: p.schoolUsername ? "WAEC prefix" : "Issued once the school's WAEC code is added" }] : []),
  ...(p.staffNumber ? [{ label: "Staff ID", value: p.staffNumber }] : []),
];

function DemoSignInNames({ userId, title = "Sign-in names", className }: { userId: ID; title?: string; className?: string }) {
  const user = useStore((s) => s.users.find((u) => u.id === userId));
  const students = useStore((s) => s.students);
  const teachers = useStore((s) => s.teachers);
  const schools = useStore((s) => s.schools);
  if (!user) return null;
  const schoolName = (id: ID) => schools.find((x) => x.id === id)?.shortName ?? "";
  // School administrators sign in only with their school's codes (spec section 10.1).
  const home = schools.find((x) => x.id === user.schoolId);
  if (signsInWithSchoolCode(user, schools) && home)
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{`School administrators sign in with the school's official code (${schoolCodeNames(home)}), with their own password.`}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y text-sm">
          {countryOf(home).waec && <NameRow label="WAEC code" hint={home.name} value={home.waecCode || undefined} />}
          <NameRow label={countryOf(home).schoolCodeLabel} hint={home.name} value={home.emisCode || undefined} />
        </CardContent>
      </Card>
    );
  // School administrators get no generated sign-in number.
  const isSchoolAdmin = user.roleId === SCHOOL_ADMIN_ROLE && home?.kind !== "vacation";
  const rows: NameRowProps[] = [
    ...(isSchoolAdmin ? [] : [{ label: "Platform username", value: user.username, hint: "Permanent · used by connected products" }]),
    // Students may have no email; everyone else is invited by one.
    ...(user.email ? [{ label: "Email", value: user.email }] : []),
    ...students
      .filter((st) => st.userId === userId && schools.some((x) => x.id === st.schoolId && x.kind !== "vacation" && countryOf(x).waec))
      .map((st) => ({ label: "School username", value: st.schoolUsername, hint: st.schoolUsername ? `${schoolName(st.schoolId)} · WAEC prefix` : `${schoolName(st.schoolId)} · issued once the school's WAEC code is added` })),
    ...teachers.filter((t) => t.userId === userId).map((t) => ({ label: "Staff ID", value: t.staffNumber, hint: schoolName(t.schoolId) })),
  ];
  return <NamesCard title={title} className={className} rows={rows} note={isSchoolAdmin ? "Until your school's official code is added, sign in with your email. After that, sign in with the school code." : undefined} />;
}

interface NameRowProps {
  label: string;
  value?: string;
  hint?: string;
}

function NamesCard({ title = "Sign-in names", className, rows, note }: { title?: string; className?: string; rows: NameRowProps[]; note?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Any of these works on the sign-in page, with the same password.</CardDescription>
      </CardHeader>
      <CardContent className="divide-y text-sm">
        {note && <p className="py-2 text-xs text-amber-700 dark:text-amber-400">{note}</p>}
        {rows.map((r, i) => (
          <NameRow key={i} {...r} />
        ))}
      </CardContent>
    </Card>
  );
}

function NameRow({ label, value, hint }: NameRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-muted-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {value ? (
        <button
          type="button"
          className="flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 tabular-nums text-xs hover:bg-muted"
          title="Copy"
          onClick={() => {
            void navigator.clipboard?.writeText(value);
            toast.success(`${label} copied`);
          }}
        >
          <span className="truncate">{value}</span>
          <Copy className="size-3 shrink-0 opacity-60" />
        </button>
      ) : (
        <span className="text-xs text-muted-foreground">Not added yet</span>
      )}
    </div>
  );
}
