"use client";

import { namePartsSchema } from "@/lib/names";
import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Archive, CheckCircle2, ExternalLink, Globe, Mail, MapPin, Pencil, Phone, ShieldOff, UserPlus, Users, UserSquare2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { SchoolLogo, UserAvatar } from "@/components/common/user-avatar";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { AppSelect } from "@/components/common/app-select";
import { StatCard } from "@/components/dashboard/stat-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { SchoolForm } from "@/components/forms/school-form";
import { Field } from "@/components/forms/field";
import { PhoneInput } from "@/components/forms/phone-input";
import { useCurrentUser } from "@/lib/session";
import { OWNERSHIP_LABEL, categoriesLabel } from "@/lib/school-meta";
import { PROGRESSION_LABEL, progressionOf } from "@/lib/promotion";
import { schoolCodesText } from "@/lib/school-codes";
import { locationLabel } from "@/lib/data/geography";
import { phoneProblem } from "@/lib/phone";
import { fmtAgo, fmtDateLong, fmtNumber } from "@/lib/helpers";
import { ApiError } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useStore } from "@/lib/store";
import { addAdministrator, saveSchoolProfile, setAiTutor, setParentAccess, setProgression, setSchoolStatus, useApiCountries, useApiSchool, useApiSchoolActivity, type SchoolRow } from "@/lib/api/schools";
import type { ProgressionModel, School } from "@/lib/types";
import { InlineLoading } from "@/components/common/loading";

/** A country administrator can't move a school to another country. */
const COUNTRY_LOCKED: ReadonlySet<string> = new Set(["countryId"]);
/** The server checks that codes are unique, so the form doesn't need the other schools' codes. */
const NO_TAKEN_CODES = { waec: new Set<string>(), emis: new Set<string>() };

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/**
 * A school's page on the server (cp spec sections 5, 9.2, 22.3, 22.4 and
 * 30.3): its profile, status, platform switches, administrators and audit
 * trail. Its academic pages open in the school's workspace; analytics come
 * with their own phase.
 */
export function ApiSchoolDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: school, isPending, error } = useApiSchool(id);
  // Vacation Classes are not a school: their workspace is opened from the Vacation Classes page.
  useEffect(() => {
    if (school?.kind === "vacation") router.replace("/super-admin/vacation");
  }, [school?.kind, router]);
  if (isPending || school?.kind === "vacation") return <FullPageLoader />;
  if (!school) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 403);
    return <EmptyState title={missing ? "School not found" : "This school couldn't be loaded"} description={missing ? "It may not exist, or it may be outside the schools you look after." : message(error)} action={<LinkButton href="/super-admin/schools">Back to schools</LinkButton>} />;
  }
  return <Detail school={school} />;
}

