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
import { COUNTRY_ADMIN_ROLE } from "@/lib/country-scope";
import { phoneProblem } from "@/lib/phone";
import { useStore } from "@/lib/store";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";

const schema = z.object({
  ...namePartsSchema,
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  phone: z.string().trim().superRefine((v, ctx) => {
    const message = v && phoneProblem(v);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
  roleId: z.string().min(1, "Choose a role"),
  schoolId: z.string(),
  /** Country administrators only (spec section 9.2). */
  countryId: z.string(),
  status: z.enum(["active", "invited", "disabled"]),
});
/** Students may have no email: they start with a sign-in slip (spec section 10.1). */
const STUDENT_ROLE = "role_student";
/** What the form gives back: the name parts tidied, and the full name they make. */
export type UserValues = z.infer<typeof schema> & { name: string };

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
  submitLabel = "Save user",
}: {
  initial?: Partial<User>;
  onSubmit: (v: UserValues) => void;
  onCancel?: () => void;
  lockSchoolId?: string;
  allowedRoleIds?: string[];
  /** Limits the schools offered, e.g. to a country administrator's own country. */
  allowedSchoolIds?: string[];
  submitLabel?: string;
}) {
  const roles = useStore((s) => s.roles);
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const taken = useMemo(() => new Set(users.flatMap((u) => (u.id !== initial?.id && u.email ? [u.email.toLowerCase()] : []))), [users, initial?.id]);
  const available = roles.filter((r) => !allowedRoleIds || allowedRoleIds.includes(r.id));
  const scopeOf = (roleId: string) => roles.find((r) => r.id === roleId)?.scope;

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(
      schema
        .refine((v) => !!v.email || v.roleId === STUDENT_ROLE, { message: "Enter a valid email", path: ["email"] })
        .refine((v) => !taken.has(v.email.toLowerCase()), { message: "A user with this email already exists", path: ["email"] })
        .refine((v) => scopeOf(v.roleId) !== "school" || !!v.schoolId, { message: "This role belongs to a school — choose the school", path: ["schoolId"] })
        .refine((v) => v.roleId !== COUNTRY_ADMIN_ROLE || !!v.countryId, { message: "Choose the country they look after", path: ["countryId"] }),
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
  const school = schools.find((s) => s.id === form.watch("schoolId"));
  const countryId = school ? countryIdOf(school) : form.watch("countryId") || undefined;
  const needsSchool = scopeOf(roleId) === "school";

  return (
    <form onSubmit={form.handleSubmit((v) => onSubmit({ ...v, ...nameFields(v) }))} className="grid gap-4 sm:grid-cols-2" noValidate>
      <NameFields
        id="u-name"
        className="sm:col-span-2"
        bind={(part) => form.register(NAME_KEYS[part])}
        errors={{ first: e.firstName?.message, middle: e.middleName?.message, last: e.lastName?.message }}
      />
      <Field label="Email" htmlFor="u-email" error={e.email?.message} required={roleId !== STUDENT_ROLE} hint={roleId === STUDENT_ROLE ? "Optional for students" : undefined}>
        <Input id="u-email" type="email" {...form.register("email")} />
      </Field>
      <Field label="Phone" htmlFor="u-phone" error={e.phone?.message}>
        <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="u-phone" countryId={countryId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
      </Field>
      <Field label="Role" error={e.roleId?.message} required hint="A user has one role. Change it here or under Access Control → Role Assignments." className="sm:col-span-2">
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
                    <span className="block text-xs text-muted-foreground">{r.scope === "platform" ? (r.id === COUNTRY_ADMIN_ROLE ? "One country" : "Platform-wide") : "School"}</span>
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
                options={schools.filter((s) => s.status !== "archived" && (!allowedSchoolIds || allowedSchoolIds.includes(s.id))).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ value: s.id, label: s.name }))}
              />
            )}
          />
        </Field>
      )}
      {roleId === COUNTRY_ADMIN_ROLE && (
        <Field label="Country" error={e.countryId?.message} required hint="They can only see and manage this country's schools.">
          <Controller control={form.control} name="countryId" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} placeholder="Select country" options={COUNTRY_OPTIONS} aria-label="Country" />} />
        </Field>
      )}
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
      <div className="flex justify-end gap-2 sm:col-span-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
