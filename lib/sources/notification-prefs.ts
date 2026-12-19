"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui-store";
import { useCurrentUser } from "@/lib/session";
import { API_MODE } from "@/lib/api/mode";
import { ME_KEY, useMe } from "@/lib/api/identity";
import { pushIsOn, saveEmailAlerts, sendTestPush, turnPushOff, turnPushOn, webPushSupported } from "@/lib/api/push";
import { devicePermission, requestDevicePermission, showDeviceNotification, type DevicePermission } from "@/lib/device-notifications";

/**
 * Preferences → Notifications: email alerts and device notifications. In the
 * demo they are kept in the browser and device notifications are shown by the
 * page itself; on the server, email alerts are saved to the account and
 * device notifications are real push notifications to this browser.
 */

/** What turning device notifications on came to. */
export type DeviceOutcome = "on" | "off" | "denied" | "unsupported" | "unavailable";

export interface NotificationChoices {
  email: { on: boolean; available: boolean; set: (on: boolean) => Promise<void> };
  device: {
    on: boolean;
    /** unavailable: push isn't set up on the server. */
    permission: DevicePermission | "unavailable";
    busy: boolean;
    set: (on: boolean) => Promise<DeviceOutcome>;
  };
  /** Sends a test; says how many devices got it, or null in the demo. */
  test: () => Promise<{ sent: number; failed: number } | null>;
  /** Server mode: real pushes reach a closed app. */
  server: boolean;
}

function useDemoChoices(): NotificationChoices {
  const me = useCurrentUser();
  const update = useStore((s) => s.update);
  const deviceAlerts = useUi((s) => s.deviceAlerts);
  const setDeviceAlerts = useUi((s) => s.setDeviceAlerts);
  const [permission, setPermission] = useState<DevicePermission>(devicePermission);
  const hasEmail = /\S+@\S+\.\S+/.test(me?.user.email ?? "");
  return {
    server: false,
    email: {
      on: hasEmail && me?.user.emailNotifications !== false,
      available: hasEmail,
      set: async (on) => void (me && update("users", me.user.id, { emailNotifications: on })),
    },
    device: {
      on: deviceAlerts && permission === "granted",
      permission,
      busy: false,
      set: async (on) => {
        if (!on) return (setDeviceAlerts(false), "off");
        const p = permission === "granted" ? "granted" : await requestDevicePermission();
        setPermission(p);
        if (p !== "granted") return p === "unsupported" ? "unsupported" : "denied";
        setDeviceAlerts(true);
        return "on";
      },
    },
    test: async () => {
      await showDeviceNotification({ title: "Test notification", body: "Live class alerts will look like this.", href: "/notifications", tag: "test" });
      return null;
    },
  };
}

function useServerChoices(): NotificationChoices {
  const client = useQueryClient();
  const me = useMe().data ?? null;
  const userId = me?.id ?? "";
  const key = me?.web_push_key ?? null;
  const [busy, setBusy] = useState(false);
  const state = useQuery({ queryKey: ["push-on", userId], queryFn: () => pushIsOn(userId), enabled: !!userId && webPushSupported() });
  const permission: NotificationChoices["device"]["permission"] = !webPushSupported() ? "unsupported" : !key ? "unavailable" : devicePermission();
  return {
    server: true,
    email: {
      on: !!me?.email && me.email_notifications,
      available: !!me?.email,
      set: async (on) => {
        client.setQueryData(ME_KEY, await saveEmailAlerts(on));
      },
    },
    device: {
      on: state.data === true,
      permission,
      busy: busy || state.isPending,
      set: async (on) => {
        if (!key || !webPushSupported()) return key ? "unsupported" : "unavailable";
        setBusy(true);
        try {
          if (!on) {
            await turnPushOff();
            return "off";
          }
          const p = await turnPushOn(userId, key);
          return p === "granted" ? "on" : "denied";
        } finally {
          setBusy(false);
          await client.invalidateQueries({ queryKey: ["push-on", userId] });
        }
      },
    },
    test: () => sendTestPush(),
  };
}

export const useNotificationChoices: () => NotificationChoices = API_MODE ? useServerChoices : useDemoChoices;
