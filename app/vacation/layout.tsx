"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { LinkButton } from "@/components/common/link-button";
import { useHydrated } from "@/lib/store";
import { PORTAL_HOME, useCurrentUser } from "@/lib/session";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { SiteFooter } from "@/components/layout/site-footer";
import { useCountryFromLink } from "@/components/vacation/country-picker";
import { useVacationCountry } from "@/lib/vacation";
import { API_MODE } from "@/lib/api/mode";
import { LEGAL_EMAIL } from "@/lib/legal";
import { useSupportEmail } from "@/lib/sources/platform";
import { useServerCountryFromLink, useServerVacationCountry } from "@/components/vacation/server-country";
import { registrationEnded } from "@/lib/vacation-registration";
import { useVacationCatalogue } from "@/lib/api/vacation-public";

/** Public Vacation Classes site (spec section 49.1.2) — no sign-in required. */
export default function VacationLayout({ children }: { children: React.ReactNode }) {
  return API_MODE ? (
    <Suspense fallback={<FullPageLoader />}>
      <ServerVacationLayout>{children}</ServerVacationLayout>
    </Suspense>
  ) : (
    <DemoVacationLayout>{children}</DemoVacationLayout>
  );
}

function ServerVacationLayout({ children }: { children: React.ReactNode }) {
  const me = useCurrentUser();
  const { country } = useServerVacationCountry();
  useServerCountryFromLink();
  const page = useVacationCatalogue(country?.code ?? null).data;
  return (
    <div className="min-h-dvh bg-background">
      <VacationHeader countryName={country?.name} signedInHome={me ? PORTAL_HOME[me.portal] : null} join ended={!!page && registrationEnded(page)} />
      {children}
      <VacationFooter />
    </div>
  );
}

function DemoVacationLayout({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const me = useCurrentUser();
  const { country } = useVacationCountry();
  useCountryFromLink();
  if (!hydrated) return <FullPageLoader />;
  return (
    <div className="min-h-dvh bg-background">
      <VacationHeader countryName={country?.name} signedInHome={me ? PORTAL_HOME[me.portal] : null} />
      {children}
      <VacationFooter />
    </div>
  );
}

function VacationHeader({ countryName, signedInHome, join, ended }: { countryName?: string; signedInHome: string | null; join?: boolean; ended?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/vacation" className="flex min-w-0 items-center gap-2">
          <Logo className="max-sm:w-32" />
          <span className="hidden rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary sm:inline">{countryName ? `Vacation Classes · ${countryName}` : "Vacation Classes"}</span>
        </Link>
        <nav className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link href="/vacation#bundles" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:inline">
            Bundles
          </Link>
          <Link href="/vacation#subjects" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:inline">
            Subjects
          </Link>
          <Link href="/vacation#faq" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground md:inline">
            FAQ
          </Link>
          <LanguageSwitcher />
          {join && (
            <LinkButton href="/vacation/join" variant="outline" size="sm">
              Join with a code
            </LinkButton>
          )}
          {signedInHome ? (
            <LinkButton href={signedInHome} variant="outline" size="sm">
              <span className="sm:hidden">Dashboard</span>
              <span className="hidden sm:inline">My dashboard</span>
            </LinkButton>
          ) : (
            <LinkButton href="/login?next=/vacation/register" variant="outline" size="sm">
              Sign in
            </LinkButton>
          )}
          {!ended && (
            <LinkButton href="/vacation/register" size="sm">
              Register
            </LinkButton>
          )}
        </nav>
      </div>
    </header>
  );
}

function VacationFooter() {
  const email = useSupportEmail() || LEGAL_EMAIL;
  return (
    <div className="mt-16 border-t pt-8 pb-3 text-center text-sm text-muted-foreground">
      <p className="px-4">Katon360 Classroom Vacation Classes · Live online classes with experienced teachers</p>
      <p className="mt-1 px-4">
        <a className="underline" href={`mailto:${email}`} data-no-translate>
          {email}
        </a>
      </p>
      <SiteFooter />
    </div>
  );
}
