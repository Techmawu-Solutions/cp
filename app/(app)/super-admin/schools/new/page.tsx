"use client";

import { joinName, namePartsSchema } from "@/lib/names";
import { NameFields } from "@/components/forms/name-fields";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, ChevronLeft, ChevronRight, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/common/page-header";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { RequirePermission } from "@/components/layout/app-shell";
import { CategoryPicker } from "@/components/forms/category-picker";
import { ExamNameField, examNameSchema } from "@/components/forms/exam-name-field";
import { asksExamName } from "@/lib/exam-number";
import { PhoneInput } from "@/components/forms/phone-input";
import { SmsNameField, smsNameSchema } from "@/components/forms/sms-name-field";
import { OWNERSHIP_LABEL, SCHOOL_CATEGORIES, SCHOOL_OWNERSHIPS, SHORT_NAME_MAX, categoriesLabel, parentAccessDefault } from "@/lib/school-meta";
import { phoneProblem, redial } from "@/lib/phone";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { onboardSchool, sessionNames } from "@/lib/actions";
import { isCalendarYearName, mixesStructures, structureFor, suggestYear, yearNameProblem } from "@/lib/academic-year";
import { schoolCodeFields, takenSchoolCodes, waecNeed, type TakenCodes } from "@/lib/school-codes";
import type { SchoolType } from "@/lib/types";
import { COUNTRY_OPTIONS, countryById, DEFAULT_COUNTRY, districtById, districtsOf, labelWord, regionById, regionsOf } from "@/lib/data/geography";
import { fmtDateLong } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { usesApi } from "@/lib/api/mode";
import { ApiError } from "@/lib/api/client";
import { formErrors, onboardSchool as onboardOnServer, useApiCountries } from "@/lib/api/schools";

/** On the server, the server checks that codes and the administrator's email are unique. */
const ON_SERVER = usesApi("schools");
const NOTHING_TAKEN = { waec: new Set<string>(), emis: new Set<string>(), emails: new Set<string>() };

const STEPS = ["Location", "School", "Codes", "Administrator", "Academic year", "Sessions", "Activate"] as const;

