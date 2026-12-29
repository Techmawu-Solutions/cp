"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useLiveNow } from "@/lib/live";
import { useUi } from "@/lib/ui-store";
import { chooseWorkspace } from "@/lib/workspace-choice";
import { PORTAL_HOME, useCurrentUser } from "@/lib/session";
import { API_MODE } from "@/lib/api/mode";
import { registerServiceWorker, showDeviceNotification } from "@/lib/device-notifications";

const KEY = "katon360-classroom-live-alerted";

function readAlerted(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(`${KEY}:${userId}`) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/**
 * Tells a student, once per class, that one of their live classes is in
 * progress: an in-app toast with a Join button and — if they've allowed it —
 * a device notification, which also appears when Katon360 Classroom is installed
 * as an app. On the server, device notifications are the server's own (push), and
 * the dashboard shows the class itself, so there it isn't said twice. Renders nothing.
 */
export function LiveClassAlerts() {
  const me = useCurrentUser();
  const router = useRouter();
  const { sessions } = useLiveNow();
  const deviceAlerts = useUi((s) => s.deviceAlerts);
  const onDashboard = usePathname() === PORTAL_HOME.student;
  const userId = me?.user.id;
  const isStudent = me?.portal === "student";

  useEffect(() => {
    if (!API_MODE) void registerServiceWorker();
  }, []);

  useEffect(() => {
    if (!userId || !isStudent) return;
    const alerted = readAlerted(userId);
    const fresh = sessions.filter((l) => !alerted.includes(l.id));
    if (fresh.length === 0) return;
    for (const l of fresh) {
      const href = `/classroom/${l.id}/lobby`;
      const body = `${l.subject || "Your class"}: ${l.title}`;
      if (!onDashboard) toast("Live class in progress", { description: body, duration: 15_000, action: { label: "Join", onClick: () => (l.elsewhere && chooseWorkspace(l.elsewhere.id), router.push(href)) } });
      if (!API_MODE && deviceAlerts) void showDeviceNotification({ title: "Live class started", body: `${body}. Tap to join.`, href, tag: `live-${l.id}` });
    }
    // Remember only classes that are still live so the list doesn't grow forever.
    const liveIds = new Set(sessions.map((l) => l.id));
    localStorage.setItem(`${KEY}:${userId}`, JSON.stringify([...alerted.filter((id) => liveIds.has(id)), ...fresh.map((l) => l.id)]));
  }, [sessions, userId, isStudent, deviceAlerts, onDashboard, router]);

  return null;
}
