"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CreditCard, Loader2, LogIn, Smartphone, UserPlus } from "lucide-react";
import { ReceiptActions, ReceiptDocument } from "@/components/vacation/receipt";
import { registrationReceipt } from "@/lib/vacation-receipt";
import { toast } from "sonner";
import { errorText } from "@/lib/errors";
import { LegalNotice } from "@/components/legal/legal-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CATEGORY_LABEL, STUDENT_SCHOOL_LEVELS } from "@/lib/school-meta";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { NewPasswordFields, newPasswordProblem } from "@/components/forms/new-password-fields";
import { selection, shortText, type FeeRule } from "@/lib/vacation-rules";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { examNumberOf } from "@/lib/exam-number";
import { examAnswers } from "@/lib/students";
import { ExamNumberField } from "@/components/vacation/exam-number-field";
import { RegistrationEnded } from "@/components/vacation/registration-ended";
import { registrationEnded } from "@/lib/vacation-registration";
import { useServerVacationCountry } from "@/components/vacation/server-country";
import { useCurrentUser } from "@/lib/session";
import { signIn, signOut, useRememberMe } from "@/lib/api/identity";
import { ApiError } from "@/lib/api/client";
import { changeVacationChoice, getVacationRegistration, payVacationRegistration, startVacationRegistration, useMyVacationRegistrations, useVacationEmailTaken, useRefreshMe, useVacationCatalogue, useVacationSchools, type VacationCataloguePage, type VacationRegistrationRow } from "@/lib/api/vacation-public";
import { PAYMENT_LABEL, fmtMoney, isMobileMoney, momoNumberOk } from "@/lib/vacation";
import { loadState } from "@/lib/sources/load";
import { usePlatformInfo, useSupportEmail } from "@/lib/sources/platform";
import { cn } from "@/lib/utils";
import type { Country, PaymentMethod, SchoolType } from "@/lib/types";
import { TestPhoneNote } from "@/components/vacation/test-phone-note";
import { SubjectList, YearGroupStep } from "@/components/vacation/registration-choices";
import { BundleCard } from "@/components/vacation/bundle-card";
import { GroupLinkButtons } from "@/components/vacation/group-links";
import { ReferralFields, ReferralShare } from "@/components/vacation/referral";
import { useReferralCheck } from "@/lib/api/vacation-referrals";
import type { ReferralAnswers } from "@/lib/referrals";
import { useQueryClient } from "@tanstack/react-query";

const STEPS = ["Year group", "Subjects", "Account", "Payment", "Done"] as const;

type NewStudent = {
  firstName: string;
  middleName: string;
  lastName: string;
  /** Empty until the student picks one: there is no default. */
  gender: "M" | "F" | "";
  email: string;
  phone: string;
  dateOfBirth: string;
  currentSchoolType?: SchoolType;
  jhsIndexNumber?: string;
  admissionYear?: string;
  currentSchoolId?: string;
  currentSchool: string;
  guardianName: string;
  guardianPhone: string;
  password: string;
};

export function ServerVacationRegister() {
  return (
    <Suspense>
      <Register />
    </Suspense>
  );
}

