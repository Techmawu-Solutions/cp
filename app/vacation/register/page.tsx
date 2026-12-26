"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CreditCard, Loader2, LogIn, Smartphone, UserPlus } from "lucide-react";
import { ReceiptActions, ReceiptDocument } from "@/components/vacation/receipt";
import { demoReceipt } from "@/lib/vacation-receipt";
import { usePlatformInfo } from "@/lib/sources/platform";
import { toast } from "sonner";
import { errorText } from "@/lib/errors";
import { LegalNotice } from "@/components/legal/legal-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { shortText } from "@/lib/vacation-rules";
import { NewPasswordFields, newPasswordProblem } from "@/components/forms/new-password-fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CATEGORY_LABEL, STUDENT_SCHOOL_LEVELS, categoriesLabel } from "@/lib/school-meta";
import { SchoolNotListed, SchoolPicker } from "@/components/vacation/school-picker";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { PAYMENT_LABEL, changeRegistrationChoice, confirmPayment, findReferralCode, myReferral, placeFree, homeProfile, isMobileMoney, momoNumberOk, moneyOf, paymentMethodsFor, quote, startRegistration, useVacationCatalogue, useVacationCountry, vacationSchoolOfSession, type NewStudentInput } from "@/lib/vacation";
import { countryById, countryIdOf } from "@/lib/data/geography";
import { cleanExamNumber, examNumberOf, examNumberProblem } from "@/lib/exam-number";
import { ExamNumberField } from "@/components/vacation/exam-number-field";
import type { PaymentMethod, SchoolType, VacationRegistration } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SubjectList, YearGroupStep } from "@/components/vacation/registration-choices";
import { BundleCard } from "@/components/vacation/bundle-card";
import { GroupLinkButtons } from "@/components/vacation/group-links";
import { ReferralFields, ReferralShare } from "@/components/vacation/referral";
import { cleanCode, type ReferralAnswers } from "@/lib/referrals";
import { studentClassName } from "@/lib/vacation-overflow";
import { groupLinksFor } from "@/lib/group-links";
import type { DB } from "@/lib/data/seed";
import { API_MODE } from "@/lib/api/mode";
import { ServerVacationRegister } from "@/components/vacation/server-register";

const STEPS = ["Year group", "Subjects", "Account", "Payment", "Done"] as const;

export default function VacationRegisterPage() {
  return API_MODE ? (
    <ServerVacationRegister />
  ) : (
    <Suspense>
      <Register />
    </Suspense>
  );
}

