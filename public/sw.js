// Vendia · service worker : seulement les alertes sur le téléphone (aucune page n'est mise en cache).
// Les alertes de stock arrivent même quand Vendia est fermé. Sur iPhone, Vendia doit être sur l'écran d'accueil.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { notification: { title: "Vendia", body: event.data ? event.data.text() : "" } };
  }
  const n = (data && data.notification) || {};
  const url = typeof n.navigate === "string" && n.navigate.startsWith(self.location.origin) ? n.navigate : `${self.location.origin}/recherche/stock`;
  const tasks = [
    self.registration.showNotification(typeof n.title === "string" && n.title ? n.title : "Vendia", {
      body: typeof n.body === "string" ? n.body : "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: "fr",
      data: { url },
      // Le bouton sous l'alerte (« Retirer de Vinted ») ouvre la même page que l'alerte.
      actions: (Array.isArray(n.actions) ? n.actions : []).slice(0, 1).map((a) => ({ action: "ouvrir", title: String((a && a.title) || "Ouvrir") })),
    }),
  ];
  if (typeof data.app_badge === "number" && self.navigator && "setAppBadge" in self.navigator) tasks.push(self.navigator.setAppBadge(data.app_badge).catch(() => {}));
  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || `${self.location.origin}/recherche/stock`;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        if (new URL(w.url).origin !== self.location.origin) continue;
        await w.focus();
        if ("navigate" in w) await w.navigate(url).catch(() => {});
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
