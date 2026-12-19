"use client";

import { api, unwrap } from "@/lib/api/client";

/**
 * Push notifications on the server (cpback me/devices): this browser's Web
 * Push subscription, made with the server's key and registered to the person
 * signed in, so notifications reach them even with Katon360 Classroom closed.
 * public/sw.js shows them. Signing out forgets the browser, so the next
 * person to use it never gets the last one's notifications.
 */

const KEPT = "katon360-push-device";

interface Kept {
  userId: string;
  deviceId: string;
}

export function webPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function kept(): Kept | null {
  try {
    const raw = localStorage.getItem(KEPT);
    return raw ? (JSON.parse(raw) as Kept) : null;
  } catch {
    return null;
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + "=".repeat((4 - (key.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Whether this browser takes `userId`'s push notifications now. */
export async function pushIsOn(userId: string): Promise<boolean> {
  if (!webPushSupported() || Notification.permission !== "granted") return false;
  const mine = kept();
  if (!mine || mine.userId !== userId) return false;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return !!(await reg?.pushManager.getSubscription());
}

/**
 * Asks for permission, subscribes with the server's key and registers this
 * browser to `userId`. Returns the browser's permission when it isn't granted.
 */
export async function turnPushOn(userId: string, serverKey: string): Promise<NotificationPermission> {
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission;
  const reg = await registration();
  let subscription = await reg.pushManager.getSubscription();
  // A subscription made with another key (the server's key changed) can't take its pushes.
  const current = subscription?.options.applicationServerKey;
  if (subscription && current && btoa(String.fromCharCode(...new Uint8Array(current))) !== btoa(String.fromCharCode(...keyBytes(serverKey)))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(serverKey) });
  const json = subscription.toJSON();
  const { data } = await unwrap(api.POST("/v1/me/devices", { body: { endpoint: json.endpoint ?? "", keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } } }));
  localStorage.setItem(KEPT, JSON.stringify({ userId, deviceId: data.id } satisfies Kept));
  return "granted";
}

/** Stops push notifications to this browser: on the server, and the browser's subscription. */
export async function turnPushOff(): Promise<void> {
  const mine = kept();
  localStorage.removeItem(KEPT);
  try {
    if (mine) await unwrap(api.DELETE("/v1/me/devices/{deviceId}", { params: { path: { deviceId: mine.deviceId } } }));
  } finally {
    if (webPushSupported()) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
    }
  }
}

/** Before signing out: forget this browser, quietly, so a failure never blocks signing out. */
export async function forgetPushBeforeSignOut(): Promise<void> {
  if (!kept()) return;
  await turnPushOff().catch(() => {});
}

/** A test notification to each of the person's devices, now. */
export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  return (await unwrap(api.POST("/v1/me/devices/test"))).data;
}

/** Turns notification emails on or off. */
export async function saveEmailAlerts(on: boolean) {
  return (await unwrap(api.PATCH("/v1/me/preferences", { body: { email_notifications: on } }))).data;
}
