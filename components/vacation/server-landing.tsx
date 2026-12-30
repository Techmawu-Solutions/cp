"use client";

import { ArrowRight, CalendarDays, CalendarX2, CheckCircle2, ChevronDown, CreditCard, GraduationCap, MonitorPlay, Package, Star, UserPlus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { PageSkeleton } from "@/components/common/loading";
import { endedText, registrationEnded } from "@/lib/vacation-registration";
import { ServerCountryPicker, useServerVacationCountry } from "@/components/vacation/server-country";
import { VacationTeachers } from "@/components/vacation/vacation-teachers";
import { BundlePrices, SubjectCost } from "@/components/vacation/bundle-size-step";
import { plansOf, useVacationCatalogue } from "@/lib/api/vacation-public";
import { planFor } from "@/lib/vacation-rules";
import { PAYMENT_LABEL, fmtMoney } from "@/lib/vacation";
import { fmtDateLong } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "@/lib/types";

const faq = (payWith: string, byNumber: boolean) => [
  ["Who can join?", "Any student — whether or not your school uses Katon360 Classroom. If you already have an account from your school, sign in and your details are picked up; you only pay the vacation fee."],
  ["How are classes delivered?", "Live online classes with experienced teachers, plus recordings, notes, quizzes and assignments you can access any time during the vacation."],
  ["How do I pay?", `${payWith}. You're enrolled as soon as your payment is confirmed. If the class you chose is full, you're placed in the next one for the same year group.`],
  ["Can I choose only some subjects?", byNumber ? "Yes. Choose how many subjects you want, then tick them. Free subjects don't count." : "Yes. Pick a bundle for the best value, or choose individual subjects and pay for just those."],
  ["What if I miss a live class?", "Every live class is recorded and added to your course so you can watch it later — including in picture-in-picture while you take notes."],
];

/**
 * What the page the server sends already says, before the classes and prices are
 * known. Nothing here promises that a batch is open. The heading uses the reading
 * font: the heading font would hold back the app's code on a weak connection.
 */
function Opening() {
  return (
    <main>
      <section className="bg-katon-navy text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          <h1 className="font-sans text-3xl leading-tight font-bold sm:text-5xl">Vacation Classes</h1>
          <p className="mt-4 max-w-xl text-lg text-white/90">Live online classes with experienced teachers during the school vacation.</p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <PageSkeleton figures={false} />
      </div>
    </main>
  );
}

/** Public Vacation Classes landing page on the server (spec section 49.1.2). */
export function ServerVacationLanding() {
  const { country, countries, pending } = useServerVacationCountry();
  const catalogue = useVacationCatalogue(country?.code ?? null);
  const state = loadState(true, { isPending: pending || catalogue.isPending, data: catalogue.data, error: catalogue.error, refetch: catalogue.refetch });
  if (state.pending) return <Opening />;
  if (state.error) return <main className="mx-auto max-w-6xl px-4 py-10"><PageLoading state={state} /></main>;
  if (!country) return <EmptyState title="Vacation Classes isn't running right now" description="Check back before the next school vacation." className="m-8" />;
  const page = catalogue.data;
  if (!page)
    return (
      <div className="m-8 flex flex-col items-center gap-4">
        {countries.length > 1 && <ServerCountryPicker />}
        <EmptyState title={`No vacation classes are open in ${country.name} right now`} description="Check back before the next school vacation." />
      </div>
    );

  const ended = registrationEnded(page);
  const money = (minor: number) => fmtMoney(minor / 100, page.currency);
  const methods = page.payment_methods.map((m) => (m === "card" ? "a debit/credit card" : PAYMENT_LABEL[m as PaymentMethod]));
  const payWith = methods.length > 1 ? `${methods.slice(0, -1).join(", ")} or ${methods.at(-1)}` : `With ${methods[0]}`;
  const subjectsFor = (classId: string) => page.subjects.filter((s) => page.prices.some((p) => p.subject_id === s.id && (p.class_ids.length === 0 || p.class_ids.includes(classId))));
  const priceOf = (subjectId: string) => page.prices.find((p) => p.subject_id === subjectId)?.fee_minor ?? 0;
  const bundles = [...page.bundles].sort((a, b) => Number(b.featured) - Number(a.featured));
  const plans = plansOf(page);
  const levelName = (ids: string[]) => (ids.length === 0 ? "All year groups" : ids.map((id) => page.classes.find((c) => c.id === id)?.name).join(", "));

  return (
    <main>
      <section className="relative overflow-hidden bg-katon-navy text-white">
        <div className="absolute -top-20 -right-20 size-80 rounded-full bg-white/10" />
        <div className="absolute -bottom-24 left-10 size-64 rounded-full bg-white/5" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
          <div>
            {countries.length > 1 && <ServerCountryPicker tone="dark" className="mb-4" />}
            <Badge className="mb-4 bg-white/20 text-white">
              <CalendarDays /> {fmtDateLong(page.session.start_date)} – {fmtDateLong(page.session.end_date)}
            </Badge>
            <h1 className="text-3xl leading-tight font-bold sm:text-5xl">{page.session.name}</h1>
            <p className="mt-4 max-w-xl text-lg text-white/90">{country.bece ? `Live online revision for BECE, WASSCE and every SHS year group. Learn from experienced teachers, watch recordings, take quizzes and track your progress — from anywhere in ${country.name}.` : `Live online revision for every year group. Learn from experienced teachers, watch recordings, take quizzes and track your progress — from anywhere in ${country.name}.`}</p>
            {ended && (
              <div role="status" className="mt-8 flex max-w-xl items-start gap-3 rounded-lg bg-amber-100 p-4 text-amber-950">
                <CalendarX2 className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <p className="font-semibold">{endedText(page)}</p>
                  <p className="mt-0.5 text-sm">No new students can register for this batch. You can still see its classes, subjects and prices here.</p>
                </div>
              </div>
            )}
            <div className={cn("flex flex-wrap gap-3", ended ? "mt-5" : "mt-8")}>
              {!ended && (
                <>
                  <LinkButton href="/vacation/register" size="lg" className="h-11 bg-white px-5 text-base text-katon-navy hover:bg-white/90">
                    Register now <ArrowRight />
                  </LinkButton>
                  <LinkButton href="/vacation/register-group" size="lg" variant="outline" className="h-11 border-white/50 bg-transparent px-5 text-base text-white hover:bg-white/10">
                    Register a group
                  </LinkButton>
                </>
              )}
              <LinkButton href="/vacation#bundles" size="lg" variant="outline" className="h-11 border-white/50 bg-transparent px-5 text-base text-white hover:bg-white/10">
                See bundles & prices
              </LinkButton>
            </div>
            {!ended && <p className="mt-4 text-sm text-white/80">Already have an account from your school? Sign in during registration — your details are picked up automatically.</p>}
          </div>
          <Card className="self-center bg-white/95 text-slate-900 ring-0">
            <CardContent className="space-y-3">
              <p className="text-sm font-semibold">Year groups</p>
              {page.classes.map((c) => {
                const plan = planFor(plans, c.id);
                const fees = subjectsFor(c.id).map((s) => priceOf(s.id)).filter((n) => n > 0);
                return (
                  <div key={c.id} className="flex items-center gap-3 rounded-lg bg-[#eef3ff] p-2.5">
                    <GraduationCap className="size-5 text-primary" />
                    <span className="flex-1 text-sm font-medium">{c.name}</span>
                    {plan && <span className="text-xs text-slate-500">from {money(Math.min(...plan.sizes.map((s) => s.price)))}</span>}
                    {!plan && fees.length > 0 && <span className="text-xs text-slate-500">from {money(Math.min(...fees))}/subject</span>}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold">How it works</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: GraduationCap, title: "Choose your year group", text: country.bece ? "JHS 3 BECE prep through SHS 3 WASSCE prep." : "Pick the year group you are in or going into." },
            plans.length ? { icon: Star, title: "Choose your subjects", text: "Choose how many subjects you want, then tick them. Free subjects cost nothing." } : { icon: Star, title: "Pick a bundle or subjects", text: "Bundles save you money; or pay only for the subjects you need." },
            { icon: CreditCard, title: "Pay securely", text: page.payment_methods.length > 1 ? "Mobile money or card. You're in class as soon as the payment is confirmed." : "By card. You're in class as soon as the payment is confirmed." },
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

      <section id="bundles" className="scroll-mt-16 bg-muted/40 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-bold">Subject bundles</h2>
          <p className="mt-1 text-muted-foreground">{plans.length ? "One price for the number of subjects you want. You choose the subjects." : "Everything you need for your exam in one choice. A bundle costs what its subjects cost together."}</p>
          {plans.length > 0 && <BundlePrices plans={plans} classes={page.classes} money={money} ended={ended} />}
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {bundles.map((b) => {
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
                        <p className="text-xs text-muted-foreground">{levelName(b.class_ids)}</p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">{b.description}</p>
                    <ul className="space-y-1 text-sm">
                      {b.subject_ids.map((id) => (
                        <li key={id} className="flex items-center gap-2">
                          <CheckCircle2 className="size-4 text-emerald-600" /> {page.subjects.find((x) => x.id === id)?.name}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex items-end justify-between gap-2 border-t border-primary/20 pt-3">
                      <div>
                        <p className="text-2xl font-bold text-primary">{money(b.price_minor)}</p>
                      </div>
                      {ended ? <Badge variant="secondary">Registration ended</Badge> : <LinkButton href={`/vacation/register?bundle=${b.id}${b.class_ids.length === 1 ? `&class=${b.class_ids[0]}` : ""}`}>Choose</LinkButton>}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section id="subjects" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-14">
        <h2 className="text-2xl font-bold">{plans.length ? "Subjects" : "Individual subjects"}</h2>
        <p className="mt-1 text-muted-foreground">{plans.length ? "What you can choose from. Free subjects don't count in your bundle." : "Prefer to choose? Pay only for the subjects you want."}</p>
        <div className="mt-6 overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Subject</th>
                {page.classes.map((c) => (
                  <th key={c.id} className="px-3 py-2 text-center font-medium">
                    {c.level}
                  </th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Fee</th>
              </tr>
            </thead>
            <tbody>
              {page.subjects.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-2 font-medium">
                    <span className="mr-2 inline-block size-2 rounded-full" style={{ background: s.color ?? undefined }} />
                    {s.name}
                  </td>
                  {page.classes.map((c) => (
                    <td key={c.id} className="px-3 py-2 text-center">
                      {subjectsFor(c.id).some((x) => x.id === s.id) ? <CheckCircle2 className="mx-auto size-4 text-emerald-600" /> : <span className="text-muted-foreground">—</span>}
                    </td>
                  ))}
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{plans.length ? <SubjectCost free={!!page.prices.find((p) => p.subject_id === s.id)?.free} surcharge={page.prices.find((p) => p.subject_id === s.id)?.surcharge_minor ?? 0} money={money} plain="In a bundle" /> : money(priceOf(s.id))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!ended && (
          <div className="mt-6 text-center">
            <LinkButton href="/vacation/register?mode=subjects" size="lg">
              <UserPlus /> Choose my subjects
            </LinkButton>
          </div>
        )}
      </section>

      <VacationTeachers teachers={(page.teachers ?? []).map((t) => ({ id: t.id, name: t.name, photoUrl: t.photo_url ?? undefined, color: t.avatar_color, specialization: t.specialization, subjects: t.subjects }))} />

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-14">
        <h2 className="mb-6 text-2xl font-bold">Frequently asked questions</h2>
        <div className="space-y-2">
          {faq(payWith, plans.length > 0).map(([q, a]) => (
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
        <div className="mt-10 flex flex-col items-center gap-3">
          {ended ? (
            <p className="font-medium">{endedText(page)}</p>
          ) : (
            <>
              <LinkButton href="/vacation/register" size="lg" className="h-auto min-h-11 max-w-full bg-primary px-6 py-2 text-base whitespace-normal text-primary-foreground hover:bg-primary/90">
                Register for {page.session.name} <ArrowRight />
              </LinkButton>
              <LinkButton href="/vacation/register-group" variant="outline">
                Register a group
              </LinkButton>
            </>
          )}
          <LinkButton href="/vacation/join" variant="outline">
            I have a join code
          </LinkButton>
        </div>
      </section>
    </main>
  );
}
