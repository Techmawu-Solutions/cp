"use client";

import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { nameFields, namePartsOf, namePartsSchema } from "@/lib/names";
import { PhoneInput } from "@/components/forms/phone-input";
import { COUNTRY_OPTIONS, countryIdOf } from "@/lib/data/geography";
import { phoneProblem } from "@/lib/phone";
import { useStore } from "@/lib/store";
import { roleWorkspaceProblem } from "@/lib/permissions";
import type { Role, User } from "@/lib/types";
import { cn } from "@/lib/utils";

const schema = z.object({
  ...namePartsSchema,
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  phone: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const message = v && phoneProblem(v);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
  roleId: z.string().min(1, "Choose a role"),
  schoolId: z.string(),
  /** Country administrators only (spec section 9.2). */
  countryId: z.string(),
  status: z.enum(["active", "invited", "disabled"]),
});
/** What the form gives back: the name parts tidied, and the full name they make. */
export type UserValues = z.infer<typeof schema> & { name: string };

/** The roles, schools and countries to offer, when they come from the server rather than the demo store. */
export interface UserFormOptions {
  roles: Pick<Role, "id" | "key" | "name" | "scope">[];
  schools: { id: string; name: string }[];
  countries: { value: string; label: string }[];
}

/**
 * UserForm (spec section 57). Each user has exactly one role (spec section 9). School-scoped
 * roles require a school; platform roles have none.
 */
