self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});
self.addEventListener("push", (event) => {
  let payload = { title: "Hermes", body: "Hay algo nuevo en Hermes." };
  try {
    payload = { ...payload, ...event.data ? event.data.json() : {} };
  } catch {
    payload.body = event.data ? event.data.text() : payload.body;
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || "Hermes", {
      body: payload.body,
      icon: "/icons/hermes-192.png",
      badge: "/icons/hermes-192.png"
    })
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.includes("/dashboard"));
      if (open) return open.focus();
      return self.clients.openWindow("/dashboard");
    })
  );
});
