/**
 * @fileoverview Custom hook for managing user notifications.
 * Provides functionality to fetch, mark as read, and delete notifications.
 * @module lib/hooks/useNotifications
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "@/hooks/useAuth";
import { useAppToast } from "@/hooks/useAppToast";
import {
  playNotificationSound,
  NotificationSoundType,
} from "@/lib/utils/notificationSounds";
import { showBrowserNotification } from "@/lib/utils/browserNotification";
import { readApiError } from "@/lib/utils/apiError";
import { getSupabaseClientOrNull } from "@/lib/supabase/client";
import { API_DYNAMIC_ROUTES, API_ROUTES } from "@/constants";

/**
 * Represents a notification object.
 */
export interface Notification {
  /** Unique notification identifier */
  id: string;
  /** ID of the user who owns the notification */
  user_id: string;
  /** Type of notification */
  type:
    | "friend_request"
    | "friend_request_accepted"
    | "task_completed"
    | "task_overdue"
    | "achievement"
    | "info";
  /** Notification title */
  title: string;
  /** Detailed notification message */
  message: string;
  /** Additional notification data */
  data: unknown | null;
  /** Whether the notification has been read */
  read: boolean;
  /** Timestamp when the notification was created */
  created_at: string;
  /** Timestamp when the notification was last updated */
  updated_at: string;
}

const SOUND_BY_TYPE: Partial<
  Record<Notification["type"], NotificationSoundType>
> = {
  friend_request: "friend",
  friend_request_accepted: "friend",
  task_completed: "task",
  task_overdue: "task",
  achievement: "achievement",
};

/** Adds notifications in front of the list, without duplicates. */
function prependNew(
  list: Notification[],
  incoming: Notification[],
): Notification[] {
  const known = new Set(list.map((n) => n.id));
  return [...incoming.filter((n) => !known.has(n.id)), ...list];
}

/**
 * Hook for managing user notifications.
 * Provides methods to fetch, mark as read, and delete notifications,
 * as well as browser notification functionality.
 *
 * @returns {Object} Notification management functions and state
 * @property {Notification[]} notifications - Array of user notifications
 * @property {boolean} loading - Whether notifications are being fetched
 * @property {string|null} error - Error message if any operation failed
 * @property {number} unreadCount - Number of unread notifications
 * @property {Function} fetchNotifications - Function to fetch notifications
 * @property {Function} markAsRead - Function to mark a notification as read
 * @property {Function} markAllAsRead - Function to mark all notifications as read
 * @property {Function} deleteNotification - Function to delete a notification
 * @property {Function} createNotification - Function to create a new notification
 * @property {NotificationPermission} permission - Current browser notification permission
 * @property {Function} requestPermission - Function to request browser notification permission
 */