const fieldsSchema = z.object({
    name: z.string().trim().min(3, "Enter the school's full name"),
    shortName: z.string().trim().min(2, `2–${SHORT_NAME_MAX} characters`).max(SHORT_NAME_MAX, `2–${SHORT_NAME_MAX} characters`),
    categories: z.array(z.enum(SCHOOL_CATEGORIES)).min(1, "Choose at least one category"),
    ownership: z.enum(SCHOOL_OWNERSHIPS, "Select public or private"),
    parentAccess: z.boolean(),
    // Checked by schoolCodeFields, since each country has its own codes.
    waecCode: z.string(),
    emisCode: z.string(),
    countryId: z.string().min(1, "Select a country"),
    regionId: z.string().min(1, "Select a region"),
    districtId: z.string().min(1, "Select a district"),
    address: z.string().trim().min(3, "Enter the address"),
    phone: z.string().trim().superRefine((v, ctx) => {
      const message = phoneProblem(v);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    email: z.string().trim().email("Enter a valid email"),
    website: z.union([z.literal(""), z.string().url("Enter a full URL")]),
    examNumberName: examNameSchema,
    smsName: smsNameSchema,
    adminFirstName: namePartsSchema.firstName,
    adminMiddleName: namePartsSchema.middleName,
    adminLastName: namePartsSchema.lastName,
    adminEmail: z.string().trim().email("Enter a valid email"),
    adminPhone: z.string().trim().superRefine((v, ctx) => {
      const message = v && phoneProblem(v);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    yearName: z.string().superRefine((v, ctx) => {
      const message = yearNameProblem(v);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    yearStart: z.string().min(1, "Pick a start date"),
    yearEnd: z.string().min(1, "Pick an end date"),
    structure: z.enum(["semester", "term"]),
    sessions: z.array(z.object({ name: z.string().min(1), startDate: z.string().min(1, "Required"), endDate: z.string().min(1, "Required") })).min(1),
    activeIndex: z.number(),
    activate: z.boolean(),
  });

/** Every check for a school in one country with these categories; the codes depend on both. */
const schemaFor = (countryId: string, categories: SchoolType[], taken: TakenCodes) =>
  fieldsSchema
  .extend(schoolCodeFields(countryId, categories, taken))
  .refine((v) => v.yearEnd > v.yearStart, { message: "End date must be after the start date", path: ["yearEnd"] })
  .superRefine((v, ctx) => {
    v.sessions.forEach((s, i) => {
      if (s.endDate <= s.startDate) ctx.addIssue({ code: "custom", message: "Ends before it starts", path: ["sessions", i, "endDate"] });
      if (s.startDate < v.yearStart || s.endDate > v.yearEnd) ctx.addIssue({ code: "custom", message: "Must fall within the academic year", path: ["sessions", i, "startDate"] });
      if (i > 0 && s.startDate <= v.sessions[i - 1]!.endDate) ctx.addIssue({ code: "custom", message: "Overlaps the previous session", path: ["sessions", i, "startDate"] });
    });
  });

type Values = z.infer<typeof fieldsSchema>;

/** The administrator's name fields (NameFields). */
const ADMIN_NAME = { first: "adminFirstName", middle: "adminMiddleName", last: "adminLastName" } as const;

const STEP_FIELDS: (keyof Values)[][] = [
  ["countryId", "regionId", "districtId", "address"],
  ["name", "shortName", "smsName", "categories", "ownership", "phone", "email", "website", "examNumberName", "parentAccess"],
  ["waecCode", "emisCode"],
  ["adminFirstName", "adminMiddleName", "adminLastName", "adminEmail", "adminPhone"],
  ["yearName", "yearStart", "yearEnd", "structure"],
  ["sessions"],
  [],
];

export default function NewSchoolPage() {
  return (
    <RequirePermission perm="schools.create">
      <Wizard />
    </RequirePermission>
  );
}

function Wizard() {
  const router = useRouter();
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const [step, setStep] = useState(0);
  // A country administrator adds schools in their own country only (spec section 9.2).
  const scope = useCurrentUser()?.countryScope ?? null;
  const y = new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1;

  const taken = useMemo(() => (ON_SERVER ? NOTHING_TAKEN : { ...takenSchoolCodes(schools), emails: new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : []))) }), [schools, users]);
  const queries = useQueryClient();
  const serverCountries = useApiCountries();
  // On the server, only the countries it holds reference data for can be chosen.
  const countryOptions = ON_SERVER ? COUNTRY_OPTIONS.filter((o) => serverCountries.data?.some((c) => c.code === countryById(o.value)?.code)) : COUNTRY_OPTIONS;
  const form = useForm<Values>({
    resolver: (values, context, options) =>
      zodResolver(schemaFor(values.countryId, values.categories, taken).refine((v) => !taken.emails.has(v.adminEmail.toLowerCase()), { message: "A user with this email already exists", path: ["adminEmail"] }))(values, context, options),
    defaultValues: {
      name: "",
      shortName: "",
      categories: [],
      parentAccess: false,
      waecCode: "",
      emisCode: "",
      countryId: DEFAULT_COUNTRY,
      regionId: "",
      districtId: "",
      address: "",
      phone: "",
      email: "",
      website: "",
      examNumberName: "",
      smsName: "",
      adminFirstName: "",
      adminMiddleName: "",
      adminLastName: "",
      adminEmail: "",
      adminPhone: "",
      yearName: `${y}/${y + 1}`,
      yearStart: `${y}-09-01`,
      yearEnd: `${y + 1}-07-31`,
      structure: "semester",
      sessions: suggestYear(y, "semester").sessions,
      activeIndex: 0,
      activate: true,
    },
    mode: "onTouched",
  });
  // Set once somebody picks semesters or terms themselves: the categories stop changing it.
  const structureChosen = useRef(false);
  const { fields, replace } = useFieldArray({ control: form.control, name: "sessions" });
  const e = form.formState.errors;
  const v = form.watch();

  const country = countryById(v.countryId)!;
  const waec = waecNeed(country, v.categories);
  /** Codes, regions, dialling codes and the school year all follow the country, so they start again when it changes. */
  const setCountry = (id: string) => {
    const calendar = countryById(id)!.calendarYear;
    const structure = structureFor(countryById(id)!, form.getValues("categories"));
    structureChosen.current = false;
    const year = suggestYear(calendar ? new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0) : y, structure, calendar);
    for (const k of ["waecCode", "emisCode", "regionId", "districtId"] as const) form.setValue(k, "");
    for (const k of ["phone", "adminPhone"] as const) form.setValue(k, redial(form.getValues(k), v.countryId, id));
    form.setValue("countryId", id);
    form.setValue("yearName", year.name);
    form.setValue("yearStart", year.startDate);
    form.setValue("yearEnd", year.endDate);
    form.setValue("structure", structure);
    replace(year.sessions);
    form.clearErrors();
  };
  useEffect(() => {
    if (scope && form.getValues("countryId") !== scope) setCountry(scope);
    // Once, when the country administrator opens the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const next = async () => {
    const ok = await form.trigger(STEP_FIELDS[step] as (keyof Values)[]);
    if (!ok) {
      // Count the step's fields as visited, so each message goes away while its field is being corrected.
      for (const k of STEP_FIELDS[step]!) if (k !== "sessions") form.setValue(k, form.getValues(k), { shouldTouch: true });
      return;
    }
    // Cross-field checks (the email, year ranges) live on the root schema.
    if (step === 3 && taken.emails.has(v.adminEmail.toLowerCase())) return form.setError("adminEmail", { message: "A user with this email already exists" });
    if (step === 4) {
      if (v.yearEnd <= v.yearStart) return form.setError("yearEnd", { message: "End date must be after the start date" });
      const first = Number(v.yearName.slice(0, 4));
      const names = sessionNames(v.structure);
      if (fields.length !== names.length || fields[0]?.name !== names[0] || !v.sessions[0]?.startDate.startsWith(String(first))) replace(suggestYear(first, v.structure, isCalendarYearName(v.yearName)).sessions);
    }
    setStep((s) => s + 1);
  };
  /** Changing the categories resets parent access, and semesters or terms, to their defaults until each is touched. */
  const setCategories = (categories: SchoolType[]) => {
    form.setValue("categories", categories, { shouldDirty: true, shouldValidate: form.formState.isSubmitted || !!e.categories });
    if (!form.getFieldState("parentAccess").isDirty) form.setValue("parentAccess", parentAccessDefault(categories));
    if (!structureChosen.current) form.setValue("structure", structureFor(country, categories));
  };

  /** On the server: one request; its field messages go back under the right fields, on the first step that has one. */
  const createOnServer = async (vals: Values) => {
    if (!serverCountries.data) return toast.error("The platform's country list hasn't loaded yet. Try again in a moment.");
    try {
      const school = await onboardOnServer(queries, serverCountries.data, {
        name: vals.name,
        shortName: vals.shortName.trim(),
        smsName: vals.smsName,
        categories: vals.categories,
        ownership: vals.ownership,
        parentAccess: vals.parentAccess,
        countryId: vals.countryId,
        regionId: vals.regionId,
        districtId: vals.districtId,
        address: vals.address,
        phone: vals.phone,
        email: vals.email,
        website: vals.website || undefined,
        examNumberName: asksExamName(vals.countryId, vals.categories) ? vals.examNumberName : undefined,
        waecCode: vals.waecCode,
        emisCode: vals.emisCode,
        admin: { firstName: vals.adminFirstName, middleName: vals.adminMiddleName, lastName: vals.adminLastName, email: vals.adminEmail, phone: vals.adminPhone || undefined },
        year: { name: vals.yearName, startDate: vals.yearStart, endDate: vals.yearEnd, structure: vals.structure },
        sessions: vals.sessions,
        activeIndex: vals.activeIndex,
        activate: vals.activate,
      });
      toast.success(`${school.name} created`, { description: vals.activate ? "The school is active and its administrator has been invited." : "The school is pending activation." });
      router.push(`/super-admin/schools/${school.id}`);
    } catch (err) {
      const fields = err instanceof ApiError ? formErrors(err) : {};
      const keys = Object.keys(fields);
      for (const k of keys) form.setError(k as keyof Values, { message: fields[k] });
      const firstStep = STEP_FIELDS.findIndex((f) => f.some((k) => keys.some((key) => key === k || key.startsWith(`${k}.`))));
      if (firstStep >= 0) setStep(firstStep);
      toast.error(err instanceof ApiError ? err.message : "The school couldn't be created. Try again.");
    }
  };

  const submit = form.handleSubmit(
    (vals) => {
      if (ON_SERVER) return createOnServer(vals);
      const school = onboardSchool({
        school: { name: vals.name, shortName: vals.shortName.trim(), smsName: vals.smsName.trim() || undefined, categories: vals.categories, ownership: vals.ownership, parentAccess: vals.parentAccess, countryId: vals.countryId, waecCode: vals.waecCode, emisCode: vals.emisCode, regionId: vals.regionId, districtId: vals.districtId, address: vals.address, phone: vals.phone, email: vals.email, website: vals.website || undefined, examNumberName: (asksExamName(vals.countryId, vals.categories) && vals.examNumberName.trim()) || undefined },
        admin: { firstName: vals.adminFirstName, middleName: vals.adminMiddleName, lastName: vals.adminLastName, email: vals.adminEmail, phone: vals.adminPhone || undefined },
        year: { name: vals.yearName, startDate: vals.yearStart, endDate: vals.yearEnd, structure: vals.structure },
        sessions: vals.sessions,
        activeIndex: vals.activeIndex,
        activate: vals.activate,
      });
      toast.success(`${school.name} created`, { description: vals.activate ? "The school is active and its administrator has been invited." : "The school is pending activation." });
      router.push(`/super-admin/schools/${school.id}`);
    },
    (errs) => {
      const firstStep = STEP_FIELDS.findIndex((f) => f.some((k) => k in errs));
      if (firstStep >= 0) setStep(firstStep);
      toast.error("Some details need attention before the school can be created.");
    },
  );

  return (
    <>
      <PageHeader title="Add School" description="Onboard a new school as a tenant. Its data will be isolated from every other school." breadcrumbs={[{ label: "Schools", href: "/super-admin/schools" }, { label: "Add School" }]} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
        <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                disabled={i > step}
                onClick={() => setStep(i)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap", i === step ? "bg-accent font-medium text-accent-foreground" : i < step ? "text-foreground hover:bg-muted" : "text-muted-foreground")}
              >
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border text-xs", i < step && "border-primary bg-primary text-primary-foreground", i === step && "border-primary text-primary")}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>

        <Card>
          <CardContent className="py-2">
            <form onSubmit={(ev) => ev.preventDefault()} noValidate className="space-y-5">
              {step === 0 && (
                <StepIntro title="Location" text="Start with the country. The school's codes, phone numbers and usual school year follow it.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Country" required className="sm:col-span-2" hint={scope ? "You add schools in the country you look after." : undefined}>
                      <AppSelect value={v.countryId} onChange={setCountry} options={countryOptions} aria-label="Country" disabled={!!scope} />
                    </Field>
                    <Field label={country.regionLabel} error={e.regionId?.message} required>
                      <Controller control={form.control} name="regionId" render={({ field }) => <AppSelect value={field.value} onChange={(val) => (field.onChange(val), form.setValue("districtId", ""))} options={regionsOf(v.countryId).map((r) => ({ value: r.id, label: r.name }))} placeholder={`Select ${labelWord(country.regionLabel)}`} aria-label={country.regionLabel} />} />
                    </Field>
                    <Field label={country.districtLabel} error={e.districtId?.message} required>
                      <Controller control={form.control} name="districtId" render={({ field }) => <AppSelect value={field.value} onChange={field.onChange} options={districtsOf(v.regionId).map((d) => ({ value: d.id, label: d.name }))} placeholder={v.regionId ? `Select ${labelWord(country.districtLabel)}` : `Select a ${labelWord(country.regionLabel)} first`} disabled={!v.regionId} aria-label={country.districtLabel} />} />
                    </Field>
                    <Field label="Address" htmlFor="address" error={e.address?.message} required className="sm:col-span-2">
                      <Input id="address" {...form.register("address")} />
                    </Field>
                  </div>
                </StepIntro>
              )}
              {step === 1 && (
                <StepIntro title="School" text="Basic identity of the school as it appears across the platform.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="School name" htmlFor="name" error={e.name?.message} required className="sm:col-span-2">
                      <Input id="name" {...form.register("name")} />
                    </Field>
                    <Field label="Short name" htmlFor="shortName" error={e.shortName?.message} required hint={`Kept exactly as you type it, capital and small letters included. Up to ${SHORT_NAME_MAX} characters.`}>
                      <Input id="shortName" maxLength={SHORT_NAME_MAX} {...form.register("shortName")} />
                    </Field>
                    <SmsNameField id="smsName" error={e.smsName?.message} {...form.register("smsName")} />
                    <Field label="School type" error={e.ownership?.message} required>
                      <Controller control={form.control} name="ownership" render={({ field }) => <AppSelect value={field.value ?? ""} onChange={field.onChange} options={SCHOOL_OWNERSHIPS.map((t) => ({ value: t, label: OWNERSHIP_LABEL[t] }))} placeholder="Public or private" aria-label="School type" />} />
                    </Field>
                    <Field label="Categories" error={e.categories?.message} required className="sm:col-span-2" hint="Tick every level the school runs">
                      <CategoryPicker value={v.categories} onChange={setCategories} />
                    </Field>
                    <Field label="Phone" htmlFor="phone" error={e.phone?.message} required>
                      <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="phone" countryId={v.countryId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
                    </Field>
                    <Field label="Email" htmlFor="email" error={e.email?.message} required>
                      <Input id="email" type="email" {...form.register("email")} />
                    </Field>
                    <Field label="Website" htmlFor="website" error={e.website?.message} className="sm:col-span-2">
                      <Input id="website" placeholder="https://" {...form.register("website")} />
                    </Field>
                    {asksExamName(v.countryId, v.categories) && <ExamNameField countryId={v.countryId} id="examName" error={e.examNumberName?.message} className="sm:col-span-2" {...form.register("examNumberName")} />}
                  </div>
                  <label className="mt-5 flex items-center justify-between gap-4 rounded-lg border p-4">
                    <span>
                      <span className="block text-sm font-medium">Parent access</span>
                      <span className="text-xs text-muted-foreground">Parents and guardians can sign in to follow their children&apos;s progress, grades, work and live-class attendance. On by default for Basic and JHS schools; older students usually manage their own. Only a platform administrator can change this later.</span>
                    </span>
                    {scope ? (
                      <span className="shrink-0 text-sm text-muted-foreground">{v.parentAccess ? "On" : "Off"}</span>
                    ) : (
                      <Controller control={form.control} name="parentAccess" render={({ field }) => <Switch checked={field.value} onCheckedChange={(on) => form.setValue("parentAccess", on, { shouldDirty: true })} aria-label="Parent access" />} />
                    )}
                  </label>
                </StepIntro>
              )}
              {step === 2 && (
                <StepIntro title="School codes" text="The school's official numbers. Each must be unique on the platform.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={country.schoolCodeLabel} htmlFor="emis" error={e.emisCode?.message} required hint={country.id === "gh" ? "The number the Ghana Education Service gave the school" : "The number the education ministry gave the school. The administrator signs in with it."}>
                      <Input id="emis" maxLength={country.id === "gh" ? 10 : 20} {...form.register("emisCode")} />
                    </Field>
                    {waec !== "none" && (
                      <Field
                        label={waec === "required" ? "WAEC code" : "WAEC code (optional)"}
                        htmlFor="waec"
                        error={e.waecCode?.message}
                        required={waec === "required"}
                        hint={waec === "required" ? "7 digits, as issued by WAEC. Starts every Student ID, e.g. 0030501-0001-26" : "7 digits. Leave empty if the school doesn't present candidates for WAEC exams."}
                      >
                        <Input id="waec" inputMode="numeric" maxLength={7} {...form.register("waecCode")} />
                      </Field>
                    )}
                  </div>
                </StepIntro>
              )}
              {step === 3 && (
                <StepIntro title="School administrator" text="This person manages the school. They'll receive an invitation to set their password.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NameFields
                      id="adminName"
                      className="sm:col-span-2"
                      bind={(part) => form.register(ADMIN_NAME[part])}
                      errors={{ first: e.adminFirstName?.message, middle: e.adminMiddleName?.message, last: e.adminLastName?.message }}
                    />
                    <Field label="Email" htmlFor="adminEmail" error={e.adminEmail?.message} required>
                      <Input id="adminEmail" type="email" {...form.register("adminEmail")} />
                    </Field>
                    <Field label="Phone" htmlFor="adminPhone" error={e.adminPhone?.message}>
                      <Controller control={form.control} name="adminPhone" render={({ field }) => <PhoneInput id="adminPhone" countryId={v.countryId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
                    </Field>
                  </div>
                </StepIntro>
              )}
              {step === 4 && (
                <StepIntro title="Academic year" text="The school's first academic year. More can be added later from the school workspace.">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Academic year" htmlFor="yearName" error={e.yearName?.message} required>
                      <Input id="yearName" placeholder={country.calendarYear ? "2027" : "2026/2027"} {...form.register("yearName")} />
                    </Field>
                    <Field label="Start date" htmlFor="ys" error={e.yearStart?.message} required>
                      <Input id="ys" type="date" {...form.register("yearStart")} />
                    </Field>
                    <Field label="End date" htmlFor="ye" error={e.yearEnd?.message} required>
                      <Input id="ye" type="date" {...form.register("yearEnd")} />
                    </Field>
                  </div>
                  <div className="mt-5 space-y-2">
                    <Label>Academic structure</Label>
                    <p className="text-xs text-muted-foreground">
                      {mixesStructures(country, v.categories)
                        ? "Some of this school's levels usually run semesters and others run terms. A school has one structure at a time, so choose the one it follows."
                        : "Set from the school's country and categories. Change it if this school does it differently."}
                    </p>
                    <Controller
                      control={form.control}
                      name="structure"
                      render={({ field }) => (
                        <RadioGroup value={field.value} onValueChange={(val) => ((structureChosen.current = true), field.onChange(val))} className="grid gap-2 sm:grid-cols-2">
                          {[
                            { value: "semester", title: "Semesters", text: "2 semesters per year" },
                            { value: "term", title: "Terms", text: "3 terms per year" },
                          ].map((o) => (
                            <label key={o.value} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", field.value === o.value && "border-primary bg-accent/50")}>
                              <RadioGroupItem value={o.value} className="mt-0.5" />
                              <span>
                                <span className="block text-sm font-medium">{o.title}</span>
                                <span className="text-xs text-muted-foreground">{o.text}</span>
                              </span>
                            </label>
                          ))}
                        </RadioGroup>
                      )}
                    />
                  </div>
                </StepIntro>
              )}
              {step === 5 && (
                <StepIntro title="Academic sessions" text={`${v.yearName} ${v.structure === "semester" ? "semesters" : "terms"}. Choose which session is currently active.`}>
                  <div className="space-y-3">
                    {fields.map((f, i) => (
                      <div key={f.id} className={cn("grid items-start gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]", v.activeIndex === i && "border-primary")}>
                        <Field label="Session">
                          <Input {...form.register(`sessions.${i}.name`)} />
                        </Field>
                        <Field label="Start date" error={e.sessions?.[i]?.startDate?.message}>
                          <Input type="date" {...form.register(`sessions.${i}.startDate`)} />
                        </Field>
                        <Field label="End date" error={e.sessions?.[i]?.endDate?.message}>
                          <Input type="date" {...form.register(`sessions.${i}.endDate`)} />
                        </Field>
                        <div className="flex h-full items-end pb-1.5">
                          <Button type="button" size="sm" variant={v.activeIndex === i ? "default" : "outline"} onClick={() => form.setValue("activeIndex", i)}>
                            {v.activeIndex === i ? "● Active" : "Set active"}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </StepIntro>
              )}
              {step === 6 && (
                <StepIntro title="Review & activate" text="Check the details below. An active school can sign in immediately; a pending school waits for activation.">
                  <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                    <Review label="School" value={`${v.name} (${v.shortName.trim()}) · ${categoriesLabel(v.categories)} · ${v.ownership ? OWNERSHIP_LABEL[v.ownership] : ""}`} />
                    {v.smsName.trim() && <Review label="SMS name" value={v.smsName.trim()} />}
                    {v.waecCode && <Review label="WAEC code" value={v.waecCode} />}
                    <Review label={country.schoolCodeLabel} value={v.emisCode} />
                    <Review label="Location" value={`${districtById(v.districtId)?.name}, ${regionById(v.regionId)?.name}, ${countryById(v.countryId)?.name}`} />
                    <Review label="Contact" value={`${v.phone} · ${v.email}`} />
                    <Review label="Administrator" value={`${joinName({ firstName: v.adminFirstName, middleName: v.adminMiddleName, lastName: v.adminLastName })} · ${v.adminEmail}`} />
                    <Review label="Academic year" value={`${v.yearName} (${fmtDateLong(v.yearStart)} – ${fmtDateLong(v.yearEnd)})`} />
                    <Review label="Sessions" value={v.sessions.map((s, i) => `${s.name}${i === v.activeIndex ? " (active)" : ""}`).join(", ")} />
                    <Review label="Parent access" value={v.parentAccess ? "On — parents can follow their children" : "Off"} />
                  </dl>
                  <label className="mt-6 flex items-center justify-between gap-4 rounded-lg border p-4">
                    <span>
                      <span className="block text-sm font-medium">Activate school now</span>
                      <span className="text-xs text-muted-foreground">Turn off to create the school as Pending.</span>
                    </span>
                    <Controller control={form.control} name="activate" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
                  </label>
                </StepIntro>
              )}

              <div className="flex justify-between border-t pt-4">
                <Button type="button" variant="outline" onClick={() => (step === 0 ? router.push("/super-admin/schools") : setStep(step - 1))}>
                  <ChevronLeft /> {step === 0 ? "Cancel" : "Back"}
                </Button>
                {step < STEPS.length - 1 ? (
                  <Button type="button" onClick={next}>
                    Continue <ChevronRight />
                  </Button>
                ) : (
                  <Button type="button" onClick={submit} disabled={form.formState.isSubmitting}>
                    <Rocket /> {v.activate ? "Create & activate school" : "Create school"}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function StepIntro({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mb-5 text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