export function UserForm({
  initial,
  onSubmit,
  onCancel,
  lockSchoolId,
  allowedRoleIds,
  allowedSchoolIds,
  options,
  hideStatus,
  submitLabel = "Save user",
}: {
  initial?: Partial<User>;
  /** May answer with the server's messages for fields, which then show under them. */
  onSubmit: (v: UserValues) => void | Promise<Partial<Record<keyof UserValues, string>> | void>;
  onCancel?: () => void;
  lockSchoolId?: string;
  allowedRoleIds?: string[];
  /** Limits the schools offered, e.g. to a country administrator's own country. */
  allowedSchoolIds?: string[];
  submitLabel?: string;
  options?: UserFormOptions;
  /** Enabling and disabling happen elsewhere (the server's user pages). */
  hideStatus?: boolean;
}) {
  const storeRoles = useStore((s) => s.roles);
  const storeSchools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const roles = options?.roles ?? storeRoles;
  const schoolOptions = options?.schools ?? storeSchools.filter((s) => s.status !== "archived");
  // The server checks emails itself; the demo checks its own accounts.
  const taken = useMemo(() => (options ? new Set<string>() : new Set(users.flatMap((u) => (u.id !== initial?.id && u.email ? [u.email.toLowerCase()] : [])))), [options, users, initial?.id]);
  const available = roles.filter((r) => !allowedRoleIds || allowedRoleIds.includes(r.id));
  const scopeOf = (roleId: string) => roles.find((r) => r.id === roleId)?.scope;
  const keyOf = (roleId: string) => roles.find((r) => r.id === roleId)?.key;
  // A school's kind, where it's known: the server checks the role against it either way.
  const kindOf = (schoolId: string) => (schoolOptions as { id: string; kind?: "school" | "vacation" }[]).find((s) => s.id === schoolId)?.kind ?? storeSchools.find((s) => s.id === schoolId)?.kind;

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(
      schema
        .refine((v) => !!v.email || keyOf(v.roleId) === "student", { message: "Enter a valid email", path: ["email"] })
        .refine((v) => !taken.has(v.email.toLowerCase()), { message: "A user with this email already exists", path: ["email"] })
        .refine((v) => scopeOf(v.roleId) !== "school" || !!v.schoolId, { message: "This role belongs to a school — choose the school", path: ["schoolId"] })
        .refine((v) => keyOf(v.roleId) !== "country_admin" || !!v.countryId, { message: "Choose the country they look after", path: ["countryId"] })
        .superRefine((v, ctx) => {
          const problem = roleWorkspaceProblem(keyOf(v.roleId), kindOf(v.schoolId));
          if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["roleId"] });
        }),
    ),
    defaultValues: {
      ...(initial?.name ? namePartsOf({ ...initial, name: initial.name }) : { firstName: "", middleName: "", lastName: "" }),
      email: initial?.email ?? "",
      phone: initial?.phone ?? "",
      roleId: initial?.roleId ?? "",
      schoolId: lockSchoolId ?? initial?.schoolId ?? "",
      countryId: initial?.countryId ?? "",
      status: initial?.status ?? "invited",
    },
  });
  const e = form.formState.errors;
  const roleId = form.watch("roleId");
  // The dialling code follows the user's school, where they have one.
  const school = storeSchools.find((s) => s.id === form.watch("schoolId"));
  const countryId = school ? countryIdOf(school) : form.watch("countryId") || undefined;
  const needsSchool = scopeOf(roleId) === "school";
  const isStudent = keyOf(roleId) === "student";

  return (
    <form
      onSubmit={form.handleSubmit(async (v) => {
        const problems = await onSubmit({ ...v, ...nameFields(v) });
        for (const [field, message] of Object.entries(problems ?? {})) if (field !== "name" && message) form.setError(field as keyof z.infer<typeof schema>, { message });
      })}
      className="grid gap-4 sm:grid-cols-2"
      noValidate
    >
      <NameFields id="u-name" className="sm:col-span-2" bind={(part) => form.register(NAME_KEYS[part])} errors={{ first: e.firstName?.message, middle: e.middleName?.message, last: e.lastName?.message }} />
      <Field label="Email" htmlFor="u-email" error={e.email?.message} required={!isStudent} hint={isStudent ? "Optional for students" : undefined}>
        <Input id="u-email" type="email" {...form.register("email")} />
      </Field>
      <Field label="Phone" htmlFor="u-phone" error={e.phone?.message}>
        <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="u-phone" countryId={countryId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
      </Field>
      <Field label="Role" error={e.roleId?.message} required hint={available.length > 1 ? "A user has one role. Change it here or under Access Control → Role Assignments." : undefined} className="sm:col-span-2">
        <Controller
          control={form.control}
          name="roleId"
          render={({ field }) => (
            <RadioGroup
              value={field.value}
              onValueChange={(v) => {
                field.onChange(String(v));
                if (scopeOf(String(v)) === "platform" && !lockSchoolId) form.setValue("schoolId", "");
              }}
              className="grid gap-2 sm:grid-cols-2"
            >
              {available.map((r) => (
                <label key={r.id} className={cn("flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm", field.value === r.id && "border-primary bg-accent/50")}>
                  <RadioGroupItem value={r.id} className="mt-0.5" />
                  <span>
                    {r.name}
                    <span className="block text-xs text-muted-foreground">{r.scope === "platform" ? (r.key === "country_admin" ? "One country" : "Platform-wide") : "School"}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
        />
      </Field>
      {!lockSchoolId && needsSchool && (
        <Field label="School" error={e.schoolId?.message} required>
          <Controller
            control={form.control}
            name="schoolId"
            render={({ field }) => (
              <AppSelect
                value={field.value}
                onChange={field.onChange}
                placeholder="Select school"
                options={schoolOptions
                  .filter((s) => !allowedSchoolIds || allowedSchoolIds.includes(s.id))
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((s) => ({ value: s.id, label: s.name }))}
              />
            )}
          />
        </Field>
      )}
      {keyOf(roleId) === "country_admin" && (
        <Field label="Country" error={e.countryId?.message} required hint="They can only see and manage this country's schools.">
          <Controller control={form.control} name="countryId" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} placeholder="Select country" options={options?.countries ?? COUNTRY_OPTIONS} aria-label="Country" />} />
        </Field>
      )}
      {!hideStatus && (
        <Field label="Status">
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <AppSelect
                value={field.value}
                onChange={(v) => field.onChange(v)}
                options={[
                  { value: "invited", label: "Invited" },
                  { value: "active", label: "Active" },
                  { value: "disabled", label: "Disabled" },
                ]}
              />
            )}
          />
        </Field>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