export function useNotifications() {
  const { data: session } = useSession();
  const { infoMessage } = useAppToast();
  const userId = session?.user?.id;
  const accessToken = session?.accessToken;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);
  const loadedUserRef = useRef<string | null>(null);
  /** Received live while a fetch was running, so maybe missing from its answer */
  const receivedDuringFetchRef = useRef<Notification[]>([]);
  const accessTokenRef = useRef(accessToken);

  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);

  // Browser notification permission state
  const [permission, setPermission] =
    useState<NotificationPermission>("default");

  /**
   * Fetches all notifications for the current user.
   */
  const fetchNotifications = useCallback(async () => {
    if (!userId || isFetchingRef.current) return;

    isFetchingRef.current = true;
    receivedDuringFetchRef.current = [];
    // The page only gives way to a loader the first time
    if (loadedUserRef.current !== userId) setLoading(true);

    try {
      const response = await fetch(API_ROUTES.NOTIFICATIONS, {
        headers: { Authorization: `Bearer ${accessTokenRef.current}` },
      });
      if (!response.ok) {
        throw new Error(
          await readApiError(response, "Failed to fetch notifications"),
        );
      }
      const responseData = await response.json();
      setNotifications(
        prependNew(responseData.data || [], receivedDuringFetchRef.current),
      );
      loadedUserRef.current = userId;
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      console.error("Error fetching notifications:", err);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  }, [userId]);

  /**
   * Marks a specific notification as read or unread.
   * @param {string} notificationId - ID of the notification to update
   * @param {boolean} read - Whether to mark as read (true) or unread (false)
   */
  const markAsRead = useCallback(
    async (notificationId: string, read: boolean = true) => {
      try {
        const response = await fetch(
          API_DYNAMIC_ROUTES.NOTIFICATION_BY_ID(notificationId),
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...(accessToken
                ? { Authorization: `Bearer ${accessToken}` }
                : {}),
            },
            body: JSON.stringify({ read }),
          },
        );

        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Failed to update notification"),
          );
        }

        // Update local state
        setNotifications((prev) =>
          prev.map((notification) =>
            notification.id === notificationId
              ? { ...notification, read }
              : notification,
          ),
        );
        setError(null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to update notification",
        );
        console.error("Error updating notification:", err);
      }
    },
    [accessToken],
  );

  /**
   * Marks all notifications as read.
   */
  const markAllAsRead = useCallback(async () => {
    try {
      const response = await fetch(API_ROUTES.NOTIFICATIONS, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ read: true }),
      });

      if (!response.ok) {
        throw new Error(
          await readApiError(
            response,
            "Failed to mark all notifications as read",
          ),
        );
      }

      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to mark all notifications as read",
      );
      console.error("Error marking all notifications as read:", err);
    }
  }, [accessToken]);

  /**
   * Deletes a specific notification.
   * @param {string} notificationId - ID of the notification to delete
   */
  const deleteNotification = useCallback(
    async (notificationId: string) => {
      try {
        const response = await fetch(
          API_DYNAMIC_ROUTES.NOTIFICATION_BY_ID(notificationId),
          {
            method: "DELETE",
            headers: accessToken
              ? { Authorization: `Bearer ${accessToken}` }
              : undefined,
          },
        );

        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Failed to delete notification"),
          );
        }

        // Update local state
        setNotifications((prev) =>
          prev.filter((notification) => notification.id !== notificationId),
        );
        setError(null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to delete notification",
        );
        console.error("Error deleting notification:", err);
      }
    },
    [accessToken],
  );

  /**
   * Creates a new notification.
   * @param {Omit<Notification, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'read'>} notificationData - Data for the new notification
   */
  const createNotification = useCallback(
    async (notificationData: {
      user_id: string;
      type: Notification["type"];
      title: string;
      message: string;
      data?: unknown;
    }) => {
      try {
        const response = await fetch(API_ROUTES.NOTIFICATIONS, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(notificationData),
        });

        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Failed to create notification"),
          );
        }

        const responseData = await response.json();
        // Extract the notification from the API response
        const newNotification = responseData.data;

        // If the notification is for the current user, add it to local state
        if (newNotification.user_id === userId) {
          setNotifications((prev) => prependNew(prev, [newNotification]));
        }

        return newNotification;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to create notification",
        );
        console.error("Error creating notification:", err);
        throw err;
      }
    },
    [userId, accessToken],
  );

  /**
   * Tells the user about a notification that just arrived.
   */
  const announce = useCallback(
    async (notification: Notification) => {
      void playNotificationSound(SOUND_BY_TYPE[notification.type]);

      const shown =
        document.hidden &&
        (await showBrowserNotification(notification.title, {
          body: notification.message,
          icon: "/icon-192.png",
          tag: notification.id,
        }));
      if (!shown) infoMessage(notification.message, notification.title);
    },
    [infoMessage],
  );

  /**
   * Requests permission for browser notifications.
   * @returns {Promise<boolean>} Whether permission was granted
   */
  const requestPermission = useCallback(async () => {
    if ("Notification" in window) {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result === "granted";
    }
    return false;
  }, []);

  // Initialize permission state
  useEffect(() => {
    if ("Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  // Fetch when the account changes, and again when the user comes back
  useEffect(() => {
    if (!userId) {
      loadedUserRef.current = null;
      setNotifications([]);
      return;
    }

    fetchNotifications();
    const refreshWhenVisible = () => {
      if (!document.hidden) fetchNotifications();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () =>
      document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [userId, fetchNotifications]);

  // Subscribe to real-time notifications
  useEffect(() => {
    if (!userId) return;
    const supabaseClient = getSupabaseClientOrNull();
    if (!supabaseClient) return;

    const channel = supabaseClient
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          if (isFetchingRef.current) {
            receivedDuringFetchRef.current.unshift(newNotification);
          }
          setNotifications((prev) => prependNew(prev, [newNotification]));
          void announce(newNotification);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const updatedNotification = payload.new as Notification;
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === updatedNotification.id ? updatedNotification : n,
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id: string }).id;
          setNotifications((prev) => prev.filter((n) => n.id !== deletedId));
        },
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [userId, announce]);

  // Calculate unread count
  const unreadCount = notifications.filter(
    (notification) => !notification.read,
  ).length;

  return {
    notifications,
    loading,
    error,
    unreadCount,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    createNotification,
    permission,
    requestPermission,
  };
}