function Register() {
  const params = useSearchParams();
  const router = useRouter();
  const { country } = useVacationCountry();
  const v = useVacationCatalogue(country?.id);
  const db = useStore();
  const fmtGhs = v.money;
  const me = useCurrentUser();
  const presetBundle = v.bundles.find((b) => b.id === params.get("bundle"));
  const [at, setStep] = useState(params.get("class") || (presetBundle && presetBundle.classIds.length === 1) ? 1 : 0);
  const [classId, setClassId] = useState(params.get("class") ?? presetBundle?.classIds[0] ?? "");
  const [programmeId, setProgrammeId] = useState("");
  const [mode, setMode] = useState<"bundle" | "subjects">(params.get("mode") === "subjects" ? "subjects" : "bundle");
  const [bundleId, setBundleId] = useState(presetBundle?.id ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reg, setReg] = useState<VacationRegistration | null>(null);
  // Kept here so it stays while the student signs in or changes their choice. A shared link brings the code.
  const [referral, setReferral] = useState<ReferralAnswers>({ code: params.get("ref") ?? "", heardFrom: "", other: "" });
  const referralValid = cleanCode(referral.code).length < 4 ? null : !!findReferralCode(db.vacationReferralCodes, v.school?.id, referral.code);

  // Subjects this person already paid for in this session are excluded (spec: no double charging).
  const alreadyPaid = useMemo(() => new Set(db.vacationRegistrations.filter((r) => r.userId === me?.user.id && r.sessionId === v.session?.id && r.status === "paid").flatMap((r) => r.subjectIds)), [db.vacationRegistrations, me, v.session]);
  const cls = v.classes.find((c) => c.id === classId);
  const programmes = cls ? v.programmesFor(cls) : [];
  const programme = programmes.find((p) => p.id === programmeId);
  // A link that already chose the year group still stops for the programme.
  const step = at === 1 && programmes.length > 0 && !programme ? 0 : at;
  const bundles = classId ? v.bundlesFor(classId) : [];
  const subjects = classId ? v.subjectsFor(classId) : [];
  // Compulsory subjects are always in, and the batch may need a minimum number (spec section 49.1.3).
  const hasPick = mode === "bundle" ? !!bundles.find((b) => b.id === bundleId) : picked.size > 0;
  const q = quote(db, mode === "bundle" ? { bundleId: bundles.some((b) => b.id === bundleId) ? bundleId : undefined, subjectIds: [], classId } : { subjectIds: [...picked], classId });
  const compulsory = new Set(q.compulsoryIds);
  const chosenIds = hasPick || compulsory.size > 0 ? q.subjectIds : [];
  const canContinue = step === 0 ? !!cls && (programmes.length === 0 || !!programme) : step === 1 ? (hasPick || (mode === "subjects" && compulsory.size > 0)) && q.short === 0 : true;

  if (!v.session || !v.school) return <p className="p-8 text-center text-muted-foreground">Registration isn&apos;t open right now.</p>;
  const isStaff = me && me.portal !== "student";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold sm:text-3xl">Register — {v.session.name}</h1>
      {country && <p className="mt-1 text-muted-foreground">{`Vacation Classes in ${country.name}`}</p>}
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
              groups={v.classes.map((c) => ({ id: c.id, name: c.name, subjects: v.subjectsFor(c.id).length, bundles: v.bundlesFor(c.id).length }))}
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
                  const bq = quote(db, { bundleId: b.id, subjectIds: [], classId });
                  const overlap = b.subjectIds.filter((id) => alreadyPaid.has(id)).length;
                  return (
                    <BundleCard
                      key={b.id}
                      name={b.name}
                      featured={b.featured}
                      subjects={b.subjectIds.map((id) => v.subjects.find((x) => x.id === id)?.name ?? "")}
                      price={fmtGhs(bq.bundleTotal ?? bq.total)}
                      extra={bq.extraIds.length > 0 ? `+ compulsory ${bq.extraIds.map((id) => v.subjects.find((x) => x.id === id)?.name).join(", ")}: ${fmtGhs(bq.total - (bq.bundleTotal ?? 0))}` : null}
                      overlap={overlap}
                      selected={bundleId === b.id}
                      disabled={overlap === b.subjectIds.length}
                      onSelect={() => setBundleId(b.id)}
                    />
                  );
                })}
              </TabsContent>
              <TabsContent value="subjects">
                <SubjectList subjects={subjects} programmeId={programme?.id ?? ""}>
                  {(s) => {
                    const paid = alreadyPaid.has(s.id);
                    const must = compulsory.has(s.id);
                    return (
                      <label key={s.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", (picked.has(s.id) || must) && "border-primary bg-primary/5", (paid || must) && "cursor-not-allowed", paid && "opacity-60")}>
                        <Checkbox disabled={paid || must} checked={must || picked.has(s.id)} onCheckedChange={(c) => setPicked((p) => { const n = new Set(p); if (c) n.add(s.id); else n.delete(s.id); return n; })} />
                        <span className="size-2.5 rounded-full" style={{ background: s.color }} />
                        <span className="flex-1 text-sm font-medium">
                          {s.name}
                          {must && <Badge variant="secondary" className="ml-2">Compulsory</Badge>}
                        </span>
                        <span className="text-sm tabular-nums">{paid ? "Registered" : fmtGhs(v.priceOf(s.id))}</span>
                      </label>
                    );
                  }}
                </SubjectList>
              </TabsContent>
            </Tabs>
          )}

          {step === 2 && (
            <AccountStep
              schoolName={v.school.name}
              countryId={country?.id}
              referral={referral}
              setReferral={setReferral}
              referralValid={referralValid}
              isStaff={!!isStaff}
              free={chosenIds.length > 0 && q.total === 0}
              onReady={(input) => {
                let r: VacationRegistration;
                try {
                  r = startRegistration({ referral, sessionId: v.session!.id, classId, programmeId: programme?.id, bundleId: mode === "bundle" ? bundleId : undefined, subjectIds: chosenIds.filter((id) => !alreadyPaid.has(id)), ...input });
                } catch (e) {
                  toast.error(errorText(e, "The registration couldn't be started."));
                  return;
                }
                // Nothing to pay (free subjects only): placed at once, no payment step.
                const placed = r.amount === 0 ? placeFree(r.id) ?? r : r;
                setReg(placed);
                setStep(placed.status === "paid" ? 4 : 3);
              }}
            />
          )}

          {step === 3 && reg && (
            <PaymentStep
              reg={reg}
              onPaid={(paid) => {
                setReg(paid);
                setStep(4);
              }}
            />
          )}

          {step === 4 && reg && <Receipt reg={reg} onGo={() => {
            const st = useStore.getState();
            // New students are signed in automatically; existing ones switch workspace.
            if (st.userId !== reg.userId) useStore.setState({ userId: reg.userId, actingSchoolId: null });
            st.setWorkspace(v.school!.id === db.users.find((u) => u.id === reg.userId)?.schoolId ? null : v.school!.id);
            router.push("/student/dashboard");
          }} />}
        </div>

        {/* Order summary */}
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
                      {v.subjects.find((x) => x.id === id)?.name}
                      {compulsory.has(id) && <span className="ml-1 text-xs text-muted-foreground">(compulsory)</span>}
                    </span>
                    {(mode === "subjects" || q.extraIds.includes(id)) && <span className="tabular-nums">{fmtGhs(v.priceOf(id))}</span>}
                  </li>
                ))}
                {chosenIds.length === 0 && <li className="text-muted-foreground">Nothing selected yet</li>}
              </ul>
              {step === 1 && q.short > 0 && (hasPick || compulsory.size > 0) && <p className="text-xs text-amber-700 dark:text-amber-400">{shortText(q.minSubjects, q.short)}</p>}
              <p className="flex justify-between border-t pt-3 text-lg font-bold">
                <span>Total</span>
                <span>{fmtGhs(step >= 3 && reg ? reg.amount : chosenIds.length > 0 ? q.total : 0)}</span>
              </p>
              {step < 2 && (
                <div className="flex gap-2 pt-2">
                  {step > 0 && (
                    <Button variant="outline" onClick={() => setStep(step - 1)}>
                      <ArrowLeft /> Back
                    </Button>
                  )}
                  <Button
                    className="flex-1"
                    disabled={!canContinue}
                    onClick={() => {
                      if (!(reg && step === 1)) return setStep(step + 1);
                      // Back from payment: the new choice replaces the registration's subjects and price.
                      try {
                        const changed = changeRegistrationChoice(reg.id, { classId, programmeId: programme?.id, bundleId: mode === "bundle" ? bundleId : undefined, subjectIds: chosenIds.filter((id) => !alreadyPaid.has(id)) });
                        setReg(changed);
                        setStep(changed.status === "paid" ? 4 : 3);
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Your choice couldn't be saved.");
                      }
                    }}
                  >
                    {reg && step === 1 ? (q.total === 0 ? "Register" : "Save and pay") : "Continue"} <ArrowRight />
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

/** The new-student form: gender starts empty, so nobody is entered as Female by default. */
type NewStudentForm = Omit<NewStudentInput, "gender"> & { gender: NewStudentInput["gender"] | "" };

/** Existing users sign in and their details are picked up; new students create an account (spec section 49.1.4). */
function AccountStep({ onReady, isStaff, schoolName, countryId, free, referral, setReferral, referralValid }: { referral: ReferralAnswers; setReferral: (value: ReferralAnswers) => void; referralValid: boolean | null; onReady: (a: { existingUserId?: string; newStudent?: NewStudentInput }) => void; isStaff: boolean; schoolName: string; countryId?: string; /** Nothing to pay: the last button registers. */ free: boolean }) {
  const me = useCurrentUser();
  const db = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const exam = examNumberOf(countryId, db.schools.find((s) => s.kind === "vacation" && countryIdOf(s) === countryId)?.examNumberName);
  const [who, setWho] = useState<"new" | "existing" | null>(null);
  const [confirm, setConfirm] = useState("");
  const [n, setN] = useState<NewStudentForm>({ firstName: "", lastName: "", gender: "", email: "", phone: "", dateOfBirth: "", currentSchool: "", currentSchoolType: undefined, guardianName: "", guardianPhone: "", password: "" });

  if (me && !isStaff) {
    const home = homeProfile(db, me.user.id);
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>We&apos;ve picked these up from your account — nothing to fill in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label="Name" value={me.user.name} />
          <Row label="Email" value={me.user.email ?? "—"} />
          {home.school && home.school.kind !== "vacation" && <Row label="School" value={`${home.school.name} · ${categoriesLabel(home.school.categories)}`} />}
          {home.className && <Row label="Class" value={home.className} />}
          {home.student?.guardianName && <Row label="Guardian" value={`${home.student.guardianName} · ${home.student.guardianPhone}`} />}
          <ReferralFields className="pt-3" value={referral} valid={referralValid} onChange={setReferral} />
          <Button className="mt-3 w-full" disabled={referralValid === false} onClick={() => onReady({ existingUserId: me.user.id })}>
            {free ? "Register" : "Continue to payment"} <ArrowRight />
          </Button>
          <LegalNotice />
          <button className="w-full text-center text-xs text-muted-foreground underline" onClick={() => useStore.getState().logout()}>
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
          <Button size="sm" variant="outline" className="mt-2" onClick={() => useStore.getState().logout()}>
            Sign out
          </Button>
        </AlertDescription>
      </Alert>
    );

  const set = (k: keyof NewStudentForm, val: string) => (setN((x) => ({ ...x, [k]: val })), setErr(null));
  // Said as soon as it is typed, not only when the form is sent.
  const emailTaken = /^\S+@\S+\.\S+$/.test(n.email.trim()) && db.users.some((u) => u.email?.toLowerCase() === n.email.trim().toLowerCase());
  return (
    <div className="space-y-4">
      {/* Two clearly different paths: create a new account, or sign in so details are picked up. */}
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Do you have an account?">
        <PathCard
          selected={who === "new"}
          onSelect={() => (setWho("new"), setErr(null))}
          tone="brand"
          icon={UserPlus}
          title="I'm new here"
          text="First time with Katon360 Classroom? Create your account in about 2 minutes."
        />
        <PathCard
          selected={who === "existing"}
          onSelect={() => (setWho("existing"), setErr(null))}
          tone="sky"
          icon={LogIn}
          title="I already have an account"
          text="From your school or an earlier vacation. Sign in and your details are filled in for you."
        />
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
            <Field label="Password" htmlFor="ex-pw" hint="Your school username, platform username or email. Demo: every seeded account uses “password”, e.g. john.mensah@ridgeview.edu.gh">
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
              onClick={() => {
                const res = useStore.getState().login(email, password);
                if (!res.ok) return setErr(res.error);
                toast.success("Signed in — details picked up");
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
            <CardDescription>You&apos;ll use this to join {schoolName}.</CardDescription>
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
              <SchoolPicker level={n.currentSchoolType} countryId={countryId} value={n.currentSchoolId} onChange={(id, name) => (setN((x) => ({ ...x, currentSchoolId: id, currentSchool: name })), setErr(null))} />
            </Field>
            <div className="sm:col-span-2">
              <SchoolNotListed />
            </div>
            {(n.currentSchoolType === "JHS" || n.currentSchoolType === "SHS") && <ExamNumberField className="sm:col-span-2" exam={exam} value={n.jhsIndexNumber ?? ""} onChange={(v) => set("jhsIndexNumber", v)} />}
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
              onClick={() => {
                if (!n.firstName.trim() || !n.lastName.trim()) return setErr("Enter your name");
                if (!/^\S+@\S+\.\S+$/.test(n.email)) return setErr("Enter a valid email");
                if (db.users.some((u) => u.email?.toLowerCase() === n.email.trim().toLowerCase())) return setErr("An account with this email already exists — choose “I already have an account”.");
                if (!/^\+?[\d\s]{9,16}$/.test(n.phone)) return setErr("Enter a valid phone number");
                if (!n.gender) return setErr("Select your gender");
                const gender = n.gender;
                if (!n.currentSchoolType) return setErr("Select the level of your current school (Basic, JHS or SHS)");
                if (!n.guardianName.trim() || !/^\+?[\d\s]{9,16}$/.test(n.guardianPhone)) return setErr("Enter your parent/guardian's name and phone");
                const examNumber = n.currentSchoolType === "Primary" ? "" : cleanExamNumber(exam, n.jhsIndexNumber);
                const examProblem = examNumber || n.jhsIndexNumber?.trim() ? examNumberProblem(exam, examNumber) : null;
                if (n.currentSchoolType !== "Primary" && examProblem) return setErr(examProblem);
                const pwProblem = newPasswordProblem(n.password, confirm, n);
                if (pwProblem) return setErr(pwProblem);
                if (referralValid === false) return setErr("We don't know this referral code. Check it, or leave it empty.");
                onReady({ newStudent: { ...n, gender, firstName: n.firstName.trim().toUpperCase(), middleName: n.middleName?.trim().toUpperCase() || undefined, lastName: n.lastName.trim().toUpperCase(), guardianName: n.guardianName.trim().toUpperCase() } });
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

function PaymentStep({ reg, onPaid }: { reg: VacationRegistration; onPaid: (r: VacationRegistration) => void }) {
  const school = useStore((s) => vacationSchoolOfSession(s, reg.sessionId));
  const fmtGhs = moneyOf(school);
  const country = countryById(school ? countryIdOf(school) : "gh")!;
  const methods = paymentMethodsFor(country.id);
  const [method, setMethod] = useState<PaymentMethod>(methods[0]!);
  const [phone, setPhone] = useState("");
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const momo = isMobileMoney(method);
  const example = MOMO_EXAMPLE[country.id] ?? `${country.dialCode} …`;

  const pay = () => {
    if (momo && !momoNumberOk(country, phone)) return setErr(`Enter your ${PAYMENT_LABEL[method]} number, e.g. ${example}`);
    if (!momo && (card.number.replace(/\s/g, "").length < 15 || !/^\d{2}\/\d{2}$/.test(card.expiry) || card.cvc.length < 3)) return setErr("Check your card details");
    setErr(null);
    setBusy(true);
    // Simulated payment provider: MoMo waits for approval on the phone.
    setTimeout(() => {
      const paid = confirmPayment(reg.id, { method, phone: momo ? phone : undefined, last4: momo ? undefined : card.number.replace(/\s/g, "").slice(-4) });
      setBusy(false);
      if (paid) onPaid(paid);
    }, momo ? 2600 : 1600);
  };


  // Nothing to pay (free subjects only): no payment form (cpback ConfirmPayment::free).
  if (reg.amount === 0)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nothing to pay</CardTitle>
          <CardDescription>Your choice is free. Finish registering to take your place.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            onClick={() => {
              const placed = placeFree(reg.id);
              if (placed) onPaid(placed);
            }}
          >
            Finish registering <ArrowRight />
          </Button>
        </CardContent>
      </Card>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pay {fmtGhs(reg.amount)}</CardTitle>
        <CardDescription>Your registration is saved. You&apos;re enrolled as soon as payment is confirmed.</CardDescription>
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
            <Input id="pay-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={example} />
          </Field>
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
            <AlertDescription>A payment prompt was sent to {phone}. Approve it with your PIN… (simulated)</AlertDescription>
          </Alert>
        )}
        <Button size="lg" className="h-11 w-full bg-primary text-base text-primary-foreground hover:bg-primary/90" disabled={busy} onClick={pay}>
          {busy ? <Loader2 className="animate-spin" /> : null} Pay {fmtGhs(reg.amount)}
        </Button>
        <p className="text-center text-xs text-muted-foreground">Prototype: no real payment is taken.</p>
      </CardContent>
    </Card>
  );
}

/** The groups a paid demo registration joins (spec section 49.1.4.5). */
function demoGroups(db: Pick<DB, "academicSessions" | "classes">, reg: VacationRegistration) {
  if (reg.status !== "paid") return [];
  return groupLinksFor(db.academicSessions.find((x) => x.id === reg.sessionId)?.batch?.groupLinks ?? [], reg.classId, reg.programmeId ?? db.classes.find((c) => c.id === reg.classId)?.programmeId);
}

function Receipt({ reg, onGo }: { reg: VacationRegistration; onGo: () => void }) {
  const db = useStore();
  const platform = usePlatformInfo();
  const fmtGhs = moneyOf(vacationSchoolOfSession(db, reg.sessionId));
  const user = db.users.find((u) => u.id === reg.userId);
  const data = demoReceipt({
    reference: reg.payment?.reference,
    status: reg.status,
    name: user?.name ?? "",
    username: user?.username,
    homeSchool: reg.homeSchoolName,
    payment: reg.payment,
    className: studentClassName(db.classes, reg.classId),
    programme: db.programmes.find((p) => p.id === reg.programmeId)?.name,
    bundle: db.vacationBundles.find((b) => b.id === reg.bundleId)?.name,
    subjects: reg.subjectIds.flatMap((id) => db.subjects.find((x) => x.id === id)?.name ?? []),
    amount: fmtGhs(reg.amount),
    platform: { name: platform.name, supportEmail: platform.supportEmail },
  });
  return (
    <div className="space-y-5">
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
        <h2 className="mt-2 text-2xl font-bold">You&apos;re registered!</h2>
        <p className="text-muted-foreground">{reg.amount === 0 ? `Nothing to pay — welcome to Vacation Classes, ${user?.name.split(" ")[0] ?? ""}.` : `Payment received — welcome to Vacation Classes, ${user?.name.split(" ")[0] ?? ""}.`}</p>
      </div>
      <GroupLinkButtons links={demoGroups(db, reg)} />
      <ReferralShare referral={myReferral(db, reg)} />
      <ReceiptDocument data={data} className="rounded-xl border shadow-xs" />
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <ReceiptActions data={data} className="justify-center" />
        <Button onClick={onGo}>
          Go to Vacation Classes <ArrowRight />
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
