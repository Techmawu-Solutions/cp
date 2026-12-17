"use client";

import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { LinkButton } from "@/components/common/link-button";
import { useHydrated } from "@/lib/store";
import { PORTAL_HOME, useCurrentUser } from "@/lib/session";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { useCountryFromLink } from "@/components/vacation/country-picker";
import { useVacationCountry } from "@/lib/vacation";
import { API_MODE } from "@/lib/api/mode";
import { NotOnServerPage } from "@/components/api/not-on-server";

/** Vacation Classes: on the server this area hasn't opened yet, so it never shows demo data. */
export default function VacationLayout({ children }: { children: React.ReactNode }) {
  return API_MODE ? <NotOnServerPage /> : <DemoVacationLayout>{children}</DemoVacationLayout>;
}

/** Public Vacation Classes site (spec section 49.1.2) — no sign-in required. */
function DemoVacationLayout({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const me = useCurrentUser();
  const { country } = useVacationCountry();
  useCountryFromLink();
  if (!hydrated) return <FullPageLoader />;
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href="/vacation" className="flex min-w-0 items-center gap-2">
            <Logo className="max-sm:w-32" />
            <span className="hidden rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary sm:inline">{country ? `Vacation Classes · ${country.name}` : "Vacation Classes"}</span>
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
            {me ? (
              <LinkButton href={PORTAL_HOME[me.portal]} variant="outline" size="sm">
                <span className="sm:hidden">Dashboard</span>
                <span className="hidden sm:inline">My dashboard</span>
              </LinkButton>
            ) : (
              <LinkButton href="/login?next=/vacation/register" variant="outline" size="sm">
                Sign in
              </LinkButton>
            )}
            <LinkButton href="/vacation/register" size="sm">
              Register
            </LinkButton>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mt-16 border-t py-8 text-center text-sm text-muted-foreground">
        <p>Katon360 Classroom Vacation Classes · Live online classes with experienced teachers · vacation@katon360classroom.com</p>
      </footer>
    </div>
  );
}