function Detail({ school }: { school: SchoolRow }) {
  const me = useCurrentUser();
  const queries = useQueryClient();
  const router = useRouter();
  const countries = useApiCountries();
  const activity = useApiSchoolActivity(school.id);
  const [editOpen, setEditOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [confirm, setConfirm] = useState<School["status"] | null>(null);
  const [busy, setBusy] = useState(false);
  // Country administrators (spec section 9.2) look after schools without working inside them, and leave paid switches to the platform administrator.
  const countryAdmin = !!me?.countryScope;
  const platformSwitch = !!me?.can("schools.update") && !countryAdmin;

  /** One write at a time; the server's answer replaces the school on screen. */
  const write = async (call: () => Promise<unknown>, done: string, description?: string) => {
    setBusy(true);
    try {
      await call();
      toast.success(done, description ? { description } : undefined);
      return true;
    } catch (e) {
      toast.error(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Schools", href: "/super-admin/schools" }, { label: school.name }]}
        title={
          <span className="flex items-center gap-3">
            <SchoolLogo name={school.name} color={school.logoColor} src={school.logoUrl} size="lg" />
            <span>
              {school.name}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-sm font-normal text-muted-foreground">
                <StatusBadge status={school.status} /> {categoriesLabel(school.categories)} · {OWNERSHIP_LABEL[school.ownership]} · {schoolCodesText(school)}
              </span>
            </span>
          </span>
        }
        actions={
          <>
            {usesApi("school") && !countryAdmin && (
              <Button onClick={() => (useStore.getState().setActingSchool(school.id), router.push("/school/academic-sessions"))}>
                <ExternalLink /> Open school workspace
              </Button>
            )}
            {me?.can("schools.update") && (
              <Button variant="outline" onClick={() => setEditOpen(true)} disabled={!countries.data}>
                <Pencil /> Edit
              </Button>
            )}
            {school.status !== "active" && me?.can("schools.suspend") && (school.status !== "archived" || !countryAdmin) && (
              <Button variant="outline" onClick={() => setConfirm("active")}>
                <CheckCircle2 /> Activate
              </Button>
            )}
            {school.status === "active" && me?.can("schools.suspend") && (
              <Button variant="destructive" onClick={() => setConfirm("suspended")}>
                <ShieldOff /> Suspend
              </Button>
            )}
            {school.status !== "archived" && me?.can("schools.delete") && !countryAdmin && (
              <Button variant="ghost" onClick={() => setConfirm("archived")}>
                <Archive /> Archive
              </Button>
            )}
          </>
        }
      />

      <Tabs defaultValue="overview">
        <TabsList variant="line" className="mb-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="admins">Administrators ({school.administrators.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Students" value={fmtNumber(school.computed.students)} icon={Users} tone="green" />
            <StatCard label="Teachers" value={fmtNumber(school.computed.teachers)} icon={UserSquare2} tone="violet" />
          </div>
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>School profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex gap-2">
                <MapPin className="size-4 shrink-0 text-muted-foreground" />
                <span>
                  {school.address}
                  <br />
                  <span className="text-muted-foreground">{locationLabel(school)}</span>
                </span>
              </p>
              <p className="flex gap-2">
                <Phone className="size-4 text-muted-foreground" /> {school.phone}
              </p>
              <p className="flex gap-2">
                <Mail className="size-4 text-muted-foreground" /> {school.email}
              </p>
              {school.website && (
                <p className="flex gap-2">
                  <Globe className="size-4 text-muted-foreground" />
                  <a href={school.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    {school.website}
                  </a>
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 border-t pt-3">
                <div>
                  <p className="text-xs text-muted-foreground">Onboarded</p>
                  <p>{school.dateOnboarded ? fmtDateLong(school.dateOnboarded) : "Not yet"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Structure</p>
                  <p>{school.sessionStructure === "semester" ? "2 semesters / year" : "3 terms / year"}</p>
                </div>
              </div>
              {school.kind !== "vacation" && (
                // Set by the platform, never by the school (spec section 22.3).
                <label className="flex items-start justify-between gap-3 border-t pt-3">
                  <span>
                    <span className="block font-medium">Parent access</span>
                    <span className="text-xs text-muted-foreground">
                      {school.parentAccess ? "Parents and guardians can sign in to follow their children." : "Parents can't sign in. Turn on for levels where parents follow their children's work."}
                      {countryAdmin && <span className="mt-0.5 block">Set by the platform administrator.</span>}
                    </span>
                  </span>
                  <Switch
                    checked={!!school.parentAccess}
                    disabled={!platformSwitch || busy}
                    aria-label="Parent access"
                    onCheckedChange={(on) => write(() => setParentAccess(queries, school.id, on), on ? "Parent access turned on" : "Parent access turned off", on ? "The school can now add parents to students." : "Parents can no longer sign in. Their links are kept.")}
                  />
                </label>
              )}
              {school.kind !== "vacation" && (
                // Set by the platform, never by the school (spec section 30.3).
                <label className="flex items-start justify-between gap-3 border-t pt-3">
                  <span>
                    <span className="block font-medium">Katon AI Tutor</span>
                    <span className="text-xs text-muted-foreground">
                      {school.aiTutor ? "Students can ask the tutor about the subjects they're registered for." : "Students don't see the tutor. Turn on to give them help with their subjects."}
                      {countryAdmin && <span className="mt-0.5 block">Set by the platform administrator.</span>}
                    </span>
                  </span>
                  <Switch
                    checked={!!school.aiTutor}
                    disabled={!platformSwitch || busy}
                    aria-label="Katon AI Tutor"
                    onCheckedChange={(on) => write(() => setAiTutor(queries, school.id, on), on ? "Katon AI Tutor turned on" : "Katon AI Tutor turned off", on ? "Students now see it in their menu." : "Students no longer see it. Their chats are kept.")}
                  />
                </label>
              )}
              {school.kind !== "vacation" && (
                // How students move on each year (spec section 22.4); also set by the platform.
                <div className="space-y-1.5 border-t pt-3">
                  <p className="font-medium">Progression</p>
                  <AppSelect
                    value={progressionOf(school)}
                    disabled={!platformSwitch || busy}
                    aria-label="Progression"
                    onChange={(v) => write(() => setProgression(queries, school.id, v as ProgressionModel), "Progression updated", PROGRESSION_LABEL[v as ProgressionModel])}
                    options={(Object.keys(PROGRESSION_LABEL) as ProgressionModel[]).map((k) => ({ value: k, label: PROGRESSION_LABEL[k] }))}
                  />
                  <p className="text-xs text-muted-foreground">{progressionOf(school) === "cohort" ? "Classes move up a year group together at the end of each year, and the final year graduates." : "Each student registers for courses every semester and progresses on their own results."}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="admins">
          <Card>
            <CardHeader>
              <CardTitle>School administrators</CardTitle>
              <CardDescription>Administrators can only access {school.shortName}&apos;s data.</CardDescription>
              <CardAction>
                {me?.can("users.create") && (
                  <Button size="sm" onClick={() => setAdminOpen(true)}>
                    <UserPlus /> Add administrator
                  </Button>
                )}
              </CardAction>
            </CardHeader>
            <CardContent>
              {school.administrators.length === 0 ? (
                <EmptyState title="No administrator yet" description="Create one so the school can manage its own setup." />
              ) : (
                <ul className="divide-y">
                  {school.administrators.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 py-3">
                      <UserAvatar name={a.name} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{a.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.email ?? a.phone} · {a.lastActive ? `active ${fmtAgo(a.lastActive)}` : "never signed in"}
                        </p>
                      </div>
                      <StatusBadge status={a.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardContent>{activity.isPending ? <InlineLoading /> : activity.error ? <p className="py-6 text-center text-sm text-muted-foreground">{message(activity.error)}</p> : <RecentActivity logs={activity.data ?? []} limit={50} />}</CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit school</DialogTitle>
            <DialogDescription>Changes apply immediately across the platform.</DialogDescription>
          </DialogHeader>
          <SchoolForm
            initial={school}
            takenCodes={NO_TAKEN_CODES}
            locked={countryAdmin ? COUNTRY_LOCKED : undefined}
            onCancel={() => setEditOpen(false)}
            onSubmit={(v) => {
              if (!countries.data) return;
              const list = countries.data;
              write(() => saveSchoolProfile(queries, list, school.id, v), "School updated").then((ok) => ok && setEditOpen(false));
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={adminOpen} onOpenChange={setAdminOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add school administrator</DialogTitle>
            <DialogDescription>They&apos;ll be invited by email and can only access {school.name}.</DialogDescription>
          </DialogHeader>
          <AdministratorForm school={school} onCancel={() => setAdminOpen(false)} onDone={() => setAdminOpen(false)} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "active" ? "Activate school?" : confirm === "suspended" ? "Suspend school?" : "Archive school?"}
        description={
          confirm === "suspended"
            ? `Users at ${school.name} won't be able to sign in until the school is re-activated. Data is kept.`
            : confirm === "archived"
              ? `${school.name} will be hidden from active lists and its users can no longer sign in.`
              : `${school.name}'s users will be able to sign in.`
        }
        destructive={confirm !== "active"}
        confirmLabel={confirm === "active" ? "Activate" : confirm === "suspended" ? "Suspend" : "Archive"}
        onConfirm={() => {
          if (!confirm) return;
          const status = confirm;
          write(() => setSchoolStatus(queries, school.id, status), `School ${status === "active" ? "activated" : status}`);
        }}
      />
    </>
  );
}

const adminSchema = z.object({
  ...namePartsSchema,
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().superRefine((v, ctx) => {
    const problem = v && phoneProblem(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }),
});

/** A new administrator is invited by email to set their password (cpback Passwords::invite). */
function AdministratorForm({ school, onCancel, onDone }: { school: SchoolRow; onCancel: () => void; onDone: () => void }) {
  const queries = useQueryClient();
  const form = useForm<z.infer<typeof adminSchema>>({ resolver: zodResolver(adminSchema), defaultValues: { firstName: "", middleName: "", lastName: "", email: "", phone: "" } });
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (v) => {
        try {
          await addAdministrator(queries, school.id, v);
          toast.success("Administrator created", { description: `Invitation sent to ${v.email}` });
          onDone();
        } catch (err) {
          const fields = err instanceof ApiError ? err.fieldErrors() : {};
          let shown = false;
          for (const [k, server] of [["firstName", "first_name"], ["middleName", "middle_name"], ["lastName", "last_name"], ["email", "email"], ["phone", "phone"]] as const) {
            if (fields[server]) {
              form.setError(k, { message: fields[server] });
              shown = true;
            }
          }
          if (!shown) toast.error(message(err));
        }
      })}
    >
      <NameFields id="adminName" bind={(part) => form.register(NAME_KEYS[part])} errors={{ first: e.firstName?.message, middle: e.middleName?.message, last: e.lastName?.message }} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="adminEmail" error={e.email?.message} required>
          <Input id="adminEmail" type="email" {...form.register("email")} />
        </Field>
        <Field label="Phone" htmlFor="adminPhone" error={e.phone?.message}>
          <Controller control={form.control} name="phone" render={({ field }) => <PhoneInput id="adminPhone" countryId={school.countryId} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Create administrator
        </Button>
      </div>
    </form>
  );
}
