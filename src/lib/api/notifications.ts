/**
 * @fileoverview Server-side notifications about friend requests.
 *
 * They are written for another user than the one who is signed in, which the
 * access rules of the `notifications` table do not allow. So this module uses
 * the admin client: only call it once the action itself went through with the
 * user's own rights.
 */

import { getAdminSupabaseClient } from "@/lib/api/supabase";
import { logger } from "@/lib/logger";

interface FriendNotification {
  /** User who receives the notification */
  userId: string;
  /** User whose action caused it */
  actorId: string;
  friendRequestId: string;
  event: "requested" | "accepted" | "rejected";
}

const CONTENT = {
  requested: {
    type: "friend_request",
    title: "New Friend Request",
    message: (name: string) => `${name} sent you a friend request`,
  },
  accepted: {
    type: "friend_request_accepted",
    title: "Friend Request Accepted",
    message: (name: string) => `${name} accepted your friend request`,
  },
  rejected: {
    type: "info",
    title: "Friend Request Declined",
    message: (name: string) => `${name} declined your friend request`,
  },
} as const;

/**
 * Notifies a user about a friend request, once per request and event.
 * A failure is logged and never undoes the action that caused it.
 */
export async function notifyFriendEvent({
  userId,
  actorId,
  friendRequestId,
  event,
}: FriendNotification): Promise<void> {
  try {
    const supabase = getAdminSupabaseClient();
    const { type, title, message } = CONTENT[event];

    const { data: existing } = await supabase
      .from("notifications")
      .select("id")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("data->>friend_request_id", friendRequestId)
      .limit(1);
    if (existing && existing.length > 0) return;

    const { data: actor } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", actorId)
      .maybeSingle();

    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      type,
      title,
      message: message(actor?.username || "Someone"),
      data: { friend_request_id: friendRequestId },
      read: false,
    });
    if (error) throw error;
  } catch (error) {
    logger.error("Error creating friend notification", error as Error, {
      action: "notifyFriendEvent",
      friendRequestId,
      event,
    });
  }
}

/**
 * Removes the "new request" notification once the request is settled.
 */
export async function clearFriendRequestNotification(
  friendRequestId: string,
): Promise<void> {
  try {
    const { error } = await getAdminSupabaseClient()
      .from("notifications")
      .delete()
      .eq("type", "friend_request")
      .eq("data->>friend_request_id", friendRequestId);
    if (error) throw error;
  } catch (error) {
    logger.error("Error clearing friend notification", error as Error, {
      action: "clearFriendRequestNotification",
      friendRequestId,
    });
  }
}
