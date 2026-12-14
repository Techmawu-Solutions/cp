"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { schoolCodeFields, waecNeed, type TakenCodes } from "@/lib/school-codes";
import { phoneProblem, redial } from "@/lib/phone";
import { CategoryPicker } from "@/components/forms/category-picker";
import { PhoneInput } from "@/components/forms/phone-input";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, countryById, countryIdOf, districtsOf, regionsOf, labelWord } from "@/lib/data/geography";
import { OWNERSHIP_LABEL, SCHOOL_CATEGORIES, SCHOOL_OWNERSHIPS, SHORT_NAME_MAX } from "@/lib/school-meta";
import type { School } from "@/lib/types";

export const schoolSchema = z.object({
  name: z.string().trim().min(3, "Enter the school's full name"),
  shortName: z.string().trim().min(2, `2–${SHORT_NAME_MAX} characters`).max(SHORT_NAME_MAX, `2–${SHORT_NAME_MAX} characters`),
  categories: z.array(z.enum(SCHOOL_CATEGORIES)).min(1, "Choose at least one category"),
  ownership: z.enum(SCHOOL_OWNERSHIPS, "Select public or private"),
  // Checked by schoolCodeFields, since each country has its own codes.
  waecCode: z.string(),
  emisCode: z.string(),
  countryId: z.string().min(1, "Select a country"),
  regionId: z.string().min(1, "Select a region"),
  districtId: z.string().min(1, "Select a district"),
  address: z.string().trim().min(3, "Enter the postal or physical address"),
  phone: z.string().trim().superRefine((v, ctx) => {
    const message = phoneProblem(v);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
  email: z.string().trim().email("Enter a valid email"),
  website: z.union([z.literal(""), z.string().trim().url("Enter a full URL, e.g. https://school.edu.gh")]),
});

export type SchoolValues = z.infer<typeof schoolSchema>;

/**
 * SchoolForm (spec section 57). `takenCodes` enforces platform-wide school code
 * uniqueness, which the backend will also enforce.
 */
export function SchoolForm({
  initial,
  onSubmit,
  submitLabel = "Save",
  takenCodes,
  onCancel,
  validateOnMount,
}: {
  initial?: Partial<School>;
  onSubmit: (v: SchoolValues) => void;
  submitLabel?: string;
  takenCodes: TakenCodes;
  onCancel?: () => void;
  /** Highlight missing/invalid fields immediately (profile completion prompt). */
  validateOnMount?: boolean;
}) {
  const form = useForm<SchoolValues>({
    resolver: (values, context, options) => zodResolver(schoolSchema.extend(schoolCodeFields(values.countryId, values.categories, takenCodes)))(values, context, options),
    defaultValues: {
      name: initial?.name ?? "",
      shortName: initial?.shortName ?? "",
      categories: initial?.categories ?? [],
      ownership: initial?.ownership as SchoolValues["ownership"],
      waecCode: initial?.waecCode ?? "",
      emisCode: initial?.emisCode ?? "",
      countryId: initial ? countryIdOf({ countryId: initial.countryId, regionId: initial.regionId ?? "" }) : DEFAULT_COUNTRY,
      regionId: initial?.regionId ?? "",
      districtId: initial?.districtId ?? "",
      address: initial?.address ?? "",
      phone: initial?.phone ?? "",
      email: initial?.email ?? "",
      website: initial?.website ?? "",
    },
  });
  const e = form.formState.errors;
  const regionId = form.watch("regionId");
  // Regions and districts are named the way the country names them (State / LGA in Nigeria).
  const country = countryById(form.watch("countryId"));
  const waec = country ? waecNeed(country, form.watch("categories")) : "none";
  const regionLabel = country?.regionLabel ?? "Region";
  const districtLabel = country?.districtLabel ?? "District";
  const { trigger } = form;
  useEffect(() => {
    if (validateOnMount) trigger();
  }, [validateOnMount, trigger]);

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Country" error={e.countryId?.message} required className="sm:col-span-2">
        <Controller
          control={form.control}
          name="countryId"
          render={({ field }) => (
            <AppSelect
              value={field.value}
              onChange={(v) => {
                form.setValue("phone", redial(form.getValues("phone"), field.value, v));
                field.onChange(v);
                form.setValue("regionId", "");
                form.setValue("districtId", "");
                // A code belongs to one country's scheme.
                form.setValue("waecCode", "");
                form.setValue("emisCode", "");
              }}
              options={COUNTRY_OPTIONS}
            />
          )}
        />
      </Field>
      <Field label={regionLabel} error={e.regionId?.message} required>
        <Controller
          control={form.control}
          name="regionId"
          render={({ field }) => (
            <AppSelect
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                form.setValue("districtId", "");
              }}
              options={regionsOf(country?.id ?? DEFAULT_COUNTRY).map((r) => ({ value: r.id, label: r.name }))}
              placeholder={`Select ${labelWord(regionLabel)}`}
            />
          )}
        />
      </Field>
      <Field label={districtLabel} error={e.districtId?.message} required>
        <Controller
          control={form.control}
          name="districtId"
          render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={districtsOf(regionId).map((d) => ({ value: d.id, label: d.name }))} placeholder={regionId ? `Select ${labelWord(districtLabel)}` : `Select a ${labelWord(regionLabel)} first`} disabled={!regionId} />}
        />
      </Field>
      <Field label="Address" htmlFor="address" error={e.address?.message} required className="sm:col-span-2">
        <Input id="address" {...form.register("address")} aria-invalid={!!e.address} />
      </Field>
      <Field label="School name" htmlFor="name" error={e.name?.message} required className="sm:col-span-2">
        <Input id="name" {...form.register("name")} aria-invalid={!!e.name} />
      </Field>
      <Field label="Short name" htmlFor="shortName" error={e.shortName?.message} required>
        <Input id="shortName" maxLength={SHORT_NAME_MAX} {...form.register("shortName")} aria-invalid={!!e.shortName} />
      </Field>
      <Field label="School type" error={e.ownership?.message} required>
        <Controller control={form.control} name="ownership" render={({ field }) => <AppSelect value={field.value ?? ""} onChange={field.onChange} options={SCHOOL_OWNERSHIPS.map((t) => ({ value: t, label: OWNERSHIP_LABEL[t] }))} placeholder="Public or private" />} />
      </Field>
      <Field label="Categories" error={e.categories?.message} required className="sm:col-span-2" hint="Tick every level the school runs">
        <Controller control={form.control} name="categories" render={({ field }) => <CategoryPicker value={field.value} onChange={field.onChange} />} />
      </Field>
      <Field label={country?.schoolCodeLabel ?? "School code"} htmlFor="emis" error={e.emisCode?.message} required hint={country?.id === "gh" ? undefined : "The number the education ministry gave the school. The administrator signs in with it."}>
        <Input id="emis" {...form.register("emisCode")} aria-invalid={!!e.emisCode} />
      </Field>
      {waec !== "none" && (
        <Field label={waec === "required" ? "WAEC code" : "WAEC code (optional)"} htmlFor="waec" error={e.waecCode?.message} required={waec === "required"} hint={waec === "optional" ? "7 digits. Leave empty if the school doesn't present candidates for WAEC exams." : undefined}>
          <Input id="waec" inputMode="numeric" maxLength={7} {...form.register("waecCode")} aria-invalid={!!e.waecCode} />
        </Field>
      )}
      <Field label="Phone" htmlFor="phone" error={e.phone?.message} required>
        <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="phone" countryId={country?.id} value={field.value} onChange={field.onChange} onBlur={field.onBlur} invalid={!!e.phone} />} />
      </Field>
      <Field label="Email" htmlFor="email" error={e.email?.message} required>
        <Input id="email" type="email" {...form.register("email")} aria-invalid={!!e.email} />
      </Field>
      <Field label="Website" htmlFor="website" error={e.website?.message} className="sm:col-span-2">
        <Input id="website" placeholder="https://" {...form.register("website")} aria-invalid={!!e.website} />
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
