"use client";

import { SiteFooter } from "@/components/layout/site-footer";
import { useLiveAutoEnd, useLiveNow } from "@/lib/live";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Eye, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ShieldAlert, Sun } from "lucide-react";
import { MessageBell } from "@/components/layout/message-bell";
import { ApiMessageIcon } from "@/components/api/message-icon";
import { useUi } from "@/lib/ui-store";
import { missingProfileFields } from "@/lib/school-profile";
import { ProfileGate } from "@/components/school/profile-gate";
import { useProfileIncomplete } from "@/lib/sources/school-profile";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { UserMenu } from "@/components/layout/user-menu";
import { SchoolLogo } from "@/components/common/user-avatar";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { AccountLanguage } from "@/components/layout/account-language";
import { ContactPrompt } from "@/components/student/contact-prompt";
import { LinkVacationPrompt } from "@/components/student/link-vacation";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { LinkButton } from "@/components/common/link-button";
import { LiveClassAlerts } from "@/components/classroom/live-class-alerts";
import { LiveDot } from "@/components/classroom/live-badge";
import { SchoolTheme } from "@/components/school/school-theme";
import { PrintLetterhead } from "@/components/print/letterhead";
import { useStore } from "@/lib/store";
import { vacationLabel } from "@/lib/vacation";
import { PORTAL_HOME, useCurrentUser, useSessionReady, useTenant, type Portal } from "@/lib/session";
import { API_MODE, pageOnServer, usesApi } from "@/lib/api/mode";
import { NotOnServer } from "@/components/api/not-on-server";
import { requiredPermissions } from "@/lib/route-permissions";
import { outsideCountry, platformWideFor } from "@/lib/country-scope";
import { countryById } from "@/lib/data/geography";
import { usePlatformInfo } from "@/lib/sources/platform";

const PORTAL_PREFIX: [string, Portal][] = [
  ["/super-admin", "super-admin"],
  ["/school", "school"],
  ["/teacher", "teacher"],
  ["/student", "student"],
  ["/parent", "parent"],
];

