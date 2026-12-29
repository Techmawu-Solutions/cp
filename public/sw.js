/* Katon360 Classroom service worker: shows device notifications and makes the app installable. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Web Push from the backend: { title, body, href, tag }.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Katon360 Classroom", {
      body: data.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag,
      data: { href: withWorkspace(data.href || "/") },
    }),
  );
});

// Someone in both a school and Vacation Classes may have the other one open: a link that names no workspace is about their own school.
function withWorkspace(href) {
  return /[?&]workspace=/.test(href) ? href : href + (href.includes("?") ? "&" : "?") + "workspace=home";
}

// Tapping a notification focuses an open Katon360 Classroom window (or opens one) on the linked page.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => "focus" in w);
      if (open) return open.navigate(href).then((w) => (w || open).focus());
      return self.clients.openWindow(href);
    }),
  );
});
