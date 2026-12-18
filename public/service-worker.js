self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = typeof payload.title === "string" && payload.title.trim()
    ? payload.title
    : "MYR CRM";
  const body = typeof payload.body === "string" ? payload.body : "";
  const url = typeof payload.url === "string" && payload.url.startsWith("/")
    ? payload.url
    : "/";
  const tag = typeof payload.tag === "string" ? payload.tag : undefined;

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag,
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data && typeof event.notification.data.url === "string"
    ? event.notification.data.url
    : "/";
  const safePath = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  const destination = new URL(safePath, self.location.origin);

  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if (new URL(client.url).origin === self.location.origin) {
        return client.navigate(destination.href).then(() => client.focus());
      }
    }
    return self.clients.openWindow(destination.href);
  }));
});
