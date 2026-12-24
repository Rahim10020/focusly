/**
 * @fileoverview Browser notifications that work on desktop and on Android.
 */

export function canShowBrowserNotification(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  );
}

/**
 * Whether the user is looking at the app now, and will see what it shows.
 */
export function isAppInFront(): boolean {
  return !document.hidden && document.hasFocus();
}

/**
 * Shows a browser notification when the permission was given.
 * Never throws: Chrome on Android refuses `new Notification()`, in which case
 * the notification goes through the service worker.
 * The system decides on its colors and shape: only the texts and the icon are
 * ours.
 *
 * @returns Whether the notification was shown
 */
export async function showBrowserNotification(
  title: string,
  customOptions?: NotificationOptions,
): Promise<boolean> {
  if (!canShowBrowserNotification()) return false;
  const options = { icon: "/icon-192.png", ...customOptions };

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    // Android: continue with the service worker
  }

  try {
    if (!("serviceWorker" in navigator)) return false;
    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(title, options);
    return true;
  } catch (error) {
    console.error("Error showing browser notification:", error);
    return false;
  }
}
