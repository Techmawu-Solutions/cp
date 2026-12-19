"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { BellRing, Download, Mail, Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/common/page-header";
import { useUi } from "@/lib/ui-store";
import { useCurrentUser } from "@/lib/session";
import { useNotificationChoices } from "@/lib/sources/notification-prefs";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

/** Personal preferences (spec section 64 screen 53). */
export default function PreferencesPage() {
  const { theme, setTheme } = useTheme();
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const toggle = useUi((s) => s.toggleSidebar);
  return (
    <>
      <PageHeader title="Preferences" description="Settings that apply to you on this device." />
      <div className="grid max-w-2xl gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Choose light, dark, or follow your device.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2">
            {[
              { v: "light", label: "Light", icon: Sun },
              { v: "dark", label: "Dark", icon: Moon },
              { v: "system", label: "System", icon: Monitor },
            ].map((o) => (
              <button key={o.v} onClick={() => setTheme(o.v)} className={cn("flex flex-col items-center gap-2 rounded-lg border p-4 text-sm", theme === o.v && "border-primary bg-accent")}>
                <o.icon className="size-5" /> {o.label}
              </button>
            ))}
          </CardContent>
        </Card>
        <NotificationPrefs />
        <Card>
          <CardHeader>
            <CardTitle>Navigation</CardTitle>
          </CardHeader>
          <CardContent>
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Compact sidebar</span>
                <span className="text-xs text-muted-foreground">Show icons only on large screens. You can also use the collapse button in the sidebar.</span>
              </span>
              <Switch checked={collapsed} onCheckedChange={toggle} />
            </label>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/** The browser's install prompt, captured so we can offer "Install app" (Chromium only). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function NotificationPrefs() {
  const me = useCurrentUser();
  const choices = useNotificationChoices();
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const [standalone] = useState(() => window.matchMedia("(display-mode: standalone)").matches);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!me) return null;
  const { email, device, server } = choices;
  const permission = device.permission;
  const deviceOn = device.on;
  const problem = (e: unknown) => toast.error(e instanceof ApiError ? e.message : "Something went wrong. Try again.");

  const toggleEmail = (on: boolean) =>
    email.set(on).then(
      () => toast.success(on ? "Email alerts on" : "Email alerts off"),
      (e) => problem(e),
    );

  const toggleDevice = async (on: boolean) => {
    try {
      const outcome = await device.set(on);
      if (outcome === "on") toast.success("Device notifications are on");
      else if (outcome === "off" && server) toast.success("Device notifications are off on this device");
      else if (outcome === "unsupported") toast.error("This browser doesn't support notifications");
      else if (outcome === "denied") toast.error("Notifications are blocked — allow them in your browser's site settings");
    } catch (e) {
      problem(e);
    }
  };

  const sendTest = async () => {
    try {
      const result = await choices.test();
      if (result === null) return;
      if (result.failed === 0) toast.success(result.sent === 1 ? "Test sent to your device" : `Test sent to your ${result.sent} devices`);
      else toast.error(`Sent to ${result.sent} of ${result.sent + result.failed} devices. Turn device notifications off and on again where it didn't arrive.`);
    } catch (e) {
      problem(e);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>{server ? "How we tell you about new work, grades and live classes. You always get a notification in the app too." : "How we tell you when a live class starts. You always get an in-app notification too."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-center justify-between gap-4">
          <span className="flex gap-3">
            <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="block text-sm font-medium">Email alerts</span>
              <span className="text-xs text-muted-foreground">{email.available ? <>Sent to {me.user.email}</> : "Your account has no email address. Ask your school to add one."}</span>
            </span>
          </span>
          <Switch checked={email.on} disabled={!email.available} onCheckedChange={(on) => void toggleEmail(on)} />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span className="flex gap-3">
            <BellRing className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="block text-sm font-medium">Device notifications</span>
              <span className="text-xs text-muted-foreground">
                {permission === "unsupported"
                  ? "Not supported in this browser. On iPhone, add Katon360 Classroom to your Home Screen first."
                  : permission === "unavailable"
                    ? "Not available yet: the platform hasn't set up device notifications."
                    : permission === "denied"
                      ? "Blocked in your browser's site settings."
                      : server
                        ? "Pop-up alerts on this phone or computer, even when Katon360 Classroom is closed."
                        : "Pop-up alerts on this phone or computer, even when Katon360 Classroom is in the background."}
              </span>
            </span>
          </span>
          <Switch checked={deviceOn} disabled={permission === "unsupported" || permission === "unavailable" || device.busy} onCheckedChange={(on) => void toggleDevice(on)} />
        </label>
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {deviceOn && (
            <Button variant="outline" size="sm" onClick={() => void sendTest()}>
              <BellRing /> Send a test
            </Button>
          )}
          {install && !standalone && (
            <Button
              size="sm"
              onClick={async () => {
                await install.prompt();
                const { outcome } = await install.userChoice;
                if (outcome === "accepted") setInstall(null);
              }}
            >
              <Download /> Install Katon360 Classroom app
            </Button>
          )}
          {!install && !standalone && <p className="text-xs text-muted-foreground">Tip: install Katon360 Classroom from your browser menu (“Install app” or “Add to Home Screen”) to get alerts like a native app.</p>}
          {standalone && <p className="text-xs text-muted-foreground">You&apos;re using the installed Katon360 Classroom app.</p>}
        </div>
      </CardContent>
    </Card>
  );
}
