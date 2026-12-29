"use client";

import { Suspense } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, ChevronDown, CreditCard, GraduationCap, MonitorPlay, Package, Star, UserPlus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { useStore } from "@/lib/store";
import { PAYMENT_LABEL, paymentMethodsFor, quote, useVacationCatalogue, useVacationCountry } from "@/lib/vacation";
import { VacationCountryPicker } from "@/components/vacation/country-picker";
import { ServerVacationLanding } from "@/components/vacation/server-landing";
import { VacationTeachers } from "@/components/vacation/vacation-teachers";
import { BundlePrices, SubjectCost } from "@/components/vacation/bundle-size-step";
import { planFor } from "@/lib/vacation-rules";
import { API_MODE } from "@/lib/api/mode";
import { fmtDateLong } from "@/lib/helpers";
import { cn } from "@/lib/utils";

const faq = (payWith: string, byNumber: boolean) => [
  ["Who can join?", "Any student — whether or not your school uses Katon360 Classroom. If you already have an account from your school, sign in and your details are picked up; you only pay the vacation fee."],
  ["How are classes delivered?", "Live online classes with experienced teachers, plus recordings, notes, quizzes and assignments you can access any time during the vacation."],
  ["How do I pay?", `${payWith}. You're enrolled as soon as your payment is confirmed.`],
  ["Can I choose only some subjects?", byNumber ? "Yes. Choose how many subjects you want, then tick them. Free subjects don't count." : "Yes. Pick a bundle for the best value, or choose individual subjects and pay for just those."],
  ["What if I miss a live class?", "Every live class is recorded and added to your course so you can watch it later — including in picture-in-picture while you take notes."],
];

export default function VacationLandingPage() {
  return API_MODE ? (
    <Suspense>
      <ServerVacationLanding />
    </Suspense>
  ) : (
    <DemoVacationLanding />
  );
}

