"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useHydrated } from "@/lib/store";
import { PORTAL_HOME, useCurrentUser, useSessionReady } from "@/lib/session";
import { requiredPermissions } from "@/lib/route-permissions";
import { AccessDenied } from "@/components/layout/app-shell";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { API_MODE, pageOnServer } from "@/lib/api/mode";
import { NotOnServerPage } from "@/components/api/not-on-server";

/** Live classroom: on the server once the school's pages are; never demo data there. */
export default function ClassroomLayout({ children }: { children: React.ReactNode }) {
  return API_MODE ? <ApiClassroomLayout>{children}</ApiClassroomLayout> : <DemoClassroomLayout>{children}</DemoClassroomLayout>;
}

/** The same dark full-screen shell, signed in on the server (cpback Phase 6a). */
function ApiClassroomLayout({ children }: { children: React.ReactNode }) {
  const ready = useSessionReady();
  const me = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (ready && !me) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, me, pathname, router]);
  useDark();
  if (!ready || !me) return <FullPageLoader />;
  if (!pageOnServer(pathname)) return <NotOnServerPage />;
  const needed = requiredPermissions(pathname);
  if (needed && !me.can(needed)) return <div className="dark min-h-dvh bg-slate-950 text-slate-100"><AccessDenied home={PORTAL_HOME[me.portal]} message="Your role doesn't include live classes. A Super Administrator can grant it under Access Control → Permissions." /></div>;
  return <div className="dark min-h-dvh bg-slate-950 text-slate-100">{children}</div>;
}

/** The classroom is always dark, including dialogs and menus portalled to <body>. */
function useDark() {
  useEffect(() => {
    const html = document.documentElement;
    const wasDark = html.classList.contains("dark");
    html.classList.add("dark");
    return () => {
      if (!wasDark) html.classList.remove("dark");
    };
  }, []);
}

/** Full-screen classroom shell (no sidebar), with its own sign-in guard. */
function DemoClassroomLayout({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const me = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (hydrated && !me) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, me, pathname, router]);
  useDark();
  if (!hydrated || !me) return <FullPageLoader />;
  const needed = requiredPermissions(pathname);
  if (needed && !me.can(needed)) return <div className="dark min-h-dvh bg-slate-950 text-slate-100"><AccessDenied home={PORTAL_HOME[me.portal]} message="Your role doesn't include live classes. A Super Administrator can grant it under Access Control → Permissions." /></div>;
  return <div className="dark min-h-dvh bg-slate-950 text-slate-100">{children}</div>;
}
