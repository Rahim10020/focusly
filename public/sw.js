// Chrome on Android only shows notifications through a service worker.
// This one has no other role: nothing is cached or intercepted.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) =>
        windows.length > 0 ? windows[0].focus() : self.clients.openWindow("/home"),
      ),
  );
});