function DemoVacationLanding() {
  const { country, countries } = useVacationCountry();
  const v = useVacationCatalogue(country?.id);
  const db = useStore();
  const fmtGhs = v.money;
  if (!country) return <EmptyState title="Vacation Classes isn't running right now" description="Check back before the next school vacation." className="m-8" />;
  if (!v.session)
    return (
      <div className="m-8 flex flex-col items-center gap-4">
        {countries.length > 1 && <VacationCountryPicker />}
        <EmptyState title={`No vacation classes are open in ${country.name} right now`} description="Check back before the next school vacation." />
      </div>
    );
  const methods = paymentMethodsFor(country.id).map((m) => (m === "card" ? "a debit/credit card" : PAYMENT_LABEL[m]));
  const payWith = methods.length > 1 ? `${methods.slice(0, -1).join(", ")} or ${methods.at(-1)}` : `With ${methods[0]}`;
  const bundles = [...v.bundles].sort((a, b) => Number(b.featured) - Number(a.featured));
  const levelName = (ids: string[]) => (ids.length === 0 ? "All year groups" : ids.map((id) => v.classes.find((c) => c.id === id)?.name).join(", "));

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden bg-katon-navy text-white">
        <div className="absolute -top-20 -right-20 size-80 rounded-full bg-white/10" />
        <div className="absolute -bottom-24 left-10 size-64 rounded-full bg-white/5" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
          <div>
            {countries.length > 1 && <VacationCountryPicker tone="dark" className="mb-4" />}
            <Badge className="mb-4 bg-white/20 text-white">
              <CalendarDays /> {fmtDateLong(v.session.startDate)} – {fmtDateLong(v.session.endDate)}
            </Badge>
            <h1 className="text-3xl leading-tight font-bold sm:text-5xl">{v.session.name}</h1>
            <p className="mt-4 max-w-xl text-lg text-white/90">{country.bece ? `Live online revision for BECE, WASSCE and every SHS year group. Learn from experienced teachers, watch recordings, take quizzes and track your progress — from anywhere in ${country.name}.` : `Live online revision for every year group. Learn from experienced teachers, watch recordings, take quizzes and track your progress — from anywhere in ${country.name}.`}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/vacation/register" size="lg" className="h-11 bg-white px-5 text-base text-katon-navy hover:bg-white/90">
                Register now <ArrowRight />
              </LinkButton>
              <LinkButton href="/vacation#bundles" size="lg" variant="outline" className="h-11 border-white/50 bg-transparent px-5 text-base text-white hover:bg-white/10">
                See bundles & prices
              </LinkButton>
            </div>
            <p className="mt-4 text-sm text-white/80">Already have an account from your school? Sign in during registration — your details are picked up automatically.</p>
          </div>
          <Card className="self-center bg-white/95 text-slate-900 ring-0">
            <CardContent className="space-y-3">
              <p className="text-sm font-semibold">Year groups</p>
              {v.classes.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-lg bg-[#eef3ff] p-2.5">
                  <GraduationCap className="size-5 text-primary" />
                  <span className="flex-1 text-sm font-medium">{c.name}</span>
                  <span className="text-xs text-slate-500">from {v.plans.length ? fmtGhs(Math.min(...(planFor(v.plans, c.id)?.sizes ?? []).map((s) => s.price))) : `${fmtGhs(Math.min(...v.subjectsFor(c.id).map((s) => v.priceOf(s.id))))}/subject`}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold">How it works</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: GraduationCap, title: "Choose your year group", text: country.bece ? "JHS 3 BECE prep through SHS 3 WASSCE prep." : "Pick the year group you are in or going into." },
            v.plans.length ? { icon: Star, title: "Choose your subjects", text: "Choose how many subjects you want, then tick them. Free subjects cost nothing." } : { icon: Star, title: "Pick a bundle or subjects", text: "Bundles save you money; or pay only for the subjects you need." },
            { icon: CreditCard, title: "Pay securely", text: paymentMethodsFor(country.id).length > 1 ? "Mobile money or card. Enrolled the moment payment is confirmed." : "By card. Enrolled the moment payment is confirmed." },
            { icon: MonitorPlay, title: "Start learning", text: "Live classes, recordings, notes, quizzes and a class forum." },
          ].map((s, i) => (
            <Card key={s.title}>
              <CardContent className="space-y-2">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <s.icon className="size-5" />
                </span>
                <p className="text-xs font-semibold text-muted-foreground">STEP {i + 1}</p>
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm text-muted-foreground">{s.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Bundles */}
      <section id="bundles" className="scroll-mt-16 bg-muted/40 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-bold">Subject bundles</h2>
          <p className="mt-1 text-muted-foreground">{v.plans.length ? "One price for the number of subjects you want. You choose the subjects." : "Everything you need for your exam in one choice. A bundle costs what its subjects cost together."}</p>
          {v.plans.length > 0 && <BundlePrices plans={v.plans} classes={v.classes} money={fmtGhs} ended={false} />}
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {bundles.map((b) => {
              const q = quote(db, { bundleId: b.id, subjectIds: [] });
              return (
                // Tinted with a solid band so bundles stand apart from the page (no gradients).
                <Card key={b.id} className={cn("relative gap-0 overflow-hidden border-2 bg-primary/[0.07] pt-0 shadow-sm", b.featured ? "border-amber-500/70" : "border-primary/30")}>
                  <span className={cn("h-1.5 w-full", b.featured ? "bg-amber-500" : "bg-primary")} />
                  {b.featured && <Badge className="absolute top-4 right-3 bg-amber-500 text-white">Popular</Badge>}
                  <CardContent className="flex h-full flex-col gap-3 pt-4">
                    <div className="flex items-start gap-3 pr-16">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                        <Package className="size-5" />
                      </span>
                      <div>
                        <p className="text-lg leading-tight font-semibold">{b.name}</p>
                        <p className="text-xs text-muted-foreground">{levelName(b.classIds)}</p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">{b.description}</p>
                    <ul className="space-y-1 text-sm">
                      {b.subjectIds.map((id) => (
                        <li key={id} className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-emerald-600" /> {v.subjects.find((x) => x.id === id)?.name}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex items-end justify-between gap-2 border-t border-primary/20 pt-3">
                      <div>
                        <p className="text-2xl font-bold text-primary">{fmtGhs(q.total)}</p>
                      </div>
                      <LinkButton href={`/vacation/register?bundle=${b.id}${b.classIds.length === 1 ? `&class=${b.classIds[0]}` : ""}`}>
                        Choose
                      </LinkButton>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Subjects */}
      <section id="subjects" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-14">
        <h2 className="text-2xl font-bold">{v.plans.length ? "Subjects" : "Individual subjects"}</h2>
        <p className="mt-1 text-muted-foreground">{v.plans.length ? "What you can choose from. Free subjects don't count in your bundle." : "Prefer to choose? Pay only for the subjects you want."}</p>
        <div className="mt-6 overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Subject</th>
                {v.classes.map((c) => (
                  <th key={c.id} className="px-3 py-2 text-center font-medium">
                    {c.level}
                  </th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Fee</th>
              </tr>
            </thead>
            <tbody>
              {v.subjects.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-2 font-medium">
                    <span className="mr-2 inline-block size-2 rounded-full" style={{ background: s.color }} />
                    {s.name}
                  </td>
                  {v.classes.map((c) => (
                    <td key={c.id} className="px-3 py-2 text-center">
                      {v.subjectsFor(c.id).some((x) => x.id === s.id) ? <CheckCircle2 className="mx-auto size-4 text-emerald-600" /> : <span className="text-muted-foreground">—</span>}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{v.plans.length ? <SubjectCost free={!!v.prices.find((p) => p.subjectId === s.id)?.free} surcharge={v.prices.find((p) => p.subjectId === s.id)?.surcharge ?? 0} money={fmtGhs} plain="In a bundle" /> : fmtGhs(v.priceOf(s.id))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 text-center">
          <LinkButton href="/vacation/register?mode=subjects" size="lg">
            <UserPlus /> Choose my subjects
          </LinkButton>
        </div>
      </section>

      <VacationTeachers
        teachers={v.teachers.map((t) => {
          const user = db.users.find((u) => u.id === t.userId);
          return { id: t.id, name: `${t.title} ${t.firstName} ${t.lastName}`, photoUrl: user?.avatarUrl, color: user?.avatarColor ?? "#2563eb", specialization: t.specialization, subjects: t.subjects };
        })}
      />

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-14">
        <h2 className="mb-6 text-2xl font-bold">Frequently asked questions</h2>
        <div className="space-y-2">
          {faq(payWith, v.plans.length > 0).map(([q, a]) => (
            <Collapsible key={q} className="rounded-lg border">
              <CollapsibleTrigger className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left font-medium">
                {q}
                <ChevronDown className="size-4 shrink-0 transition-transform group-data-[panel-open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <p className="px-4 pb-4 text-sm text-muted-foreground">{a}</p>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
        <div className="mt-10 text-center">
          <LinkButton href="/vacation/register" size="lg" className="h-auto min-h-11 max-w-full bg-primary px-6 py-2 text-base whitespace-normal text-primary-foreground hover:bg-primary/90">
            Register for {v.session.name} <ArrowRight />
          </LinkButton>
        </div>
      </section>
    </main>
  );
}
