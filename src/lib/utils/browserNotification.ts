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
 * Shows a browser notification when the permission was given.
 * Never throws: Chrome on Android refuses `new Notification()`, in which case
 * the notification goes through the service worker.
 *
 * @returns Whether the notification was shown
 */
export async function showBrowserNotification(
  title: string,
  options?: NotificationOptions,
): Promise<boolean> {
  if (!canShowBrowserNotification()) return false;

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