function Register() {
  const params = useSearchParams();
  const router = useRouter();
  const { country, pending } = useServerVacationCountry();
  const catalogue = useVacationCatalogue(country?.code ?? null);
  const me = useCurrentUser();
  const mine = useMyVacationRegistrations(!!me && me.portal === "student");
  const page = catalogue.data;
  const state = loadState(true, { isPending: pending || catalogue.isPending, data: page, error: catalogue.error, refetch: catalogue.refetch });
  const presetBundle = page?.bundles.find((b) => b.id === params.get("bundle"));
  const [at, setStep] = useState(params.get("class") || (presetBundle && presetBundle.class_ids.length === 1) ? 1 : 0);
  const [classId, setClassId] = useState(params.get("class") ?? presetBundle?.class_ids[0] ?? "");
  const [programmeId, setProgrammeId] = useState("");
  const [mode, setMode] = useState<"bundle" | "subjects">(params.get("mode") === "subjects" ? "subjects" : "bundle");
  const [bundleId, setBundleId] = useState(presetBundle?.id ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reg, setReg] = useState<VacationRegistrationRow | null>(null);
  const [saving, setSaving] = useState(false);
  // Kept here so it stays while the student signs in or changes their choice. A shared link brings the code.
  const [referral, setReferral] = useState<ReferralAnswers>({ code: params.get("ref") ?? "", heardFrom: "", other: "" });
  const referralValid = useReferralCheck(country?.code, referral.code);

  if (state.pending || state.error) return <div className="p-8"><PageLoading state={state} /></div>;
  if (!country || !page) return <EmptyState title="Registration isn't open right now" description="Check back before the next school vacation." className="m-8" />;

  const ended = registrationEnded(page);
  if (ended && mine.isLoading) return <div className="p-8"><PageLoading state={loadState(true, { isPending: true, data: undefined, error: null, refetch: mine.refetch })} /></div>;

  // A student has one registration per batch (spec section 49.1.4): an unpaid one is
  // picked up at payment; a paid, refunded or group one can't be changed here.
  const existing = reg ? undefined : (mine.data ?? []).find((r) => r.session_id === page.session.id && r.status !== "cancelled");
  if (existing && (existing.status !== "awaiting_payment" || existing.bulk_order_id))
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle>{`You're already registered for ${page.session.name}`}</CardTitle>
            <CardDescription>
              {existing.status === "paid" && existing.amount_minor === 0 && !ended ? "You're registered, with nothing to pay. You can still add subjects; you pay only for those with a fee." : existing.status === "paid" ? "Your registration is paid. To change your subjects, ask the coordinator." : existing.status === "refunded" ? "Your registration for this batch was refunded." : "You were registered in a group. The person who registered the group pays for it."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <LinkButton href="/vacation/mine">My Vacation Classes</LinkButton>
            {/* Placed for free: they can still add subjects, and pay for what they add. */}
            {existing.status === "paid" && existing.amount_minor === 0 && !existing.bulk_order_id && !ended && (
              <Button
                variant="outline"
                title="Add or change subjects. You pay only for subjects with a fee."
                onClick={() => {
                  setClassId(existing.choice_class_id ?? existing.class_id ?? "");
                  setMode(existing.bundle_id ? "bundle" : "subjects");
                  setBundleId(existing.bundle_id ?? "");
                  setProgrammeId(existing.programme_id ?? "");
                  setPicked(new Set(existing.bundle_id ? [] : existing.subject_ids));
                  setReg(existing);
                  setStep(1);
                }}
              >
                <ArrowLeft /> Change my choice
              </Button>
            )}
          </CardContent>
        </Card>
      </main>
    );
  const resuming = !reg && existing ? existing : null;
  if (resuming)
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-bold sm:text-3xl">{`Finish paying — ${page.session.name}`}</h1>
        <p className="mt-1 text-muted-foreground">
          {[resuming.class_name, resuming.programme_name].filter(Boolean).join(" · ")} · {resuming.bundle_name ?? resuming.subject_names.join(", ")}
        </p>
        {ended ? <p className="mt-1 mb-6 text-sm text-muted-foreground">Registration has ended, so your choice can&apos;t be changed. You can still pay for it.</p> : <Button
          variant="outline"
          size="sm"
          className="mt-3 mb-6"
          title="Go back to the subjects and change what you chose. You pay for the new choice."
          onClick={() => {
            setClassId(resuming.choice_class_id ?? resuming.class_id ?? "");
            setMode(resuming.bundle_id ? "bundle" : "subjects");
            setBundleId(resuming.bundle_id ?? "");
            setProgrammeId(resuming.programme_id ?? "");
            setPicked(new Set(resuming.bundle_id ? [] : resuming.subject_ids));
            setReg(resuming);
            setStep(1);
          }}
        >
          <ArrowLeft /> Change my choice
        </Button>}
        <PaymentStep
          page={page}
          country={country}
          reg={resuming}
          onPaid={(paid) => {
            setReg(paid);
            setStep(4);
          }}
        />
      </main>
    );
  // Only a registration already started here goes on.
  if (ended && !reg) return <RegistrationEnded page={page} signIn={!me} className="m-8" />;

  const money = (minor: number) => fmtMoney(minor / 100, page.currency);
  const alreadyPaid = new Set((mine.data ?? []).filter((r) => r.session_id === page.session.id && r.status === "paid").flatMap((r) => r.subject_ids));
  const cls = page.classes.find((c) => c.id === classId);
  const programmes = cls?.asks_programme ? (page.programmes ?? []).filter((p) => !cls.programme_ids || cls.programme_ids.includes(p.id)) : [];
  const programme = programmes.find((p) => p.id === programmeId);
  // A link that already chose the year group still stops for the programme.
  const step = at === 1 && programmes.length > 0 && !programme ? 0 : at;
  const bundles = classId ? page.bundles.filter((b) => b.class_ids.length === 0 || b.class_ids.includes(classId)) : [];
  const subjects = classId ? page.subjects.filter((s) => page.prices.some((p) => p.subject_id === s.id && (p.class_ids.length === 0 || p.class_ids.includes(classId)))) : [];
  // Compulsory subjects are always in, and the batch may need a minimum number (spec section 49.1.3; cpback VacationQuote).
  const bundle = mode === "bundle" ? bundles.find((b) => b.id === bundleId) : undefined;
  const quote = selection({ prices: rulesOf(page), classId, bundleSubjectIds: bundle ? bundle.subject_ids : null, picked: mode === "subjects" ? [...picked] : [], minSubjects: page.min_subjects ?? 1 });
  const compulsory = new Set(quote.compulsoryIds);
  const hasPick = mode === "bundle" ? !!bundle : picked.size > 0 || compulsory.size > 0;
  const chosenIds = hasPick ? quote.subjectIds : [];
  const canContinue = step === 0 ? !!cls && (programmes.length === 0 || !!programme) : step === 1 ? hasPick && quote.short === 0 : true;
  // Back from payment: the registration exists, so the new choice replaces its subjects and price.
  const saveChoice = async () => {
    if (!reg) return;
    setSaving(true);
    try {
      const changed = await changeVacationChoice(reg.id, {
        class_id: classId,
        programme_id: programme?.id ?? null,
        bundle_id: mode === "bundle" ? bundleId : null,
        subject_ids: mode === "subjects" ? [...picked].filter((id) => !alreadyPaid.has(id)) : undefined,
      });
      setReg(changed);
      setStep(changed.status === "paid" ? 4 : 3);
    } catch (e) {
      toast.error(errorText(e, "Your choice couldn't be saved. Try again."));
    } finally {
      setSaving(false);
    }
  };
  const isStaff = me && me.portal !== "student";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold sm:text-3xl">Register — {page.session.name}</h1>
      <p className="mt-1 text-muted-foreground">{`Vacation Classes in ${country.name}`}</p>
      <p className="mt-2 text-sm">
        Registering several students? <Link href="/vacation/register-group" className="font-medium text-primary underline-offset-4 hover:underline">Register a group</Link>
      </p>
      <ol className="mt-4 mb-6 flex flex-wrap items-center gap-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("flex size-6 items-center justify-center rounded-full border text-xs", i < step && "border-primary bg-primary text-primary-foreground", i === step && "border-primary text-primary")}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
            <span className={i === step ? "font-medium" : "text-muted-foreground"}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px w-5 bg-border" />}
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
        <div>
          {step === 0 && (
            <YearGroupStep
              groups={page.classes.map((c) => ({ id: c.id, name: c.name, subjects: subjectsFor(page, c.id).length, bundles: page.bundles.filter((b) => b.class_ids.length === 0 || b.class_ids.includes(c.id)).length }))}
              value={classId}
              onChange={(id) => (setClassId(id), setBundleId(""), setPicked(new Set()))}
              programmes={programmes}
              programmeId={programmeId}
              onProgramme={setProgrammeId}
            />
          )}

          {step === 1 && (
            <Tabs value={mode} onValueChange={(m) => setMode(m as "bundle" | "subjects")}>
              <TabsList className="mb-4">
                <TabsTrigger value="bundle">Choose a bundle</TabsTrigger>
                <TabsTrigger value="subjects">Pick subjects</TabsTrigger>
              </TabsList>
              <TabsContent value="bundle" className="grid gap-3 sm:grid-cols-2">
                {bundles.length === 0 && <p className="text-sm text-muted-foreground">No bundles for {cls?.name} — pick subjects instead.</p>}
                {bundles.map((b) => {
                  const overlap = b.subject_ids.filter((id) => alreadyPaid.has(id)).length;
                  const bq = selection({ prices: rulesOf(page), classId, bundleSubjectIds: b.subject_ids });
                  return (
                    <BundleCard
                      key={b.id}
                      name={b.name}
                      featured={b.featured}
                      subjects={b.subject_ids.map((id) => page.subjects.find((x) => x.id === id)?.name ?? "")}
                      price={money(bq.bundleTotal ?? b.price_minor)}
                      extra={bq.extraIds.length > 0 ? `+ compulsory ${bq.extraIds.map((id) => page.subjects.find((x) => x.id === id)?.name).join(", ")}: ${money(bq.total - (bq.bundleTotal ?? 0))}` : null}
                      overlap={overlap}
                      selected={bundleId === b.id}
                      disabled={overlap === b.subject_ids.length}
                      onSelect={() => setBundleId(b.id)}
                    />
                  );
                })}
              </TabsContent>
              <TabsContent value="subjects">
                <SubjectList subjects={subjects.map((s) => ({ ...s, programmeId: s.programme_id }))} programmeId={programme?.id ?? ""}>
                  {(s) => {
                    const paid = alreadyPaid.has(s.id);
                    const fee = page.prices.find((p) => p.subject_id === s.id)?.fee_minor ?? 0;
                    const must = compulsory.has(s.id);
                    return (
                      <label key={s.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", (picked.has(s.id) || must) && "border-primary bg-primary/5", (paid || must) && "cursor-not-allowed", paid && "opacity-60")}>
                        <Checkbox disabled={paid || must} checked={must || picked.has(s.id)} onCheckedChange={(c) => setPicked((p) => { const n = new Set(p); if (c) n.add(s.id); else n.delete(s.id); return n; })} />
                        <span className="size-2.5 rounded-full" style={{ background: s.color ?? undefined }} />
                        <span className="flex-1 text-sm font-medium">
                          {s.name}
                          {must && <Badge variant="secondary" className="ml-2">Compulsory</Badge>}
                        </span>
                        <span className="text-sm tabular-nums">{paid ? "Registered" : money(fee)}</span>
                      </label>
                    );
                  }}
                </SubjectList>
              </TabsContent>
            </Tabs>
          )}

          {step === 2 && (
            <AccountStep
              page={page}
              countryCode={country.code}
              examName={page.exam_number_name}
              referral={referral}
              setReferral={setReferral}
              referralValid={referralValid}
              isStaff={!!isStaff}
              free={hasPick && quote.total === 0}
              onReady={async (input) => {
                try {
                  const created = await startVacationRegistration({
                    country: country.code,
                    class_id: classId,
                    programme_id: programme?.id ?? null,
                    bundle_id: mode === "bundle" ? bundleId : null,
                    subject_ids: mode === "subjects" ? [...picked].filter((id) => !alreadyPaid.has(id)) : undefined,
                    referral_code: referral.code.trim() || null,
                    heard_from: referral.heardFrom || null,
                    heard_from_other: referral.heardFrom === "other" ? referral.other.trim() || null : null,
                    new_student: input,
                  });
                  setReg(created);
                  // Nothing to pay (free subjects only): the server has placed them already.
                  setStep(created.status === "paid" ? 4 : 3);
                } catch (e) {
                  toast.error(e instanceof ApiError ? e.message : "The registration couldn't be started.");
                }
              }}
            />
          )}

          {step === 3 && reg && (
            <PaymentStep
              page={page}
              country={country}
              reg={reg}
              onPaid={(paid) => {
                setReg(paid);
                setStep(4);
              }}
            />
          )}

          {step === 4 && reg && <Receipt reg={reg} money={money} onGo={() => router.push(reg.join_code_waiting || reg.join_code ? "/vacation/join" : "/student/dashboard")} />}
        </div>

        {step < 4 && (
          <Card className="self-start lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>Your selection</CardTitle>
              <CardDescription>{cls ? <span data-no-translate>{[cls.name, programme?.name].filter(Boolean).join(" · ")}</span> : "Choose a year group"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {mode === "bundle" && bundleId && <p className="font-medium">{bundles.find((b) => b.id === bundleId)?.name}</p>}
              <ul className="space-y-1">
                {chosenIds.map((id) => (
                  <li key={id} className="flex justify-between gap-2">
                    <span className={cn(alreadyPaid.has(id) && "line-through text-muted-foreground")}>
                      {page.subjects.find((x) => x.id === id)?.name}
                      {compulsory.has(id) && <span className="ml-1 text-xs text-muted-foreground">(compulsory)</span>}
                    </span>
                    {(mode === "subjects" || quote.extraIds.includes(id)) && <span className="tabular-nums">{money(page.prices.find((p) => p.subject_id === id)?.fee_minor ?? 0)}</span>}
                  </li>
                ))}
                {chosenIds.length === 0 && <li className="text-muted-foreground">Nothing selected yet</li>}
              </ul>
              {step === 1 && hasPick && quote.short > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{shortText(page.min_subjects ?? 1, quote.short)}</p>}
              <p className="flex justify-between border-t pt-3 text-lg font-bold">
                <span>Total</span>
                <span>{money(step >= 3 && reg ? reg.amount_minor : hasPick ? quote.total : 0)}</span>
              </p>
              {step < 2 && (
                <div className="flex gap-2 pt-2">
                  {step > 0 && (
                    <Button variant="outline" onClick={() => setStep(step - 1)}>
                      <ArrowLeft /> Back
                    </Button>
                  )}
                  <Button className="flex-1" disabled={!canContinue || saving} onClick={() => (reg && step === 1 ? void saveChoice() : setStep(step + 1))}>
                    {saving ? "Saving…" : reg && step === 1 ? (hasPick && quote.total === 0 ? "Register" : "Save and pay") : "Continue"} <ArrowRight />
                  </Button>
                </div>
              )}
              {step === 2 && (
                <Button variant="ghost" size="sm" onClick={() => setStep(1)} title="Go back to the subjects">
                  <ArrowLeft /> Change subjects
                </Button>
              )}
              {step === 3 && reg && (
                <Button variant="ghost" size="sm" onClick={() => setStep(1)} title="Go back to the subjects and change what you chose. You pay for the new choice.">
                  <ArrowLeft /> Change my choice
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}

function subjectsFor(page: VacationCataloguePage, classId: string) {
  return page.subjects.filter((s) => page.prices.some((p) => p.subject_id === s.id && (p.class_ids.length === 0 || p.class_ids.includes(classId))));
}

/** The catalogue's fees as the shared registration rules read them (lib/vacation-rules.ts). */
function rulesOf(page: VacationCataloguePage): FeeRule[] {
  return page.prices.map((p) => ({ subjectId: p.subject_id, fee: p.fee_minor, compulsory: p.compulsory ?? false, classIds: p.class_ids }));
}

function AccountStep({
  page,
  countryCode,
  examName,
  isStaff,
  free,
  referral,
  setReferral,
  referralValid,
  onReady,
}: {
  page: VacationCataloguePage;
  countryCode: string;
  /** What this country's Vacation Classes call the junior high exam number. */
  examName: string | null | undefined;
  isStaff: boolean;
  /** The choice costs nothing: the last button registers instead of going to payment. */
  free: boolean;
  referral: ReferralAnswers;
  setReferral: (value: ReferralAnswers) => void;
  /** Whether the code can be used; null = not known yet (the server checks again). */
  referralValid: boolean | null;
  onReady: (input?: {
    first_name: string;
    middle_name?: string | null;
    last_name: string;
    gender: "M" | "F";
    date_of_birth?: string | null;
    email: string;
    phone: string;
    home_school_type: "Primary" | "JHS" | "SHS";
    home_school_id?: string | null;
    home_school_name?: string | null;
    guardian_name: string;
    guardian_phone: string;
    jhs_index_number?: string | null;
    admission_year?: number | null;
    password: string;
  }) => Promise<void>;
}) {
  const me = useCurrentUser();
  const remember = useRememberMe();
  const refreshMe = useRefreshMe();
  const client = useQueryClient();
  const platform = usePlatformInfo();
  const supportEmail = useSupportEmail();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [who, setWho] = useState<"new" | "existing" | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [n, setN] = useState<NewStudent>({ firstName: "", middleName: "", lastName: "", gender: "", email: "", phone: "", dateOfBirth: "", currentSchool: "", guardianName: "", guardianPhone: "", password: "" });
  const exam = examNumberOf(countryCode.toLowerCase(), examName);
  const schools = useVacationSchools(countryCode, n.currentSchoolType ?? null);
  // Before the early returns: hooks run in the same order every time. Signed in, there is nothing to check.
  const emailTaken = useVacationEmailTaken(me ? "" : n.email);

  if (me && !isStaff) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>We&apos;ve picked these up from your account — nothing to fill in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label="Name" value={me.user.name} />
          <Row label="Email" value={me.user.email ?? "—"} />
          <Row label="Username" value={me.user.username ?? "—"} />
          <ReferralFields className="pt-3" value={referral} valid={referralValid} onChange={setReferral} />
          <Button className="mt-3 w-full" disabled={busy || referralValid === false} onClick={() => (setBusy(true), onReady().finally(() => setBusy(false)))}>
            {free ? "Register" : "Continue to payment"} <ArrowRight />
          </Button>
          <LegalNotice />
          <button
            className="w-full text-center text-xs text-muted-foreground underline"
            onClick={() => {
              void signOut(client);
            }}
          >
            Not you? Sign out
          </button>
        </CardContent>
      </Card>
    );
  }
  if (isStaff)
    return (
      <Alert>
        <AlertDescription>
          You&apos;re signed in as {me?.user.name} ({me?.roles[0]?.name}). Vacation registration is for students — sign out to register a student.
          <Button size="sm" variant="outline" className="mt-2" onClick={() => void signOut(client)}>
            Sign out
          </Button>
        </AlertDescription>
      </Alert>
    );

  const set = (k: keyof NewStudent, val: string) => (setN((x) => ({ ...x, [k]: val })), setErr(null));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Do you have an account?">
        <PathCard selected={who === "new"} onSelect={() => (setWho("new"), setErr(null))} tone="brand" icon={UserPlus} title="I'm new here" text="First time with Katon360 Classroom? Create your account in about 2 minutes." />
        <PathCard selected={who === "existing"} onSelect={() => (setWho("existing"), setErr(null))} tone="sky" icon={LogIn} title="I already have an account" text="From your school or an earlier vacation. Sign in and your details are filled in for you." />
      </div>
      {who === null && <p className="text-center text-sm text-muted-foreground">Choose one to continue.</p>}
      {who === "existing" && (
        <Card className="border-t-4 border-t-sky-600">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LogIn className="size-5 text-sky-600" /> Sign in to your account
            </CardTitle>
            <CardDescription>Use the account from your school or a previous vacation. Your details are picked up — you only pay the fee.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Email or username" htmlFor="ex-email">
              <Input id="ex-email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => (setEmail(e.target.value), setErr(null))} />
            </Field>
            <Field label="Password" htmlFor="ex-pw">
              <Input id="ex-pw" type="password" value={password} onChange={(e) => (setPassword(e.target.value), setErr(null))} />
            </Field>
            {/* A new tab, so this registration page is still here, as it was, after the reset. */}
            <p className="-mt-1 text-right text-xs">
              <a href="/forgot-password" target="_blank" rel="noopener" className="text-primary hover:underline">
                Forgot password?
              </a>
            </p>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Button
              className="w-full bg-sky-600 text-white hover:bg-sky-500"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await signIn(email, password);
                  if (res.status === "two_factor") return setErr("This account uses two-step sign-in. Sign in from the sign-in page, then come back.");
                  remember(res.me);
                  toast.success("Signed in — details picked up");
                } catch (e) {
                  setErr(e instanceof ApiError ? e.message : "Sign-in failed.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Sign in
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              No account yet?{" "}
              <button className="text-primary underline" onClick={() => setWho("new")}>
                Register as a new student
              </button>
            </p>
          </CardContent>
        </Card>
      )}
      {who === "new" && (
        <Card className="border-t-4 border-t-primary">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="size-5 text-primary" /> Create your account
            </CardTitle>
            <CardDescription>You&apos;ll use this to join {page.school.name}.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <NameFields id="vac-name" className="sm:col-span-2" bind={(part) => ({ className: "uppercase", value: n[NAME_KEYS[part]] ?? "", onChange: (e) => set(NAME_KEYS[part], e.target.value) })} />
            <Field label="Email" required error={emailTaken ? "An account with this email already exists." : undefined}>
              <Input type="email" autoComplete="email" value={n.email} onChange={(e) => set("email", e.target.value)} aria-invalid={emailTaken} />
              {emailTaken && (
                <button type="button" className="text-xs text-primary underline" onClick={() => (setEmail(n.email.trim()), setWho("existing"))}>
                  Sign in with it instead
                </button>
              )}
            </Field>
            <Field label="Phone" required>
              <Input type="tel" value={n.phone} onChange={(e) => set("phone", e.target.value)} placeholder="024 000 0000" />
            </Field>
            <Field label="Gender" required>
              {/* No default: the student says which. */}
              <AppSelect value={n.gender || null} onChange={(g) => set("gender", g)} placeholder="Select gender" options={[{ value: "F", label: "Female" }, { value: "M", label: "Male" }]} />
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={n.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
            </Field>
            <Field label="Current school level" required>
              <AppSelect
                value={n.currentSchoolType ?? ""}
                onChange={(v) => (setN((x) => ({ ...x, currentSchoolType: v as SchoolType, currentSchoolId: undefined, currentSchool: "" })), setErr(null))}
                options={STUDENT_SCHOOL_LEVELS.map((t) => ({ value: t, label: CATEGORY_LABEL[t] }))}
                placeholder="Basic, JHS or SHS"
              />
            </Field>
            <Field label="Current school" hint="Optional">
              <AppSelect
                value={n.currentSchoolId ?? ""}
                onChange={(id) => {
                  const school = schools.data?.find((s) => s.id === id);
                  setN((x) => ({ ...x, currentSchoolId: id || undefined, currentSchool: school?.name ?? "" }));
                }}
                options={(schools.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                placeholder={n.currentSchoolType ? "Search schools…" : "Select your school level first"}
              />
            </Field>
            <p className="sm:col-span-2 text-xs text-muted-foreground">
              School not listed? Contact {platform.name} support{supportEmail ? ` at ${supportEmail}` : ""}. You can still continue registering.
            </p>
            {(n.currentSchoolType === "JHS" || n.currentSchoolType === "SHS") && <ExamNumberField exam={exam} level={n.currentSchoolType} value={n.jhsIndexNumber ?? ""} onChange={(v) => set("jhsIndexNumber", v)} year={n.admissionYear ?? ""} onYear={(v) => set("admissionYear", v)} />}
            <Field label="Parent / guardian name" required>
              <Input className="uppercase" value={n.guardianName} onChange={(e) => set("guardianName", e.target.value)} />
            </Field>
            <Field label="Parent / guardian phone" required>
              <Input type="tel" value={n.guardianPhone} onChange={(e) => set("guardianPhone", e.target.value)} />
            </Field>
            <ReferralFields className="sm:col-span-2" value={referral} valid={referralValid} onChange={setReferral} />
            <NewPasswordFields id="vac" className="sm:col-span-2" password={n.password} confirm={confirm} onPassword={(v) => set("password", v)} onConfirm={(v) => (setConfirm(v), setErr(null))} person={n} />
            {err && <p className="text-sm text-destructive sm:col-span-2">{err}</p>}
            <Button
              className="sm:col-span-2"
              disabled={busy}
              onClick={async () => {
                if (!n.firstName.trim() || !n.lastName.trim()) return setErr("Enter your name");
                if (!/^\S+@\S+\.\S+$/.test(n.email)) return setErr("Enter a valid email");
                if (!/^\+?[\d\s]{9,16}$/.test(n.phone)) return setErr("Enter a valid phone number");
                if (!n.gender) return setErr("Select your gender");
                const gender = n.gender;
                if (!n.currentSchoolType || !["Primary", "JHS", "SHS"].includes(n.currentSchoolType)) return setErr("Select the level of your current school (Basic, JHS or SHS)");
                if (!n.guardianName.trim() || !/^\+?[\d\s]{9,16}$/.test(n.guardianPhone)) return setErr("Enter your parent/guardian's name and phone");
                if (emailTaken) return setErr("An account with this email already exists. Sign in instead.");
                const examTyped = examAnswers(exam, n.currentSchoolType, n.jhsIndexNumber, n.admissionYear);
                if (examTyped.problem) return setErr(examTyped.problem);
                const pwProblem = newPasswordProblem(n.password, confirm, n);
                if (pwProblem) return setErr(pwProblem);
                if (referralValid === false) return setErr("We don't know this referral code. Check it, or leave it empty.");
                setBusy(true);
                try {
                  await onReady({
                    // Kept in capitals, as the form shows them (spec section 49.1.4).
                    first_name: n.firstName.trim().toUpperCase(),
                    middle_name: n.middleName.trim().toUpperCase() || null,
                    last_name: n.lastName.trim().toUpperCase(),
                    gender,
                    date_of_birth: n.dateOfBirth || null,
                    email: n.email.trim(),
                    phone: n.phone.trim(),
                    home_school_type: n.currentSchoolType as "Primary" | "JHS" | "SHS",
                    home_school_id: n.currentSchoolId ?? null,
                    home_school_name: n.currentSchool || null,
                    guardian_name: n.guardianName.trim().toUpperCase(),
                    guardian_phone: n.guardianPhone.trim(),
                    jhs_index_number: examTyped.number ?? null,
                    admission_year: examTyped.admissionYear ?? null,
                    password: n.password,
                  });
                  await refreshMe();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {free ? "Register" : "Continue to payment"} <ArrowRight />
            </Button>
            <LegalNotice />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function PathCard({ selected, onSelect, tone, icon: Icon, title, text }: { selected: boolean; onSelect: () => void; tone: "brand" | "sky"; icon: React.ElementType; title: string; text: string }) {
  const t =
    tone === "brand"
      ? { ring: "border-primary bg-primary/5 ring-2 ring-primary/30", hover: "hover:border-primary/60", chip: "bg-primary text-primary-foreground", icon: "bg-primary/15 text-primary", check: "text-primary" }
      : { ring: "border-sky-600 bg-sky-500/5 ring-2 ring-sky-500/30", hover: "hover:border-sky-400", chip: "bg-sky-600 text-white", icon: "bg-sky-500/15 text-sky-600", check: "text-sky-600" };
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className={cn("relative flex items-start gap-3 rounded-xl border-2 p-4 pr-10 text-left transition-colors", t.hover, selected && t.ring)}>
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", selected ? t.chip : t.icon)}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-base font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
      </span>
      {selected && <CheckCircle2 className={cn("absolute top-3 right-3 size-5", t.check)} />}
    </button>
  );
}

const MOMO_EXAMPLE: Record<string, string> = { gh: "024 123 4567", mz: "84 123 4567" };
const MOMO_COLOUR: Partial<Record<PaymentMethod, string>> = { momo_mtn: "text-yellow-500", momo_telecel: "text-red-500", momo_airteltigo: "text-blue-500", mpesa: "text-red-600", emola: "text-orange-500", mkesh: "text-sky-600" };

function PaymentStep({ page, country, reg, onPaid }: { page: VacationCataloguePage; country: Country; reg: VacationRegistrationRow; onPaid: (r: VacationRegistrationRow) => void }) {
  const money = (minor: number) => fmtMoney(minor / 100, page.currency);
  const methods = page.payment_methods;
  const [method, setMethod] = useState<PaymentMethod>(methods[0]!);
  const [typed, setPhone] = useState("");
  // With Paystack test keys only Paystack's test number works, so it is filled in and locked (spec section 49.1.4).
  const testPhone = page.test_phone ?? null;
  const phone = testPhone ?? typed;
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const momo = isMobileMoney(method);
  const hostedCard = page.card_checkout === "hosted";
  const example = MOMO_EXAMPLE[country.id] ?? `${country.dialCode} …`;
  const refreshMe = useRefreshMe();

  const pay = async () => {
    if (momo && !momoNumberOk(country, phone)) return setErr(`Enter your ${PAYMENT_LABEL[method]} number, e.g. ${example}`);
    if (!momo && !hostedCard && (card.number.replace(/\s/g, "").length < 15 || !/^\d{2}\/\d{2}$/.test(card.expiry) || card.cvc.length < 3)) return setErr("Check your card details");
    setErr(null);
    setBusy(true);
    try {
      let paid = await payVacationRegistration(reg.id, { method: method as Exclude<PaymentMethod, "cash">, phone: momo ? phone : undefined, card_last4: momo || hostedCard ? undefined : card.number.replace(/\s/g, "").slice(-4) });
      await refreshMe();
      if (paid.checkout_url) {
        window.location.assign(paid.checkout_url);
        return;
      }
      if (paid.payment_status && paid.payment_status !== "succeeded") {
        for (let i = 0; i < 40 && paid.status !== "paid" && paid.latest_payment?.status !== "failed"; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          paid = await getVacationRegistration(reg.id);
        }
        if (paid.status !== "paid") {
          setErr(
            paid.latest_payment?.status === "failed"
              ? "The payment wasn't approved. Check the number and try again, or choose another way to pay."
              : paid.payment_display || "Payment is waiting to be confirmed. Keep this page open, or come back after you approve it on your phone. You can also finish it later from My Vacation Classes.",
          );
          return;
        }
      }
      onPaid(paid);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "The payment couldn't be taken.");
    } finally {
      setBusy(false);
    }
  };

  // Nothing to pay (free subjects only): no payment form. Opening the registration places the student (cpback ConfirmPayment::free).
  if (reg.amount_minor === 0)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nothing to pay</CardTitle>
          <CardDescription>Your choice is free. Finish registering to take your place.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button
            className="w-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                const placed = await getVacationRegistration(reg.id);
                await refreshMe();
                if (placed.status === "paid") onPaid(placed);
                else setErr("Your registration couldn't be finished. Try again in a moment.");
              } catch (e) {
                setErr(errorText(e, "Your registration couldn't be finished. Try again in a moment."));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Finishing…" : "Finish registering"} <ArrowRight />
          </Button>
        </CardContent>
      </Card>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pay {money(reg.amount_minor)}</CardTitle>
        <CardDescription>Your registration is saved. You&apos;re placed in your class as soon as payment is confirmed, if a place is free.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          {methods.map((m) => (
            <button key={m} onClick={() => setMethod(m)} className={cn("flex items-center gap-3 rounded-lg border p-3 text-left text-sm", method === m && "border-primary bg-primary/5 ring-2 ring-primary/30")}>
              {m === "card" ? <CreditCard className="size-5" /> : <Smartphone className={cn("size-5", MOMO_COLOUR[m])} />}
              {PAYMENT_LABEL[m]}
            </button>
          ))}
        </div>
        {momo ? (
          <Field label={`${PAYMENT_LABEL[method]} number`} htmlFor="pay-phone">
            <Input id="pay-phone" type="tel" value={phone} readOnly={!!testPhone} onChange={(e) => setPhone(e.target.value)} placeholder={example} data-no-translate />
            {testPhone && <TestPhoneNote method={method} />}
          </Field>
        ) : hostedCard ? (
          <p className="text-sm text-muted-foreground">You will continue to the payment partner&apos;s card page. Card numbers are not typed here.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px_80px]">
            <Field label="Card number">
              <Input inputMode="numeric" maxLength={19} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="4111111111111111" />
            </Field>
            <Field label="Expiry">
              <Input value={card.expiry} maxLength={5} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setCard({ ...card, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} placeholder="MM/YY" />
            </Field>
            <Field label="CVC">
              <Input inputMode="numeric" maxLength={4} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} placeholder="123" />
            </Field>
          </div>
        )}
        {err && <p className="text-sm text-destructive">{err}</p>}
        {busy && momo && (
          <Alert>
            <Loader2 className="animate-spin" />
            <AlertDescription>A payment prompt was sent to {phone}. Approve it with your PIN…</AlertDescription>
          </Alert>
        )}
        <Button size="lg" className="h-11 w-full bg-primary text-base text-primary-foreground hover:bg-primary/90" disabled={busy} onClick={() => void pay()}>
          {busy ? <Loader2 className="animate-spin" /> : null} Pay {money(reg.amount_minor)}
        </Button>
        <p className="text-center text-xs text-muted-foreground">{page.payment_driver === "paystack" ? "Payment is taken by Paystack. Approve Mobile Money on your phone, or continue to the card page." : page.payment_driver === "saopay" ? "Payment is taken by Sao Pay. Approve Mobile Money on your phone, or continue to the card page." : "On this server, a test payment is confirmed at once. No real money is taken until a payment partner is connected."}</p>
      </CardContent>
    </Card>
  );
}

function Receipt({ reg, money, onGo }: { reg: VacationRegistrationRow; money: (n: number) => string; onGo: () => void }) {
  const platform = usePlatformInfo();
  const data = registrationReceipt(reg, money, { name: platform.name, supportEmail: platform.supportEmail });
  return (
    <div className="space-y-5">
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
        <h2 className="mt-2 text-2xl font-bold">You&apos;re registered!</h2>
        <p className="text-muted-foreground">{reg.amount_minor === 0 ? `Nothing to pay — welcome to Vacation Classes, ${reg.name.split(" ")[0]}.` : `Payment received — welcome to Vacation Classes, ${reg.name.split(" ")[0]}.`}</p>
      </div>
      {reg.join_code && (
        <Alert>
          <AlertDescription>
            Your class is full, so you weren&apos;t placed automatically. Your personal join code is <strong data-no-translate>{reg.join_code}</strong>. Keep it: only you can use it, and only for this batch.
          </AlertDescription>
        </Alert>
      )}
      <GroupLinkButtons links={reg.group_links ?? []} />
      <ReferralShare referral={reg.my_referral} />
      <ReceiptDocument data={data} className="rounded-xl border shadow-xs" />
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <ReceiptActions data={data} className="justify-center" />
        <Button onClick={onGo}>
          {reg.join_code ? "Enter join code" : "Go to Vacation Classes"} <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