export function portalOfPath(pathname: string): Portal | null {
  return PORTAL_PREFIX.find(([p]) => pathname === p || pathname.startsWith(p + "/"))?.[1] ?? null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useSessionReady();
  // Live classes end by themselves when their time is up, even if the teacher's connection dropped. Demo data only.
  useLiveAutoEnd(hydrated && !API_MODE);
  const me = useCurrentUser();
  const { school, isImpersonating } = useTenant();
  const pathname = usePathname();
  const router = useRouter();
  const setActingSchool = useStore((s) => s.setActingSchool);
  const schools = useStore((s) => s.schools);
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const toggleSidebar = useUi((s) => s.toggleSidebar);

  const navigatingTo = useUi((s) => s.navigatingTo);
  const setNavigatingTo = useUi((s) => s.setNavigatingTo);
  const profileIncomplete = useProfileIncomplete();
  const platform = usePlatformInfo();
  useEffect(() => {
    if (hydrated && !me) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, me, pathname, router]);
  // An account disabled by an administrator is signed out straight away, even mid-session.
  const disabled = me?.user.status === "disabled";
  useEffect(() => {
    if (!disabled) return;
    useStore.getState().logout();
    router.replace("/login");
  }, [disabled, router]);
  useEffect(() => {
    if (navigatingTo && pathname === navigatingTo) setNavigatingTo(null);
  }, [navigatingTo, pathname, setNavigatingTo]);
  // Platform staff must turn on two-step sign-in before anything else (cpback BACKEND_PLAN.md section 7).
  const mustSetUpTwoFactor = !!me?.twoFactor?.required && !me.twoFactor.enabled;
  useEffect(() => {
    if (mustSetUpTwoFactor) router.replace("/two-factor");
  }, [mustSetUpTwoFactor, router]);

  if (!hydrated || !me || mustSetUpTwoFactor || (navigatingTo && pathname !== navigatingTo)) return <FullPageLoader />;

  const pathPortal = portalOfPath(pathname);
  // The Super Admin may use the school portal only while "entered" into a school.
  // Country administrators set schools up but never work inside them (spec section 9.2).
  const canEnterSchool = me.portal === "super-admin" && pathPortal === "school" && isImpersonating && !me.countryScope;
  // Vacation coordinators use the Vacation Classes portal on the same /school pages.
  const vacationOnSchool = me.portal === "vacation" && pathPortal === "school";
  const denied = pathPortal !== null && pathPortal !== me.portal && !canEnterSchool && !vacationOnSchool;
  // Permission-level access: a page whose permission was removed from the user's role is blocked, even when opened by its address.
  const needed = requiredPermissions(pathname);
  const lacksPermission = !denied && !!needed && !me.can(needed);
  // Country administrators: platform-wide pages and other countries' schools are refused by address too (spec section 9.2).
  // On the server, the server itself refuses other countries' schools; platform-wide pages stay closed here too.
  const otherCountry = !denied && (API_MODE ? platformWideFor(pathname, me.countryScope) : outsideCountry(pathname, me.countryScope, schools));
  // On the server, only the pages that have moved there open; the rest would show demo data (cpback BACKEND_PLAN.md section 17).
  const notOnServer = API_MODE && !denied && !pageOnServer(pathname);
  const navPortal: Portal = canEnterSchool ? (school?.kind === "vacation" ? "vacation" : "school") : me.portal;
  // School admins must complete a partially imported profile before anything else (spec section 5.2).
  // The list is for the Super Administrator's note, which isn't on the server yet; there the workspace only says that something is missing.
  const missing = school && !API_MODE && navPortal === "school" ? missingProfileFields(school) : [];
  const mustCompleteProfile = profileIncomplete && navPortal === "school" && me.roles.some((r) => r.key === "school_admin") && pathPortal !== null;
  // Maintenance mode (Platform Settings, spec section 4) shows a banner to everyone but administrators.
  const showMaintenance = platform.maintenanceMode && me.portal !== "super-admin" && !me.roles.some((r) => r.key === "school_admin" || r.key === "vacation_coordinator");

  return (
    <div className="flex min-h-screen">
      <LiveClassAlerts />
      {API_MODE && <AccountLanguage />}
      {me.portal === "student" && <LinkVacationPrompt otherwise={API_MODE ? <ContactPrompt /> : null} />}
      {(!API_MODE || usesApi("school")) && <SchoolTheme />}
      <aside className={cn("app-sidebar sticky top-0 hidden h-screen shrink-0 border-r bg-sidebar transition-[width] duration-200 lg:block print:hidden", collapsed ? "w-16" : "w-64")}>
        <Suspense>
          <SidebarNav portal={navPortal} collapsed={collapsed} />
        </Suspense>
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="app-sidebar w-72 bg-sidebar p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Suspense>
            <SidebarNav portal={navPortal} onNavigate={() => setMobileOpen(false)} />
          </Suspense>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Vacation Classes are the Super Administrator's own module, not a school they step into: no bar (the top bar has the way back). */}
        {canEnterSchool && school && school.kind !== "vacation" && (
          <div className="flex flex-wrap items-center gap-2 bg-amber-500/15 px-4 py-2 text-sm text-amber-900 dark:text-amber-200 print:hidden">
            <Eye className="size-4" />
            <span>
              You are viewing <strong>{school.name}</strong> as Super Administrator.
            </span>
            <Button
              size="xs"
              variant="outline"
              className="ml-auto"
              onClick={() => {
                router.push(school.kind === "vacation" ? "/super-admin/vacation" : `/super-admin/schools/${school.id}`);
                setActingSchool(null);
              }}
            >
              <LogOut /> Exit school
            </Button>
          </div>
        )}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-4 print:hidden">
          <MenuButton onClick={() => setMobileOpen(true)} />
          <Button variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={toggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          {school && navPortal !== "super-admin" && (
            <Link href={PORTAL_HOME[navPortal]} className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              {school.kind === "vacation" ? (
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Sun className="size-4" />
                </span>
              ) : (
                <SchoolLogo name={school.name} color={school.logoColor} src={school.logoUrl} size="sm" />
              )}
              <span className="line-clamp-2 min-w-0 text-sm leading-tight font-semibold sm:truncate sm:text-base" title={school.name}>
                {school.kind === "vacation" ? vacationLabel(school) : school.name}
              </span>
            </Link>
          )}
          {canEnterSchool && school?.kind === "vacation" && (
            <Button
              size="xs"
              variant="outline"
              className="shrink-0"
              title="Back to Vacation Classes in every country"
              onClick={() => {
                router.push("/super-admin/vacation");
                setActingSchool(null);
              }}
            >
              <ArrowLeft /> <span className="max-sm:hidden">All countries</span>
            </Button>
          )}
          {navPortal === "super-admin" && me.countryScope && (
            // Country administrators work in one country (spec section 9.2); the top bar says which.
            <span className="min-w-0 truncate px-1 text-sm font-semibold sm:text-base">{countryById(me.countryScope)?.name}</span>
          )}
          <div className="ml-auto flex shrink-0 items-center sm:gap-1">
            {/* On phones the language shows as its icon only, leaving room for the school's name. */}
            <LanguageSwitcher className="max-sm:px-1.5 max-sm:[&>span]:hidden" />
            {API_MODE ? <ApiMessageIcon /> : <MessageBell />}
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <PrintLetterhead />
          {showMaintenance && (
            <p role="status" className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              The platform is being worked on. Some things may not work for a while.
            </p>
          )}
          {canEnterSchool && API_MODE && profileIncomplete && (
            <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">This school&apos;s profile is incomplete. Its administrator will be asked to complete it on sign-in.</p>
          )}
          {canEnterSchool && missing.length > 0 && (
            <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              This school&apos;s profile is incomplete ({missing.map((m) => m.label).join(", ")}). Its administrator will be asked to complete it on sign-in.
            </p>
          )}
          {notOnServer && !mustCompleteProfile ? <NotOnServer name={me.user.name} home={pageOnServer(PORTAL_HOME[me.portal]) ? PORTAL_HOME[me.portal] : undefined} /> : denied ? <AccessDenied home={PORTAL_HOME[me.portal]} superAdminOnSchool={me.portal === "super-admin" && pathPortal === "school" && !me.countryScope} /> : lacksPermission ? <AccessDenied home={PORTAL_HOME[me.portal]} message={NO_PERMISSION} /> : otherCountry ? <AccessDenied home={PORTAL_HOME[me.portal]} message={OUTSIDE_COUNTRY} /> : mustCompleteProfile && school ? <ProfileGate /> : children}
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}

/** Opens the menu on phones. The menu's own Live mark is out of sight until then, so the button carries one too. */
function MenuButton({ onClick }: { onClick: () => void }) {
  const live = useLiveNow().count > 0;
  return (
    <Button variant="ghost" size="icon" className="relative shrink-0 lg:hidden" onClick={onClick} aria-label={live ? "Open navigation (live class in progress)" : "Open navigation"}>
      <Menu />
      {live && <LiveDot className="absolute top-1 right-1" />}
    </Button>
  );
}

export function AccessDenied({ home, superAdminOnSchool, message }: { home: string; superAdminOnSchool?: boolean; message?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-red-500/10">
        <ShieldAlert className="size-7 text-red-600" />
      </div>
      <h1 className="text-xl font-semibold">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {message ??
          (superAdminOnSchool
            ? "Open a school from the Schools list and choose “Open school workspace” to manage it as its administrator."
            : "This area belongs to a different role or school. If you think this is a mistake, contact your administrator.")}
      </p>
      <LinkButton href={superAdminOnSchool ? "/super-admin/schools" : home} className="mt-6">
        {superAdminOnSchool ? "Go to Schools" : "Back to dashboard"}
      </LinkButton>
    </div>
  );
}

const OUTSIDE_COUNTRY = "Country administrators manage the schools in their own country. Other countries and platform-wide settings stay with the platform administrator.";

const NO_PERMISSION = "Your role doesn't include the permission needed for this page. A Super Administrator can grant it under Access Control → Permissions.";

/** Guard for a single page or action inside a portal (permission-level RBAC). */
export function RequirePermission({ perm, children }: { perm: string | string[]; children: React.ReactNode }) {
  const me = useCurrentUser();
  if (!me) return null;
  if (!me.can(perm)) return <AccessDenied home={PORTAL_HOME[me.portal]} message={NO_PERMISSION} />;
  return <>{children}</>;
}
